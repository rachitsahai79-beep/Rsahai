"""Audit log endpoints for viewing system changes."""

from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from services.db import get_db, AuditLog

router = APIRouter()


class AuditLogResponse(BaseModel):
    id: int
    timestamp: str
    user: Optional[str]
    action: str
    entity_type: str
    entity_id: int
    old_value: Optional[dict]
    new_value: Optional[dict]
    batch_id: Optional[str]

    class Config:
        from_attributes = True


@router.get("/audit", response_model=list[AuditLogResponse])
async def get_audit_log(
    db: Session = Depends(get_db),
    entity_type: Optional[str] = Query(None),
    action: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=1000),
    offset: int = Query(0, ge=0)
):
    """
    Get audit log entries with optional filtering.
    """
    query = db.query(AuditLog)

    if entity_type:
        query = query.filter(AuditLog.entity_type == entity_type)
    if action:
        query = query.filter(AuditLog.action == action)

    # Order by timestamp descending (newest first)
    logs = query.order_by(AuditLog.timestamp.desc()).limit(limit).offset(offset).all()

    return [
        AuditLogResponse(
            id=log.id,
            timestamp=log.timestamp.isoformat() if log.timestamp else None,
            user=log.user,
            action=log.action,
            entity_type=log.entity_type,
            entity_id=log.entity_id,
            old_value=log.old_value,
            new_value=log.new_value,
            batch_id=log.batch_id
        )
        for log in logs
    ]
