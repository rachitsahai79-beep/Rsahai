"""
Business logic for entry management including validation and state machine.
Enforces all PRD §14 rules: field validation, status transitions, duplicate guards.
"""

from typing import Optional, List
from datetime import datetime, timezone, date
from sqlalchemy.orm import Session
from sqlalchemy import and_

from services.db import Entry, Category, AuditLog
from services.audit_service import log_action


# Status state machine (PRD §14.2)
VALID_TRANSITIONS = {
    "planned": ["paid", "received", "missed", "delayed", "deleted"],
    "delayed": ["paid", "received", "missed", "planned"],
    "missed": ["paid", "received", "planned"],
    "paid": [],
    "received": [],
    "deleted": []
}


class ValidationError(Exception):
    """Raised when validation fails."""
    pass


def validate_planned_amount(amount: int) -> None:
    """Validate planned amount: must be > 0 and within reasonable ceiling."""
    if amount is None or amount <= 0:
        raise ValidationError("planned_amount must be greater than 0")
    if amount > 10_000_000_000:
        raise ValidationError("planned_amount exceeds ₹100 crore ceiling")


def validate_date(date_str: str) -> None:
    """Validate ISO date format and warn on outliers."""
    try:
        from datetime import datetime as dt
        parsed = dt.fromisoformat(date_str)
    except (ValueError, TypeError):
        raise ValidationError(f"Invalid date format: {date_str}. Use YYYY-MM-DD")

    today = date.today()
    delta = (parsed.date() - today).days

    if delta < -365:
        print(f"Warning: date {date_str} is >365 days in past")
    elif delta > 730:
        print(f"Warning: date {date_str} is >730 days in future")


def validate_category(db: Session, category: str, entry_type: str) -> int:
    """Validate category belongs to entry type and return category_id."""
    cat = db.query(Category).filter(
        and_(Category.key == category, Category.type == entry_type)
    ).first()

    if not cat:
        raise ValidationError(f"Category '{category}' not found for type '{entry_type}'")

    return cat.id


def validate_status_transition(from_status: str, to_status: str) -> None:
    """Validate status state machine transition (PRD §14.2)."""
    if from_status not in VALID_TRANSITIONS:
        raise ValidationError(f"Unknown status: {from_status}")

    allowed = VALID_TRANSITIONS[from_status]
    if to_status not in allowed:
        raise ValidationError(
            f"Cannot transition from '{from_status}' to '{to_status}'. "
            f"Allowed: {', '.join(allowed)}"
        )


def check_duplicate_entry(db: Session, entry_type: str, date: str, party: str, amount: int) -> bool:
    """Check if a similar entry already exists (within ±₹1)."""
    existing = db.query(Entry).filter(
        and_(
            Entry.type == entry_type,
            Entry.date == date,
            Entry.party == party,
            Entry.planned_amount >= amount - 100,
            Entry.planned_amount <= amount + 100,
            Entry.deleted_at.is_(None)
        )
    ).first()

    return existing is not None


def create_entry(
    db: Session,
    entry_type: str,
    date: str,
    category: str,
    party: str,
    planned_amount: int,
    description: Optional[str] = None,
    actual_amount: Optional[int] = None,
    status: str = "planned",
    category_id: Optional[int] = None
) -> Entry:
    """Create a new entry with full validation."""
    if entry_type not in ["expense", "income"]:
        raise ValidationError("type must be 'expense' or 'income'")

    validate_planned_amount(planned_amount)
    validate_date(date)

    party = party.strip()[:200]
    if not party:
        raise ValidationError("party cannot be empty")

    if actual_amount is not None and actual_amount < 0:
        raise ValidationError("actual_amount must be >= 0")

    if category_id:
        cat = db.query(Category).filter(Category.id == category_id).first()
        if not cat or cat.type != entry_type:
            raise ValidationError(f"Category ID {category_id} not found for type '{entry_type}'")
    else:
        category_id = validate_category(db, category, entry_type)

    validate_status_transition("planned", status)
    if status in ["paid", "received"] and actual_amount is None:
        raise ValidationError(f"actual_amount required for status '{status}'")

    if check_duplicate_entry(db, entry_type, date, party, planned_amount):
        print(f"Warning: similar entry exists for {party} on {date}")

    entry = Entry(
        type=entry_type,
        date=date,
        category=category,
        category_id=category_id,
        party=party,
        description=(description or "").strip()[:1000],
        planned_amount=planned_amount,
        actual_amount=actual_amount,
        status=status,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc)
    )

    db.add(entry)
    db.flush()

    log_action(
        db=db,
        action="create",
        entity_type="entry",
        entity_id=entry.id,
        old_value=None,
        new_value={
            "type": entry_type,
            "date": date,
            "category": category,
            "party": party,
            "planned_amount": planned_amount,
            "status": status
        }
    )

    return entry


def update_entry(db: Session, entry_id: int, **kwargs) -> Entry:
    """Update an entry field-by-field with full validation."""
    entry = db.query(Entry).filter(Entry.id == entry_id).first()
    if not entry:
        raise ValidationError(f"Entry {entry_id} not found")

    old_value = {
        "type": entry.type,
        "date": entry.date,
        "category": entry.category,
        "party": entry.party,
        "planned_amount": entry.planned_amount,
        "actual_amount": entry.actual_amount,
        "status": entry.status
    }

    changes = {}

    for field, value in kwargs.items():
        if field == "date" and value != entry.date:
            validate_date(value)
            entry.date = value
            changes["date"] = value

        elif field == "category" and value != entry.category:
            try:
                category_id = validate_category(db, value, entry.type)
                entry.category = value
                entry.category_id = category_id
                changes["category"] = value
            except ValidationError:
                entry.category = value
                changes["category"] = value

        elif field == "category_id" and value != entry.category_id:
            cat = db.query(Category).filter(
                and_(Category.id == value, Category.type == entry.type)
            ).first()
            if not cat:
                raise ValidationError(f"Category ID {value} not found for type '{entry.type}'")
            entry.category_id = value
            changes["category_id"] = value

        elif field == "party" and value != entry.party:
            value = value.strip()[:200]
            if not value:
                raise ValidationError("party cannot be empty")
            entry.party = value
            changes["party"] = value

        elif field == "description" and value != entry.description:
            value = (value or "").strip()[:1000]
            entry.description = value
            changes["description"] = value

        elif field == "planned_amount" and value != entry.planned_amount:
            validate_planned_amount(value)
            entry.planned_amount = value
            changes["planned_amount"] = value

        elif field == "actual_amount":
            if value != entry.actual_amount:
                if value is not None and value < 0:
                    raise ValidationError("actual_amount must be >= 0")
                entry.actual_amount = value
                changes["actual_amount"] = value

        elif field == "status" and value != entry.status:
            validate_status_transition(entry.status, value)
            if value in ["paid", "received"] and entry.actual_amount is None:
                raise ValidationError(f"actual_amount required to set status to '{value}'")
            entry.status = value
            changes["status"] = value

    if not changes:
        return entry

    entry.updated_at = datetime.now(timezone.utc)
    db.add(entry)
    db.flush()

    log_action(
        db=db,
        action="update",
        entity_type="entry",
        entity_id=entry.id,
        old_value=old_value,
        new_value=changes
    )

    return entry


def delete_entry(db: Session, entry_id: int) -> Entry:
    """Soft-delete an entry (set deleted_at timestamp)."""
    entry = db.query(Entry).filter(Entry.id == entry_id).first()
    if not entry:
        raise ValidationError(f"Entry {entry_id} not found")

    if entry.deleted_at:
        return entry

    old_value = {
        "deleted_at": entry.deleted_at,
        "status": entry.status
    }

    entry.deleted_at = datetime.now(timezone.utc)
    db.add(entry)
    db.flush()

    log_action(
        db=db,
        action="delete",
        entity_type="entry",
        entity_id=entry.id,
        old_value=old_value,
        new_value={"deleted_at": entry.deleted_at.isoformat()}
    )

    return entry


def get_entries(
    db: Session,
    entry_type: Optional[str] = None,
    status: Optional[str] = None,
    date_start: Optional[str] = None,
    date_end: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
    include_deleted: bool = False
) -> tuple[List[Entry], int]:
    """Get entries with optional filtering."""
    query = db.query(Entry)

    if not include_deleted:
        query = query.filter(Entry.deleted_at.is_(None))

    if entry_type:
        query = query.filter(Entry.type == entry_type)
    if status:
        query = query.filter(Entry.status == status)
    if date_start:
        query = query.filter(Entry.date >= date_start)
    if date_end:
        query = query.filter(Entry.date <= date_end)

    total = query.count()
    entries = query.order_by(Entry.date.desc()).limit(limit).offset(offset).all()

    return entries, total
