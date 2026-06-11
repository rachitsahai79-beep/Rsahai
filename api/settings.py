"""Settings endpoints - get and update app configuration."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from services.db import get_db, Settings
from services.audit_service import log_action

router = APIRouter()


class SettingsResponse(BaseModel):
    opening_balance: Optional[int] = None
    company_name: Optional[str] = None
    currency_symbol: Optional[str] = None
    fiscal_week_start: Optional[str] = None

    class Config:
        schema_extra = {
            "example": {
                "opening_balance": 1000000,
                "company_name": "Quench Chargers",
                "currency_symbol": "₹",
                "fiscal_week_start": "Monday"
            }
        }


class SettingsUpdate(BaseModel):
    opening_balance: Optional[int] = None
    company_name: Optional[str] = None
    currency_symbol: Optional[str] = None
    fiscal_week_start: Optional[str] = None


@router.get("/settings", response_model=SettingsResponse)
async def get_settings(db: Session = Depends(get_db)):
    """Get current application settings."""
    try:
        settings = {}
        for key in ["opening_balance", "company_name", "currency_symbol", "fiscal_week_start"]:
            setting = db.query(Settings).filter(Settings.key == key).first()
            if setting:
                # Convert opening_balance to int
                if key == "opening_balance":
                    try:
                        settings[key] = int(setting.value)
                    except (ValueError, TypeError):
                        settings[key] = None
                else:
                    settings[key] = setting.value

        return SettingsResponse(**{k: v for k, v in settings.items()})

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/settings", response_model=SettingsResponse)
async def update_settings(
    settings_update: SettingsUpdate,
    db: Session = Depends(get_db)
):
    """
    Update application settings.

    Only provided fields are updated. Changes are audit-logged.
    """
    try:
        # Get current settings for audit log
        old_value = {}
        new_value = {}

        for key, value in settings_update.dict(exclude_unset=True).items():
            if value is not None:
                # Update or create setting
                setting = db.query(Settings).filter(Settings.key == key).first()
                old_value[key] = setting.value if setting else None

                if setting:
                    setting.value = str(value)
                else:
                    setting = Settings(key=key, value=str(value))
                    db.add(setting)

                new_value[key] = str(value)

        db.flush()

        # Log the change
        if new_value:
            log_action(
                db=db,
                action="update",
                entity_type="settings",
                entity_id=0,  # Settings is not a per-row entity
                old_value=old_value,
                new_value=new_value
            )

        db.commit()

        # Return updated settings
        return await get_settings(db)

    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
