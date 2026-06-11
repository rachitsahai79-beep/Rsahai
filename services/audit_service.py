"""
Audit logging service - logs all changes to the database.
Every create, update, delete, and status change is recorded for compliance and debugging.
"""

from datetime import datetime, timezone
from typing import Any, Optional, Dict
from sqlalchemy.orm import Session
from services.db import AuditLog


def log_action(
    db: Session,
    action: str,
    entity_type: str,
    entity_id: int,
    old_value: Optional[Dict[str, Any]] = None,
    new_value: Optional[Dict[str, Any]] = None,
    batch_id: Optional[str] = None,
    user: Optional[str] = None
) -> AuditLog:
    """
    Log an action to the audit log.

    Args:
        db: Database session
        action: 'create', 'update', 'delete', or custom action name
        entity_type: Type of entity (e.g., 'entry', 'settings')
        entity_id: ID of the entity being modified
        old_value: Previous state (for updates, deletes)
        new_value: New state (for creates, updates)
        batch_id: Optional batch ID to group related changes (e.g., reconciliation)
        user: User who made the change (None for single-user in Phase 1)

    Returns:
        The created AuditLog entry
    """
    audit_entry = AuditLog(
        timestamp=datetime.now(timezone.utc),
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        old_value=old_value,
        new_value=new_value,
        batch_id=batch_id,
        user=user
    )
    db.add(audit_entry)
    db.commit()
    return audit_entry


def get_audit_log(
    db: Session,
    entity_type: Optional[str] = None,
    entity_id: Optional[int] = None,
    limit: int = 100,
    offset: int = 0
) -> tuple[list[AuditLog], int]:
    """
    Retrieve audit log entries, optionally filtered by entity type and ID.

    Returns:
        (list of AuditLog entries, total count)
    """
    query = db.query(AuditLog)

    if entity_type:
        query = query.filter(AuditLog.entity_type == entity_type)
    if entity_id:
        query = query.filter(AuditLog.entity_id == entity_id)

    total = query.count()
    entries = query.order_by(AuditLog.timestamp.desc()).limit(limit).offset(offset).all()

    return entries, total
