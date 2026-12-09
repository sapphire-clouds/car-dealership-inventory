"""Reporting queries (FR-19, FR-20, FR-28). Read-only."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Vehicle, VehicleStatus


def low_stock(db: Session, threshold: int) -> list[Vehicle]:
    """Active vehicles with quantity at or below ``threshold``, least stock first (FR-19)."""
    return list(
        db.scalars(
            select(Vehicle)
            .where(Vehicle.status == VehicleStatus.ACTIVE.value, Vehicle.quantity <= threshold)
            .order_by(Vehicle.quantity, Vehicle.id)
        ).all()
    )
