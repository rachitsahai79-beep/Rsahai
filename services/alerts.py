"""
Alerts and reminders system for upcoming payments, overdue items, and shortfalls.
"""

from datetime import datetime, timedelta, timezone
from typing import List, Dict
from sqlalchemy.orm import Session
from services.db import Entry


class AlertsGenerator:
    """Generate alerts for cash flow management."""

    @staticmethod
    def generate_alerts(db: Session, days_ahead: int = 7) -> Dict:
        """
        Generate alerts for upcoming events, overdue items, and shortfalls.

        Returns:
            {
                "urgent": [...],  # Today or overdue
                "upcoming": [...],  # Within next N days
                "warnings": [...],  # Planned > actual by significant margin
                "summary": {
                    "total_alerts": int,
                    "urgent_count": int,
                    "upcoming_count": int
                }
            }
        """
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        future_date = (datetime.now(timezone.utc) + timedelta(days=days_ahead)).strftime("%Y-%m-%d")

        urgent = []
        upcoming = []
        warnings = []

        # Get all non-deleted entries in range
        entries = db.query(Entry).filter(
            Entry.deleted_at == None,
            Entry.date >= today,
            Entry.date <= future_date
        ).all()

        # Analyze each entry
        for entry in entries:
            alert = AlertsGenerator._analyze_entry(entry, today)
            if alert:
                if alert["priority"] == "urgent":
                    urgent.append(alert)
                else:
                    upcoming.append(alert)

        # Check for planned vs actual variance
        for entry in entries:
            if entry.status == "paid" and entry.actual_amount and entry.planned_amount:
                variance = entry.actual_amount - entry.planned_amount
                variance_pct = (variance / entry.planned_amount * 100) if entry.planned_amount else 0

                if variance_pct > 10:  # More than 10% over budget
                    warnings.append({
                        "type": "overspend",
                        "entry_id": entry.id,
                        "party": entry.party,
                        "date": entry.date,
                        "planned": entry.planned_amount,
                        "actual": entry.actual_amount,
                        "variance_pct": round(variance_pct, 1),
                        "message": f"{entry.party} cost ₹{(variance/100):,.0f} more than planned (+{variance_pct:.1f}%)"
                    })

        # Sort by date
        urgent.sort(key=lambda x: x["date"])
        upcoming.sort(key=lambda x: x["date"])

        return {
            "urgent": urgent,
            "upcoming": upcoming,
            "warnings": warnings,
            "summary": {
                "total_alerts": len(urgent) + len(upcoming) + len(warnings),
                "urgent_count": len(urgent),
                "upcoming_count": len(upcoming),
                "warning_count": len(warnings)
            }
        }

    @staticmethod
    def _analyze_entry(entry: Entry, today: str) -> Dict or None:
        """Analyze a single entry and generate alert if needed."""
        alert = None

        if entry.status == "planned":
            # Upcoming planned payment/receipt
            days_until = (datetime.strptime(entry.date, "%Y-%m-%d") -
                         datetime.strptime(today, "%Y-%m-%d")).days

            if days_until <= 0:
                # Today or overdue
                priority = "urgent"
            elif days_until <= 3:
                priority = "urgent"
            else:
                priority = "upcoming"

            alert = {
                "type": "planned",
                "priority": priority,
                "entry_id": entry.id,
                "entry_type": entry.type,
                "date": entry.date,
                "party": entry.party,
                "amount": entry.planned_amount,
                "amount_display": AlertsGenerator._format_amount(entry.planned_amount),
                "category": entry.category,
                "days_until": days_until,
                "message": f"{'Payment due' if entry.type == 'expense' else 'Receipt expected'} from {entry.party} on {entry.date}"
            }

        elif entry.status == "missed":
            # Missed payment/receipt
            alert = {
                "type": "missed",
                "priority": "urgent",
                "entry_id": entry.id,
                "entry_type": entry.type,
                "date": entry.date,
                "party": entry.party,
                "amount": entry.planned_amount,
                "amount_display": AlertsGenerator._format_amount(entry.planned_amount),
                "message": f"❌ MISSED: {entry.party} - {entry.description or 'No description'}"
            }

        elif entry.status == "delayed":
            # Delayed payment/receipt
            alert = {
                "type": "delayed",
                "priority": "upcoming",
                "entry_id": entry.id,
                "entry_type": entry.type,
                "date": entry.date,
                "party": entry.party,
                "amount": entry.planned_amount,
                "amount_display": AlertsGenerator._format_amount(entry.planned_amount),
                "message": f"⏱️ DELAYED: {entry.party} - was due on {entry.date}"
            }

        return alert

    @staticmethod
    def _format_amount(paise: int) -> str:
        """Format paise as INR."""
        rupees = paise / 100
        if rupees >= 10000000:
            return f"₹{rupees / 10000000:.1f} Cr"
        elif rupees >= 100000:
            return f"₹{rupees / 100000:.1f} L"
        else:
            return f"₹{rupees:,.0f}"
