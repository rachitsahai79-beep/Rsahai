"""Cash flow forecasting engine - projects future cash positions."""

from datetime import datetime, timedelta, timezone
from typing import List, Dict, Optional
from sqlalchemy.orm import Session

from services.db import Entry, get_db


class ForecastDay:
    """Represents a forecast for a single day."""

    def __init__(self, date: str):
        self.date = date  # YYYY-MM-DD
        self.planned_inflow = 0  # paise
        self.planned_outflow = 0  # paise
        self.actual_inflow = 0  # paise
        self.actual_outflow = 0  # paise
        self.closing_balance = 0  # paise
        self.confidence = 100  # 0-100%, based on entry status
        self.alerts = []  # List of warning messages
        self.has_shortfall = False  # Will be set during forecast generation

    def to_dict(self):
        """Convert to dictionary for API response."""
        return {
            "date": self.date,
            "planned_inflow": self.planned_inflow,
            "planned_outflow": self.planned_outflow,
            "actual_inflow": self.actual_inflow,
            "actual_outflow": self.actual_outflow,
            "net_planned_flow": self.planned_inflow - self.planned_outflow,
            "net_actual_flow": self.actual_inflow - self.actual_outflow,
            "closing_balance": self.closing_balance,
            "closing_balance_display": self._format_amount(self.closing_balance),
            "confidence": self.confidence,
            "has_shortfall": self.closing_balance < 0,
            "alerts": self.alerts,
        }

    @staticmethod
    def _format_amount(paise: int) -> str:
        """Format paise as INR with Cr/L notation."""
        rupees = paise / 100
        if rupees >= 10000000:  # 1 Crore
            return f"₹{rupees / 10000000:.1f} Cr"
        elif rupees >= 100000:  # 1 Lakh
            return f"₹{rupees / 100000:.1f} L"
        else:
            return f"₹{rupees:,.0f}"


def generate_forecast(
    db: Session,
    start_date: Optional[str] = None,
    days_ahead: int = 30,
    opening_balance: int = 0,
) -> Dict:
    """
    Generate cash flow forecast for N days ahead.

    Args:
        db: Database session
        start_date: Start date (YYYY-MM-DD), defaults to today
        days_ahead: Number of days to forecast (default 30)
        opening_balance: Starting cash position in paise

    Returns:
        {
            "start_date": "2026-06-11",
            "end_date": "2026-07-11",
            "opening_balance": 50000000,
            "forecast": [
                {"date": "2026-06-11", "closing_balance": 45000000, ...},
                ...
            ],
            "summary": {
                "min_balance": 5000000,
                "min_balance_date": "2026-06-20",
                "has_shortfall": false,
                "shortfall_dates": [],
                "avg_confidence": 85
            }
        }
    """

    if not start_date:
        start_date = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    # Parse start date
    try:
        start_dt = datetime.strptime(start_date, "%Y-%m-%d")
    except ValueError:
        raise ValueError(f"Invalid start_date format: {start_date}. Use YYYY-MM-DD")

    # Load all planned entries for the forecast period
    end_dt = start_dt + timedelta(days=days_ahead)
    start_str = start_dt.strftime("%Y-%m-%d")
    end_str = end_dt.strftime("%Y-%m-%d")

    try:
        planned_entries = db.query(Entry).filter(
            Entry.date >= start_str,
            Entry.date <= end_str,
            Entry.status.in_(["planned", "delayed", "paid", "received"]),  # All statuses for forecast
        ).all()
    except Exception as e:
        raise ValueError(f"Database query error: {str(e)}")

    # Group entries by date
    entries_by_date = {}
    for entry in planned_entries:
        if entry.date not in entries_by_date:
            entries_by_date[entry.date] = []
        entries_by_date[entry.date].append(entry)

    # Generate daily forecasts
    forecast_days = []
    running_balance = opening_balance
    min_balance = opening_balance
    min_balance_date = start_date
    shortfall_dates = []
    confidence_sum = 0

    for day_offset in range(days_ahead + 1):
        current_dt = start_dt + timedelta(days=day_offset)
        current_date = current_dt.strftime("%Y-%m-%d")

        forecast_day = ForecastDay(current_date)

        # Add entries for this day
        min_entry_confidence = 100
        if current_date in entries_by_date:
            for entry in entries_by_date[current_date]:
                if entry.type == "income":
                    forecast_day.planned_inflow += entry.planned_amount or 0
                    if entry.status == "received":
                        forecast_day.actual_inflow += entry.actual_amount or 0
                else:  # expense
                    forecast_day.planned_outflow += entry.planned_amount or 0
                    if entry.status == "paid":
                        forecast_day.actual_outflow += entry.actual_amount or 0

                # Adjust confidence based on entry status
                if entry.status == "paid" or entry.status == "received":
                    # Confirmed entries = high confidence
                    entry_confidence = 100
                elif entry.status == "planned":
                    # Planned (not yet confirmed) = medium confidence
                    entry_confidence = 70
                elif entry.status == "delayed":
                    # Delayed = low confidence
                    entry_confidence = 50
                elif entry.status == "missed":
                    # Missed = very low
                    entry_confidence = 30
                else:
                    entry_confidence = 100

                min_entry_confidence = min(min_entry_confidence, entry_confidence)

            # Apply the minimum confidence from this day's entries
            forecast_day.confidence = min_entry_confidence

        # Calculate closing balance
        net_flow = forecast_day.planned_inflow - forecast_day.planned_outflow
        running_balance += net_flow
        forecast_day.closing_balance = running_balance

        # Track minimum balance
        if running_balance < min_balance:
            min_balance = running_balance
            min_balance_date = current_date

        # Flag shortfalls and reduce confidence
        if running_balance < 0:
            forecast_day.has_shortfall = True
            forecast_day.alerts.append(f"Cash shortage: {ForecastDay._format_amount(running_balance)}")
            forecast_day.confidence = min(forecast_day.confidence, 40)  # Shortfall reduces confidence significantly
            shortfall_dates.append(current_date)

        # Add day to forecast
        forecast_days.append(forecast_day)
        confidence_sum += forecast_day.confidence

    # Calculate average confidence
    avg_confidence = (
        int(confidence_sum / len(forecast_days))
        if forecast_days
        else 100
    )

    return {
        "start_date": start_date,
        "end_date": end_dt.strftime("%Y-%m-%d"),
        "opening_balance": opening_balance,
        "opening_balance_display": ForecastDay._format_amount(opening_balance),
        "forecast": [day.to_dict() for day in forecast_days],
        "summary": {
            "min_balance": min_balance,
            "min_balance_display": ForecastDay._format_amount(min_balance),
            "min_balance_date": min_balance_date,
            "has_shortfall": len(shortfall_dates) > 0,
            "shortfall_dates": shortfall_dates,
            "avg_confidence": avg_confidence,
            "days_until_shortfall": (
                (
                    datetime.strptime(shortfall_dates[0], "%Y-%m-%d")
                    - start_dt
                ).days
                if shortfall_dates
                else None
            ),
        },
    }
