"""Summary endpoint for cash flow grid aggregation and KPIs."""

from typing import Optional
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import and_

from services.db import get_db, Entry, Settings
from services.alerts import AlertsGenerator

router = APIRouter()


class DaySummary(BaseModel):
    date: str
    opening_balance: int
    planned_inflow: int
    actual_inflow: int
    planned_outflow: int
    actual_outflow: int
    planned_closing: int
    actual_closing: int

    class Config:
        json_schema_extra = {
            "example": {
                "date": "2026-06-10",
                "opening_balance": 1000000,
                "planned_inflow": 500000,
                "actual_inflow": 500000,
                "planned_outflow": 300000,
                "actual_outflow": 250000,
                "planned_closing": 1200000,
                "actual_closing": 1250000
            }
        }


class WeekSummary(BaseModel):
    week_start: str
    days: list[DaySummary]
    week_total: Optional[DaySummary] = None


class SummaryResponse(BaseModel):
    mode: str
    date_start: str
    date_end: str
    weeks: list[WeekSummary]


class KPIResponse(BaseModel):
    opening_balance: int
    total_planned_inflow: int
    total_actual_inflow: int
    total_planned_outflow: int
    total_actual_outflow: int
    net_planned_cash_flow: int
    cash_in_hand: int
    missed_receipts: int
    missed_payments: int
    total_alerts: int


def get_opening_balance(db: Session) -> int:
    """Get the configured opening balance in paise."""
    setting = db.query(Settings).filter(Settings.key == "opening_balance").first()
    if setting:
        try:
            return int(setting.value)
        except (ValueError, TypeError):
            return 1000000
    return 1000000


def aggregate_by_date(db: Session, date: str) -> dict:
    """Aggregate all entries for a given date."""
    query = db.query(Entry).filter(
        and_(
            Entry.date == date,
            Entry.deleted_at.is_(None)
        )
    )

    summary = {
        "planned_inflow": 0,
        "actual_inflow": 0,
        "planned_outflow": 0,
        "actual_outflow": 0,
        "missed_inflow_count": 0,
        "missed_outflow_count": 0
    }

    for entry in query.all():
        if entry.type == "income":
            summary["planned_inflow"] += entry.planned_amount
            if entry.status in ["paid", "received"]:
                summary["actual_inflow"] += entry.actual_amount or 0
            elif entry.status == "missed":
                summary["missed_inflow_count"] += 1
        else:
            summary["planned_outflow"] += entry.planned_amount
            if entry.status in ["paid", "received"]:
                summary["actual_outflow"] += entry.actual_amount or 0
            elif entry.status == "missed":
                summary["missed_outflow_count"] += 1

    return summary


def build_day_summary(
    db: Session,
    date: str,
    opening_balance: int
) -> DaySummary:
    """Build summary for a single day."""
    agg = aggregate_by_date(db, date)

    planned_closing = opening_balance + agg["planned_inflow"] - agg["planned_outflow"]
    actual_closing = opening_balance + agg["actual_inflow"] - agg["actual_outflow"]

    return DaySummary(
        date=date,
        opening_balance=opening_balance,
        planned_inflow=agg["planned_inflow"],
        actual_inflow=agg["actual_inflow"],
        planned_outflow=agg["planned_outflow"],
        actual_outflow=agg["actual_outflow"],
        planned_closing=planned_closing,
        actual_closing=actual_closing
    )


def get_week_start(date_str: str, week_start_day: str = "Monday") -> str:
    """Get the ISO week start date for a given date."""
    date_obj = datetime.strptime(date_str, "%Y-%m-%d")

    day_map = {
        "Monday": 0,
        "Tuesday": 1,
        "Wednesday": 2,
        "Thursday": 3,
        "Friday": 4,
        "Saturday": 5,
        "Sunday": 6
    }

    target_weekday = day_map.get(week_start_day, 0)
    days_to_subtract = (date_obj.weekday() - target_weekday) % 7
    week_start_date = date_obj - timedelta(days=days_to_subtract)

    return week_start_date.strftime("%Y-%m-%d")


@router.get("/summary", response_model=SummaryResponse)
async def get_summary(
    db: Session = Depends(get_db),
    mode: str = Query("day", description="'day', 'week', 'today', or 'current_week'"),
    date_start: Optional[str] = Query(None),
    date_end: Optional[str] = Query(None),
):
    """Get cash flow summary (grid data) for a date range."""
    try:
        today = datetime.now().strftime("%Y-%m-%d")

        if mode == "today":
            date_start = today
            date_end = today
            mode = "day"
        elif mode == "current_week":
            today_obj = datetime.strptime(today, "%Y-%m-%d")
            weekday = today_obj.weekday()
            monday = today_obj - timedelta(days=weekday)
            sunday = monday + timedelta(days=6)
            date_start = monday.strftime("%Y-%m-%d")
            date_end = sunday.strftime("%Y-%m-%d")
            mode = "week"
        else:
            if not date_end:
                date_end = today
            if not date_start:
                date_obj = datetime.strptime(date_end, "%Y-%m-%d")
                date_start = (date_obj - timedelta(days=30)).strftime("%Y-%m-%d")

        start = datetime.strptime(date_start, "%Y-%m-%d")
        end = datetime.strptime(date_end, "%Y-%m-%d")
        date_range = []
        current = start
        while current <= end:
            date_range.append(current.strftime("%Y-%m-%d"))
            current += timedelta(days=1)

        opening_balance = get_opening_balance(db)

        day_summaries = []
        current_balance = opening_balance

        for date in date_range:
            day = build_day_summary(db, date, current_balance)
            day_summaries.append(day)
            current_balance = day.actual_closing

        if mode == "week":
            weeks = {}
            for day in day_summaries:
                week_start = get_week_start(day.date, "Monday")
                if week_start not in weeks:
                    weeks[week_start] = []
                weeks[week_start].append(day)

            week_summaries = []
            for week_start in sorted(weeks.keys()):
                week_days = weeks[week_start]

                week_total_planned_inflow = sum(d.planned_inflow for d in week_days)
                week_total_actual_inflow = sum(d.actual_inflow for d in week_days)
                week_total_planned_outflow = sum(d.planned_outflow for d in week_days)
                week_total_actual_outflow = sum(d.actual_outflow for d in week_days)

                week_opening = week_days[0].opening_balance
                week_planned_closing = week_opening + week_total_planned_inflow - week_total_planned_outflow
                week_actual_closing = week_days[-1].actual_closing

                week_total = DaySummary(
                    date="week_total",
                    opening_balance=week_opening,
                    planned_inflow=week_total_planned_inflow,
                    actual_inflow=week_total_actual_inflow,
                    planned_outflow=week_total_planned_outflow,
                    actual_outflow=week_total_actual_outflow,
                    planned_closing=week_planned_closing,
                    actual_closing=week_actual_closing
                )

                week_summaries.append(WeekSummary(
                    week_start=week_start,
                    days=week_days,
                    week_total=week_total
                ))

            return SummaryResponse(
                mode="week",
                date_start=date_start,
                date_end=date_end,
                weeks=week_summaries
            )

        else:
            return SummaryResponse(
                mode="day",
                date_start=date_start,
                date_end=date_end,
                weeks=[WeekSummary(
                    week_start=date_start,
                    days=day_summaries,
                    week_total=None
                )]
            )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/kpi", response_model=KPIResponse)
async def get_kpis(
    db: Session = Depends(get_db),
    date_start: Optional[str] = Query(None),
    date_end: Optional[str] = Query(None),
):
    """Get key performance indicators for a date range."""
    try:
        today = datetime.now()
        if not date_end:
            date_end = today.strftime("%Y-%m-%d")
        if not date_start:
            date_start = today.replace(day=1).strftime("%Y-%m-%d")

        opening_balance = get_opening_balance(db)

        query = db.query(Entry).filter(
            and_(
                Entry.date >= date_start,
                Entry.date <= date_end,
                Entry.deleted_at.is_(None)
            )
        )

        total_planned_inflow = 0
        total_actual_inflow = 0
        total_planned_outflow = 0
        total_actual_outflow = 0
        missed_receipts = 0
        missed_payments = 0

        for entry in query.all():
            if entry.type == "income":
                total_planned_inflow += entry.planned_amount
                if entry.status in ["paid", "received"]:
                    total_actual_inflow += entry.actual_amount or 0
                elif entry.status == "missed":
                    missed_receipts += 1
            else:
                total_planned_outflow += entry.planned_amount
                if entry.status in ["paid", "received"]:
                    total_actual_outflow += entry.actual_amount or 0
                elif entry.status == "missed":
                    missed_payments += 1

        cash_in_hand = opening_balance + total_actual_inflow - total_actual_outflow
        net_planned = total_planned_inflow - total_planned_outflow

        return KPIResponse(
            opening_balance=opening_balance,
            total_planned_inflow=total_planned_inflow,
            total_actual_inflow=total_actual_inflow,
            total_planned_outflow=total_planned_outflow,
            total_actual_outflow=total_actual_outflow,
            net_planned_cash_flow=net_planned,
            cash_in_hand=cash_in_hand,
            missed_receipts=missed_receipts,
            missed_payments=missed_payments,
            total_alerts=missed_receipts + missed_payments
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/category-breakdown")
async def get_category_breakdown(
    db: Session = Depends(get_db),
    entry_type: Optional[str] = Query(None),
    date_start: Optional[str] = Query(None),
    date_end: Optional[str] = Query(None),
    status_filter: str = Query("all")
):
    """Get expense/income breakdown by category."""
    try:
        query = db.query(Entry).filter(Entry.deleted_at == None)

        if entry_type:
            query = query.filter(Entry.type == entry_type)

        if date_start:
            query = query.filter(Entry.date >= date_start)

        if date_end:
            query = query.filter(Entry.date <= date_end)

        if status_filter == "confirmed":
            if entry_type == "expense":
                query = query.filter(Entry.status == "paid")
            elif entry_type == "income":
                query = query.filter(Entry.status == "received")

        entries = query.all()
        category_totals = {}

        for entry in entries:
            cat = entry.category or "Uncategorized"
            amount = entry.actual_amount if entry.actual_amount else entry.planned_amount

            if cat not in category_totals:
                category_totals[cat] = {"amount": 0, "count": 0}

            category_totals[cat]["amount"] += amount
            category_totals[cat]["count"] += 1

        categories = [
            {
                "category": cat,
                "amount": data["amount"],
                "amount_display": format_amount(data["amount"]),
                "count": data["count"],
                "percentage": 0
            }
            for cat, data in sorted(
                category_totals.items(),
                key=lambda x: x[1]["amount"],
                reverse=True
            )
        ]

        total = sum(c["amount"] for c in categories) or 1
        for cat in categories:
            cat["percentage"] = round((cat["amount"] / total) * 100, 1)

        return {
            "entry_type": entry_type or "all",
            "date_start": date_start,
            "date_end": date_end,
            "total_amount": total,
            "total_amount_display": format_amount(total),
            "total_count": sum(c["count"] for c in categories),
            "categories": categories
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/alerts")
async def get_alerts(
    db: Session = Depends(get_db),
    days_ahead: int = Query(7, ge=1, le=90, description="Days ahead to check for alerts")
):
    """Get alerts for upcoming payments, missed items, and warnings."""
    try:
        alerts = AlertsGenerator.generate_alerts(db, days_ahead)
        return alerts
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


def format_amount(paise: int) -> str:
    """Format paise as INR with Cr/L notation."""
    rupees = paise / 100
    if rupees >= 10000000:
        return f"₹{rupees / 10000000:.1f} Cr"
    elif rupees >= 100000:
        return f"₹{rupees / 100000:.1f} L"
    else:
        return f"₹{rupees:,.0f}"
