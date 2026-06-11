"""
Database models and session management for Cash Flow Tracker.
SQLAlchemy ORM with SQLite backend, all monetary values in paise (integers).
"""

from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import (
    create_engine, Column, Integer, String, Text, DateTime,
    ForeignKey, Index, event, JSON
)
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship
from sqlalchemy.pool import StaticPool

# Database setup - use /tmp for mounted filesystems (avoids I/O errors)
import os
db_path = '/tmp/cashflow.db'
DATABASE_URL = f"sqlite:///{db_path}"

# SQLite in-memory for tests; file-based for production
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
    echo=False
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


# ============================================================================
# ORM Models
# ============================================================================

class Entry(Base):
    """
    Core transaction entry (expense or income).
    All monetary values are integers (paise, 1 paise = 1/100 of rupee).
    """
    __tablename__ = "entries"

    id = Column(Integer, primary_key=True, index=True)
    type = Column(String(10), nullable=False)  # 'expense' or 'income'
    date = Column(String(10), nullable=False, index=True)  # ISO 8601 (YYYY-MM-DD)
    category = Column(String(100), nullable=True)  # Legacy: expense or income category (for backward compat)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True)  # New: hierarchical category reference
    party = Column(String(200), nullable=False)  # supplier or customer name
    description = Column(Text, nullable=True)
    planned_amount = Column(Integer, nullable=False)  # paise (>0)
    actual_amount = Column(Integer, nullable=True)  # paise (null until paid/received)
    status = Column(String(20), nullable=False, default="planned")
    # status: planned, paid, received, missed, delayed

    # Reconciliation link
    bank_txn_id = Column(Integer, ForeignKey("bank_transactions.id"), nullable=True)

    # Soft-delete and audit
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    deleted_at = Column(DateTime, nullable=True)

    # Future: partial payments, recurring
    paid_to_date = Column(Integer, nullable=True)
    recurrence_rule = Column(String(100), nullable=True)

    __table_args__ = (
        Index("idx_entries_date", "date"),
        Index("idx_entries_status", "status"),
        Index("idx_entries_type", "type"),
        Index("idx_entries_date_status", "date", "status"),
    )


class Settings(Base):
    """Key-value settings store for app configuration."""
    __tablename__ = "settings"

    key = Column(String(100), primary_key=True, index=True)
    value = Column(Text, nullable=True)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class AuditLog(Base):
    """
    Immutable append-only log of all changes.
    Every create, update, delete, status change is logged with full detail.
    """
    __tablename__ = "audit_log"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)
    user = Column(String(100), nullable=True)  # User who made change (single-user Phase 1: null)
    action = Column(String(20), nullable=False)  # create, update, delete
    entity_type = Column(String(50), nullable=False)  # 'entry', 'settings', etc.
    entity_id = Column(Integer, nullable=False)
    old_value = Column(JSON, nullable=True)  # Previous state (for updates)
    new_value = Column(JSON, nullable=True)  # New state (for creates/updates)
    batch_id = Column(String(50), nullable=True)  # Group related changes (e.g., reconciliation batch)

    __table_args__ = (
        Index("idx_audit_timestamp", "timestamp"),
        Index("idx_audit_entity", "entity_type", "entity_id"),
    )


class BankUpload(Base):
    """Metadata for uploaded bank statements."""
    __tablename__ = "bank_uploads"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String(255), nullable=False)
    upload_date = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    period_start = Column(String(10), nullable=True)  # ISO date
    period_end = Column(String(10), nullable=True)
    status = Column(String(20), default="processing")  # processing, done, failed
    file_hash = Column(String(64), nullable=True)  # SHA256 of file for duplicate detection


class BankTransaction(Base):
    """Extracted bank statement transaction rows."""
    __tablename__ = "bank_transactions"

    id = Column(Integer, primary_key=True, index=True)
    upload_id = Column(Integer, ForeignKey("bank_uploads.id"), nullable=False)
    txn_date = Column(String(10), nullable=False, index=True)  # ISO date
    description = Column(Text, nullable=False)  # Raw narration from bank
    debit = Column(Integer, nullable=True)  # paise (null if credit)
    credit = Column(Integer, nullable=True)  # paise (null if debit)
    balance = Column(Integer, nullable=True)  # Running balance from statement

    # Reconciliation status
    match_status = Column(String(20), default="unmatched", index=True)
    # unmatched, matched, possible, unplanned, ignored
    matched_entry_id = Column(Integer, ForeignKey("entries.id"), nullable=True)
    match_score = Column(Integer, nullable=True)  # 0-100 confidence

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    __table_args__ = (
        Index("idx_bank_txn_date", "txn_date"),
        Index("idx_bank_txn_match", "match_status"),
    )


class Category(Base):
    """Category definitions for expenses and income with optional hierarchy."""
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    type = Column(String(10), nullable=False, index=True)  # 'expense' or 'income'
    key = Column(String(50), nullable=False, unique=True)  # system key (e.g., 'production_plan')
    label = Column(String(100), nullable=False)  # display name
    parent_id = Column(Integer, ForeignKey("categories.id"), nullable=True)  # For hierarchy: parent category
    is_system = Column(Integer, default=1)  # 1=system-defined, 0=user-defined
    sort_order = Column(Integer, default=0)

    __table_args__ = (
        Index("idx_category_type", "type"),
        Index("idx_category_parent", "parent_id"),
        Index("idx_category_type_parent", "type", "parent_id"),
    )
    is_system = Column(Integer, default=1)  # 1=system (read-only), 0=user-defined


class RecurringTemplate(Base):
    """Template for auto-generating recurring entries (salaries, rent, EMIs, etc)."""
    __tablename__ = "recurring_templates"

    id = Column(Integer, primary_key=True, index=True)
    type = Column(String(10), nullable=False)  # 'expense' or 'income'
    category = Column(String(100), nullable=False)  # category key
    party = Column(String(200), nullable=False)  # supplier or customer
    description = Column(Text, nullable=True)
    amount = Column(Integer, nullable=False)  # paise (planned amount)

    # Recurrence pattern
    frequency = Column(String(20), nullable=False)  # 'daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly'
    day_of_week = Column(Integer, nullable=True)  # 0-6 for weekly (0=Monday)
    day_of_month = Column(Integer, nullable=True)  # 1-31 for monthly
    month_of_year = Column(Integer, nullable=True)  # 1-12 for yearly

    # Active range
    start_date = Column(String(10), nullable=False)  # ISO date when template becomes active
    end_date = Column(String(10), nullable=True)  # ISO date when template stops (null=forever)

    # Metadata
    active = Column(Integer, default=1)  # 1=active, 0=inactive
    last_generated = Column(String(10), nullable=True)  # Last date entries were generated
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    __table_args__ = (
        Index("idx_recurring_active", "active"),
        Index("idx_recurring_type", "type"),
        Index("idx_recurring_freq", "frequency"),
    )


class SchemaVersion(Base):
    """Tracks applied migrations."""
    __tablename__ = "schema_version"

    version = Column(Integer, primary_key=True)
    applied_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


# ============================================================================
# Database Initialization & Dependency Injection
# ================================

def get_db():
    """FastAPI dependency for database sessions."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create all tables and seed default data."""
    Base.metadata.create_all(bind=engine)
    
    db = SessionLocal()
    try:
        # Seed default categories
        def seed_category(type_, key, label, parent_key=None, sort_order=0):
            if db.query(Category).filter(Category.key == key).first():
                return
            parent_id = None
            if parent_key:
                parent = db.query(Category).filter(Category.key == parent_key).first()
                if parent:
                    parent_id = parent.id
            cat = Category(type=type_, key=key, label=label, parent_id=parent_id, sort_order=sort_order, is_system=1)
            db.add(cat)
            db.flush()
        
        # Expense categories
        seed_category("expense", "production", "Production Plan", sort_order=1)
        seed_category("expense", "admin", "Admin Expenses", sort_order=2)
        seed_category("expense", "sales", "Sales Expenses", sort_order=3)
        seed_category("expense", "employee", "Employee Cost", sort_order=4)
        seed_category("expense", "statutory", "Statutory", sort_order=5)
        seed_category("expense", "other", "Other", sort_order=6)
        
        # Income categories
        seed_category("income", "invoice", "Invoice Payment", sort_order=1)
        seed_category("income", "milestone", "Milestone Payment", sort_order=2)
        seed_category("income", "advance", "Advance", sort_order=3)
        seed_category("income", "other", "Other Inflow", sort_order=4)
        
        db.commit()
        
        # Seed default settings
        default_settings = {
            "opening_balance": "1000000",
            "company_name": "Quench Chargers",
            "currency_symbol": "₹",
            "fiscal_week_start": "Monday"
        }
        
        for key, value in default_settings.items():
            if not db.query(Settings).filter(Settings.key == key).first():
                db.add(Settings(key=key, value=value))
        
        db.commit()
    except Exception as e:
        print(f"Error initializing database: {e}")
        db.rollback()
    finally:
        db.close()


# ============================================================================
# Performance Optimization - Additional Indexes for Large Datasets
# ============================================================================
# These indexes should be created in the database for optimal performance
# when working with large entry sets (100K+ rows)

PERFORMANCE_INDEXES = """
-- Query optimization indexes
CREATE INDEX IF NOT EXISTS idx_entries_deleted_date ON entries(deleted_at, date);
CREATE INDEX IF NOT EXISTS idx_entries_type_status_date ON entries(type, status, date);
CREATE INDEX IF NOT EXISTS idx_entries_party_date ON entries(party, date);
CREATE INDEX IF NOT EXISTS idx_entries_category_date ON entries(category, date);
CREATE INDEX IF NOT EXISTS idx_bank_txn_match_status_date ON bank_transactions(match_status, txn_date);
CREATE INDEX IF NOT EXISTS idx_audit_entity_action ON audit_log(entity_type, action, timestamp);
CREATE INDEX IF NOT EXISTS idx_recurring_start_end_active ON recurring_templates(start_date, end_date, active);

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_entries_search ON entries(deleted_at, type, date, status);
CREATE INDEX IF NOT EXISTS idx_category_type_system ON categories(type, is_system);
"""

def optimize_database(db_engine):
    """Run performance optimization on the database."""
    with db_engine.connect() as conn:
        try:
            # Enable WAL mode for better concurrency
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=NORMAL")
            conn.execute("PRAGMA cache_size=10000")
            conn.execute("PRAGMA temp_store=MEMORY")
            
            # Analyze for query optimizer
            conn.execute("ANALYZE")
            
            # Create optimization indexes
            for index_sql in PERFORMANCE_INDEXES.split(';'):
                index_sql = index_sql.strip()
                if index_sql:
                    conn.execute(index_sql)
            
            conn.commit()
            print("✓ Database optimization complete")
        except Exception as e:
            print(f"Warning: Could not optimize database: {e}")

# ============================================================================

def init_db():
    """Create all tables and seed default data."""
    Base.metadata.create_all(bind=engine)

    # Seed categories and settings if not already present
    db = SessionLocal()
    try:
        # Define hierarchical categories
        # Parent categories (no parent_id) followed by subcategories
        def seed_category(type_, key, label, parent_key=None, sort_order=0):
            """Helper to seed category with optional parent."""
            if db.query(Category).filter(Category.key == key).first() is not None:
                return db.query(Category).filter(Category.key == key).first()

            parent_id = None
            if parent_key:
                parent = db.query(Category).filter(Category.key == parent_key).first()
                if parent:
                    parent_id = parent.id

            cat = Category(type=type_, key=key, label=label, parent_id=parent_id, sort_order=sort_order, is_system=1)
            db.add(cat)
            db.flush()
            return cat

        # Expense parent categories
        seed_category("expense", "production", "Production Plan", sort_order=1)
        seed_category("expense", "admin", "Admin Expenses", sort_order=2)
        seed_category("expense", "sales", "Sales Expenses", sort_order=3)
        seed_category("expense", "ip", "IP Payments", sort_order=4)
        seed_category("expense", "employee", "Employee Cost", sort_order=5)
        seed_category("expense", "statutory", "Statutory", sort_order=6)
        seed_category("expense", "other", "Other", sort_order=7)

        # Expense subcategories
        seed_category("expense", "prod_raw_materials", "Raw Materials", parent_key="production", sort_order=1)
        seed_category("expense", "prod_labor", "Labor", parent_key="production", sort_order=2)
        seed_category("expense", "admin_office", "Office Supplies", parent_key="admin", sort_order=1)
        seed_category("expense", "admin_utilities", "Utilities", parent_key="admin", sort_order=2)
        seed_category("expense", "admin_rent", "Rent/Space", parent_key="admin", sort_order=3)
        seed_category("expense", "sales_marketing", "Marketing", parent_key="sales", sort_order=1)
        seed_category("expense", "sales_commissions", "Commissions", parent_key="sales", sort_order=2)
        seed_category("expense", "ip_licenses", "Licenses", parent_key="ip", sort_order=1)
        seed_category("expense", "ip_royalties", "Royalties", parent_key="ip", sort_order=2)
        seed_category("expense", "emp_salaries", "Salaries", parent_key="employee", sort_order=1)
        seed_category("expense", "emp_benefits", "Benefits", parent_key="employee", sort_order=2)
        seed_category("expense", "stat_taxes", "Taxes", parent_key="statutory", sort_order=1)
        seed_category("expense", "stat_compliance", "Compliance", parent_key="statutory", sort_order=2)

        # Income parent categories
        seed_category("income", "advance", "Advance", sort_order=1)
        seed_category("income", "milestone", "Milestone Payment", sort_order=2)
        seed_category("income", "invoice", "Invoice Payment", sort_order=3)
        seed_category("income", "other", "Other Inflow", sort_order=4)

        # Income subcategories
        seed_category("income", "adv_booking", "Booking Advance", parent_key="advance", sort_order=1)
        seed_category("income", "adv_retainer", "Retainer", parent_key="advance", sort_order=2)
        seed_category("income", "mile_delivery", "Delivery Milestone", parent_key="milestone", sort_order=1)
        seed_category("income", "mile_acceptance", "Acceptance Milestone", parent_key="milestone", sort_order=2)
        seed_category("income", "inv_main", "Main Invoice", parent_key="invoice", sort_order=1)
        seed_category("income", "inv_support", "Support/Maintenance", parent_key="invoice", sort_order=2)

        db.commit()

        # Initialize default settings if not present
        default_settings = {
            "opening_balance": "1000000",  # 1 lakh paise = ₹10,000
            "company_name": "Quench Chargers",
            "currency_symbol": "₹",
            "fiscal_week_start": "Monday"
        }

        for key, value in default_settings.items():
            if db.query(Settings).filter(Settings.key == key).first() is None:
                db.add(Settings(key=key, value=value))

        db.commit()
    except Exception as e:
        db.rollback()
        # Database already initialized, ignore
        pass
    finally:
        db.close()


def get_db():
    """Dependency injection for FastAPI: yields a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
