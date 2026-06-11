"""Health check endpoint for monitoring and diagnostics."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from services.db import get_db

router = APIRouter()


@router.get("/health")
async def health_check(db: Session = Depends(get_db)):
    """
    Simple health check endpoint. Returns 200 if app and DB are operational.
    """
    try:
        # Test DB connectivity
        db.execute("SELECT 1")
        return {
            "status": "ok",
            "message": "Cash Flow Tracker is running"
        }
    except Exception as e:
        return {
            "status": "error",
            "message": str(e)
        }, 500
