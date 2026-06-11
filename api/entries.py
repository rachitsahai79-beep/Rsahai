"""CRUD endpoints for entries (expenses and income)."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from services.db import get_db, Entry, RecurringTemplate
from services.entries_service import create_entry, update_entry, delete_entry, get_entries, ValidationError
from services.forecast import generate_forecast
from services.recurring import RecurringEntryGenerator

router = APIRouter()


# ============================================================================
# Pydantic Models (Request/Response)
# ============================================================================

class EntryCreate(BaseModel):
    type: str = Field(..., description="'expense' or 'income'")
    date: str = Field(..., description="ISO 8601 date (YYYY-MM-DD)")
    category: str
    category_id: Optional[int] = Field(None, description="Hierarchical category ID (overrides category string)")
    party: str = Field(..., description="Supplier or customer name")
    description: Optional[str] = None
    planned_amount: int = Field(..., description="Amount in paise (₹1 = 100 paise)")
    actual_amount: Optional[int] = None
    status: str = "planned"

    class Config:
        schema_extra = {
            "example": {
                "type": "expense",
                "date": "2026-06-10",
                "category": "production",
                "party": "ABC Supplier Ltd",
                "description": "Raw materials",
                "planned_amount": 500000,
                "actual_amount": None,
                "status": "planned"
            }
        }


class EntryUpdate(BaseModel):
    date: Optional[str] = None
    category: Optional[str] = None
    party: Optional[str] = None
    description: Optional[str] = None
    planned_amount: Optional[int] = None
    actual_amount: Optional[int] = None
    status: Optional[str] = None

    class Config:
        schema_extra = {
            "example": {
                "status": "paid",
                "actual_amount": 490000
            }
        }


class EntryResponse(BaseModel):
    id: int
    type: str
    date: str
    category: str
    category_id: Optional[int]
    party: str
    description: Optional[str]
    planned_amount: int
    actual_amount: Optional[int]
    status: str
    bank_txn_id: Optional[int]
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class EntryListResponse(BaseModel):
    entries: list[EntryResponse]
    total: int
    limit: int
    offset: int


class ImportError(BaseModel):
    row: int
    field: str
    message: str


class BulkImportRequest(BaseModel):
    entries: list[EntryCreate] = Field(..., description="Array of entry objects to import")

    class Config:
        schema_extra = {
            "example": {
                "entries": [
                    {
                        "type": "expense",
                        "date": "2026-06-10",
                        "category": "production",
                        "party": "ABC Supplier",
                        "planned_amount": 500000,
                        "status": "planned"
                    },
                    {
                        "type": "income",
                        "date": "2026-06-11",
                        "category": "invoice",
                        "party": "Acme Corp",
                        "planned_amount": 100000,
                        "actual_amount": 100000,
                        "status": "received"
                    }
                ]
            }
        }


class BulkImportResponse(BaseModel):
    summary: dict
    errors: list[ImportError]

    class Config:
        schema_extra = {
            "example": {
                "summary": {
                    "total_rows": 10,
                    "created": 8,
                    "failed": 2
                },
                "errors": [
                    {
                        "row": 3,
                        "field": "date",
                        "message": "Invalid date format: expected YYYY-MM-DD"
                    }
                ]
            }
        }


# ============================================================================
# Endpoints
# ============================================================================

@router.get("/entries", response_model=EntryListResponse)
async def list_entries(
    db: Session = Depends(get_db),
    type: Optional[str] = Query(None, description="Filter by 'expense' or 'income'"),
    status: Optional[str] = Query(None, description="Filter by status"),
    date_start: Optional[str] = Query(None, description="ISO date start"),
    date_end: Optional[str] = Query(None, description="ISO date end"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0)
):
    """
    List entries with optional filters.

    Query parameters:
    - type: 'expense' or 'income'
    - status: 'planned', 'paid', 'received', 'missed', 'delayed'
    - date_start, date_end: ISO 8601 date range
    - limit, offset: Pagination
    """
    try:
        entries, total = get_entries(
            db=db,
            entry_type=type,
            status=status,
            date_start=date_start,
            date_end=date_end,
            limit=limit,
            offset=offset
        )

        return EntryListResponse(
            entries=[
                EntryResponse(
                    id=e.id,
                    type=e.type,
                    date=e.date,
                    category=e.category,
                    category_id=e.category_id,
                    party=e.party,
                    description=e.description,
                    planned_amount=e.planned_amount,
                    actual_amount=e.actual_amount,
                    status=e.status,
                    bank_txn_id=e.bank_txn_id,
                    created_at=e.created_at.isoformat() if e.created_at else None,
                    updated_at=e.updated_at.isoformat() if e.updated_at else None
                )
                for e in entries
            ],
            total=total,
            limit=limit,
            offset=offset
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/entries", response_model=EntryResponse, status_code=201)
async def create_new_entry(
    entry: EntryCreate,
    db: Session = Depends(get_db)
):
    """
    Create a new entry with full validation.

    Returns the created entry with ID and timestamps.
    """
    try:
        created = create_entry(
            db=db,
            entry_type=entry.type,
            date=entry.date,
            category=entry.category,
            category_id=entry.category_id,
            party=entry.party,
            description=entry.description,
            planned_amount=entry.planned_amount,
            actual_amount=entry.actual_amount,
            status=entry.status
        )

        db.commit()

        return EntryResponse(
            id=created.id,
            type=created.type,
            date=created.date,
            category=created.category,
            category_id=created.category_id,
            party=created.party,
            description=created.description,
            planned_amount=created.planned_amount,
            actual_amount=created.actual_amount,
            status=created.status,
            bank_txn_id=created.bank_txn_id,
            created_at=created.created_at.isoformat(),
            updated_at=created.updated_at.isoformat()
        )

    except ValidationError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/entries/{entry_id}", response_model=EntryResponse)
async def update_existing_entry(
    entry_id: int,
    entry_update: EntryUpdate,
    db: Session = Depends(get_db)
):
    """
    Update an entry. Enforces status state machine and all validation rules.

    Only provided fields are updated (partial updates supported).
    Returns the updated entry.
    """
    try:
        # Filter out None values
        update_data = {k: v for k, v in entry_update.dict().items() if v is not None}

        if not update_data:
            # No changes, return existing entry
            entry = db.query(Entry).filter(Entry.id == entry_id).first()
            if not entry:
                raise HTTPException(status_code=404, detail=f"Entry {entry_id} not found")
            return EntryResponse.from_orm(entry)

        updated = update_entry(db=db, entry_id=entry_id, **update_data)
        db.commit()

        return EntryResponse.from_orm(updated)

    except ValidationError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Update failed: {str(e)}")


@router.get("/entries-paginated")
async def list_entries_paginated(
    db: Session = Depends(get_db),
    page: int = Query(1, ge=1, description="Page number (1-indexed)"),
    page_size: int = Query(100, ge=10, le=1000, description="Items per page"),
    type: Optional[str] = Query(None, description="Filter by 'expense' or 'income'"),
    status: Optional[str] = Query(None, description="Filter by status"),
    sort_by: str = Query("date", description="Sort by: date, party, amount")
):
    """
    Get entries with pagination for large datasets.
    
    Efficient pagination using offset/limit for 100K+ row datasets.
    """
    try:
        query = db.query(Entry).filter(Entry.deleted_at == None)
        
        if type:
            query = query.filter(Entry.type == type)
        if status:
            query = query.filter(Entry.status == status)
        
        # Sort
        sort_map = {
            "date": Entry.date.desc(),
            "party": Entry.party.asc(),
            "amount": Entry.planned_amount.desc()
        }
        query = query.order_by(sort_map.get(sort_by, Entry.date.desc()))
        
        # Count total
        total = query.count()
        
        # Paginate
        offset = (page - 1) * page_size
        entries = query.offset(offset).limit(page_size).all()
        
        return {
            "entries": [
                {
                    "id": e.id,
                    "date": e.date,
                    "type": e.type,
                    "party": e.party,
                    "planned_amount": e.planned_amount,
                    "actual_amount": e.actual_amount,
                    "status": e.status
                }
                for e in entries
            ],
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total": total,
                "pages": (total + page_size - 1) // page_size
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/entries/import", response_model=BulkImportResponse)
async def bulk_import_entries(
    request: BulkImportRequest,
    db: Session = Depends(get_db)
):
    """
    Bulk import entries from CSV (converted to JSON array).

    Performs row-by-row validation. Invalid rows are reported with field-level errors.
    Valid rows are created; errors are returned alongside the summary.

    Returns:
    - summary: {total_rows, created, failed}
    - errors: array of {row, field, message} for each validation failure
    """
    created_count = 0
    errors = []

    for row_num, entry_data in enumerate(request.entries, start=1):
        try:
            created = create_entry(
                db=db,
                entry_type=entry_data.type,
                date=entry_data.date,
                category=entry_data.category,
                category_id=entry_data.category_id if hasattr(entry_data, 'category_id') else None,
                party=entry_data.party,
                description=entry_data.description,
                planned_amount=entry_data.planned_amount,
                actual_amount=entry_data.actual_amount,
                status=entry_data.status
            )
            db.flush()  # Flush to get the ID without committing
            created_count += 1

        except ValidationError as e:
            # Parse error message to extract field name if possible
            error_msg = str(e)
            field = "general"

            # Try to extract field name from error message
            if "date" in error_msg.lower():
                field = "date"
            elif "amount" in error_msg.lower():
                field = "planned_amount" if "planned" in error_msg.lower() else "actual_amount"
            elif "category" in error_msg.lower():
                field = "category"
            elif "status" in error_msg.lower():
                field = "status"
            elif "party" in error_msg.lower():
                field = "party"

            errors.append(
                ImportError(
                    row=row_num,
                    field=field,
                    message=error_msg
                )
            )

        except Exception as e:
            errors.append(
                ImportError(
                    row=row_num,
                    field="general",
                    message=f"Unexpected error: {str(e)}"
                )
            )

    # Commit all valid entries
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Failed to commit entries: {str(e)}"
        )

    return BulkImportResponse(
        summary={
            "total_rows": len(request.entries),
            "created": created_count,
            "failed": len(errors)
        },
        errors=errors
    )


@router.get("/forecast")
async def get_forecast(
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD), defaults to today"),
    days_ahead: int = Query(30, ge=1, le=365, description="Number of days to forecast"),
    opening_balance: int = Query(0, description="Opening cash position in paise"),
    db: Session = Depends(get_db)
):
    """
    Generate cash flow forecast for N days ahead.

    Projects future cash positions based on planned entries.
    Flags potential cash shortfalls and low balance periods.

    Returns:
    - Forecast data for each day
    - Summary with minimum balance and shortfall warnings
    - Confidence level based on entry status
    """
    try:
        print(f"\n=== FORECAST REQUEST ===")
        print(f"start_date: {start_date}")
        print(f"days_ahead: {days_ahead}")
        print(f"opening_balance: {opening_balance}")

        # Check if entries exist
        all_entries = db.query(Entry).filter(Entry.deleted_at == None).all()
        print(f"Total entries in DB: {len(all_entries)}")
        for e in all_entries[:10]:
            print(f"  - {e.date}: {e.type} {e.category} {e.party} {e.planned_amount} {e.status}")

        forecast = generate_forecast(
            db=db,
            start_date=start_date,
            days_ahead=days_ahead,
            opening_balance=opening_balance
        )

        print(f"Forecast generated: {type(forecast)}")
        if forecast:
            print(f"Forecast keys: {list(forecast.keys()) if isinstance(forecast, dict) else 'not a dict'}")
            if isinstance(forecast, dict):
                print(f"Forecast array length: {len(forecast.get('forecast', []))}")

        if not forecast:
            raise ValueError("Forecast generation returned None")

        return forecast
    except Exception as e:
        import traceback
        print(f"\n=== FORECAST ERROR ===")
        print(f"Error: {str(e)}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Forecast error: {str(e)}")


# ============================================================================
# Recurring Entry Templates
# ============================================================================

class RecurringTemplateRequest(BaseModel):
    type: str = Field(..., description="'expense' or 'income'")
    category: str = Field(..., description="Category key or label")
    party: str = Field(..., description="Supplier/customer name")
    description: Optional[str] = None
    amount: int = Field(..., description="Amount in paise")
    frequency: str = Field(..., description="'daily', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly'")
    start_date: str = Field(..., description="Start date (YYYY-MM-DD)")
    end_date: Optional[str] = None
    day_of_week: Optional[int] = None  # 0-6 for weekly
    day_of_month: Optional[int] = None  # 1-31 for monthly
    month_of_year: Optional[int] = None  # 1-12 for yearly


class RecurringTemplateResponse(BaseModel):
    id: int
    type: str
    category: str
    party: str
    description: Optional[str]
    amount: int
    frequency: str
    start_date: str
    end_date: Optional[str]
    day_of_week: Optional[int]
    day_of_month: Optional[int]
    month_of_year: Optional[int]
    active: int
    last_generated: Optional[str]
    created_at: str

    class Config:
        from_attributes = True


@router.post("/recurring")
async def create_recurring_template(
    req: RecurringTemplateRequest,
    db: Session = Depends(get_db)
):
    """
    Create a recurring entry template.

    Example: Monthly salary payment on the 1st, yearly tax on April 15th.
    """
    try:
        template = RecurringEntryGenerator.create_template(
            db=db,
            type_=req.type,
            category=req.category,
            party=req.party,
            amount=req.amount,
            frequency=req.frequency,
            start_date=req.start_date,
            end_date=req.end_date,
            description=req.description,
            day_of_week=req.day_of_week,
            day_of_month=req.day_of_month,
            month_of_year=req.month_of_year
        )
        db.commit()
        return {
            "id": template.id,
            "message": f"Recurring template created: {template.party} ({template.frequency})"
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/recurring")
async def list_recurring_templates(
    db: Session = Depends(get_db),
    active_only: bool = Query(True, description="Show only active templates")
):
    """List all recurring entry templates."""
    try:
        templates = RecurringEntryGenerator.list_templates(db, active_only=active_only)
        return {
            "templates": [
                {
                    "id": t.id,
                    "type": t.type,
                    "category": t.category,
                    "party": t.party,
                    "amount": t.amount,
                    "frequency": t.frequency,
                    "start_date": t.start_date,
                    "end_date": t.end_date,
                    "active": t.active,
                    "last_generated": t.last_generated
                }
                for t in templates
            ],
            "total": len(templates)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/recurring/{template_id}")
async def delete_recurring_template(
    template_id: int,
    db: Session = Depends(get_db)
):
    """Deactivate a recurring template (soft-delete)."""
    try:
        if RecurringEntryGenerator.delete_template(db, template_id):
            db.commit()
            return {"message": f"Template {template_id} deactivated"}
        else:
            raise HTTPException(status_code=404, detail=f"Template {template_id} not found")
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/recurring/generate")
async def generate_recurring_entries(
    date_start: str = Query(..., description="Start date (YYYY-MM-DD)"),
    date_end: str = Query(..., description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db)
):
    """
    Generate entries from all active recurring templates for a date range.

    Useful for batch-generating a month's worth of entries.
    """
    try:
        count, errors = RecurringEntryGenerator.generate_entries_for_range(
            db, date_start, date_end
        )
        db.commit()
        return {
            "generated": count,
            "errors": errors,
            "success": len(errors) == 0
        }
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
