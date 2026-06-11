"""
Service for managing recurring entry templates and auto-generating entries.
"""

from datetime import datetime, timedelta, timezone
from typing import List, Optional
from sqlalchemy.orm import Session
from services.db import RecurringTemplate, Entry
from services.entries_service import create_entry, ValidationError


class RecurringEntryGenerator:
    """Generates entries from recurring templates."""

    @staticmethod
    def generate_entries_for_date(
        db: Session,
        target_date: str,
        templates: Optional[List[RecurringTemplate]] = None
    ) -> tuple[int, List[str]]:
        """
        Generate entries for a specific date from all active recurring templates.

        Returns: (count_generated, list_of_errors)
        """
        if not templates:
            # Load all active templates
            templates = db.query(RecurringTemplate).filter(
                RecurringTemplate.active == 1,
                RecurringTemplate.start_date <= target_date,
                (RecurringTemplate.end_date.is_(None) | (RecurringTemplate.end_date >= target_date))
            ).all()

        generated_count = 0
        errors = []

        target_dt = datetime.strptime(target_date, "%Y-%m-%d")

        for template in templates:
            # Check if this template should generate an entry on this date
            if RecurringEntryGenerator._should_generate(template, target_dt):
                try:
                    # Create the entry
                    entry = create_entry(
                        db=db,
                        entry_type=template.type,
                        date=target_date,
                        category=template.category,
                        party=template.party,
                        description=template.description or f"Recurring: {template.party}",
                        planned_amount=template.amount,
                        actual_amount=None,
                        status="planned"
                    )

                    # Link to template
                    entry.recurrence_rule = f"template_{template.id}"

                    generated_count += 1

                except ValidationError as e:
                    errors.append(f"Template {template.id} ({template.party}): {str(e)}")
                except Exception as e:
                    errors.append(f"Template {template.id} ({template.party}): Unexpected error: {str(e)}")

        # Update last_generated date on templates
        if generated_count > 0:
            for template in templates:
                if RecurringEntryGenerator._should_generate(template, target_dt):
                    template.last_generated = target_date

        return generated_count, errors

    @staticmethod
    def generate_entries_for_range(
        db: Session,
        start_date: str,
        end_date: str
    ) -> tuple[int, List[str]]:
        """
        Generate entries for a date range.

        Returns: (total_count, list_of_errors)
        """
        total_generated = 0
        all_errors = []

        # Load active templates once
        templates = db.query(RecurringTemplate).filter(
            RecurringTemplate.active == 1,
            RecurringTemplate.start_date <= end_date,
            (RecurringTemplate.end_date.is_(None) | (RecurringTemplate.end_date >= start_date))
        ).all()

        # Generate for each day in range
        current_dt = datetime.strptime(start_date, "%Y-%m-%d")
        end_dt = datetime.strptime(end_date, "%Y-%m-%d")

        while current_dt <= end_dt:
            current_str = current_dt.strftime("%Y-%m-%d")
            count, errors = RecurringEntryGenerator.generate_entries_for_date(
                db, current_str, templates
            )
            total_generated += count
            all_errors.extend(errors)
            current_dt += timedelta(days=1)

        return total_generated, all_errors

    @staticmethod
    def _should_generate(template: RecurringTemplate, target_date: datetime) -> bool:
        """
        Determine if a template should generate an entry on the given date.
        """
        template_start = datetime.strptime(template.start_date, "%Y-%m-%d")

        if target_date < template_start:
            return False

        if template.end_date:
            template_end = datetime.strptime(template.end_date, "%Y-%m-%d")
            if target_date > template_end:
                return False

        # Check frequency match
        if template.frequency == "daily":
            return True

        elif template.frequency == "weekly":
            # Match day of week (0=Monday)
            if template.day_of_week is not None:
                return target_date.weekday() == template.day_of_week
            return False

        elif template.frequency == "biweekly":
            # Every 2 weeks from start date
            days_since_start = (target_date - template_start).days
            return days_since_start % 14 == 0

        elif template.frequency == "monthly":
            # Match day of month
            if template.day_of_month:
                return target_date.day == template.day_of_month
            return False

        elif template.frequency == "quarterly":
            # Every 3 months on the specified day
            if template.day_of_month and template.month_of_year:
                days_since_start = (target_date - template_start).days
                # Check if 3-month boundary
                if days_since_start % 91 <= 2:  # Approximate 3 months
                    return (target_date.month - template.month_of_year) % 12 == 0
            return False

        elif template.frequency == "yearly":
            # Once per year on specified date
            if template.month_of_year and template.day_of_month:
                return (target_date.month == template.month_of_year and
                        target_date.day == template.day_of_month)
            return False

        return False

    @staticmethod
    def list_templates(db: Session, active_only: bool = False) -> List[RecurringTemplate]:
        """Get all recurring templates."""
        query = db.query(RecurringTemplate)
        if active_only:
            query = query.filter(RecurringTemplate.active == 1)
        return query.order_by(RecurringTemplate.party).all()

    @staticmethod
    def create_template(
        db: Session,
        type_: str,
        category: str,
        party: str,
        amount: int,
        frequency: str,
        start_date: str,
        description: Optional[str] = None,
        day_of_week: Optional[int] = None,
        day_of_month: Optional[int] = None,
        month_of_year: Optional[int] = None,
        end_date: Optional[str] = None
    ) -> RecurringTemplate:
        """Create a new recurring template."""
        template = RecurringTemplate(
            type=type_,
            category=category,
            party=party,
            description=description,
            amount=amount,
            frequency=frequency,
            day_of_week=day_of_week,
            day_of_month=day_of_month,
            month_of_year=month_of_year,
            start_date=start_date,
            end_date=end_date,
            active=1
        )
        db.add(template)
        db.flush()
        return template

    @staticmethod
    def delete_template(db: Session, template_id: int) -> bool:
        """Soft-delete a recurring template."""
        template = db.query(RecurringTemplate).filter(
            RecurringTemplate.id == template_id
        ).first()
        if template:
            template.active = 0
            return True
        return False
