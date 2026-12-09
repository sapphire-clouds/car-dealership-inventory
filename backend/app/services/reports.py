"""Reporting queries (FR-19, FR-20, FR-28). Read-only."""

from datetime import datetime
from typing import Literal

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.models import Purchase, Vehicle, VehicleStatus


def summary(db: Session, low_stock_threshold: int) -> dict[str, int]:
    """Headline numbers for the dashboard (FR-20).

    Units and inventory value count all stock on hand, including discontinued vehicles,
    because that stock still physically exists.
    """
    is_active = Vehicle.status == VehicleStatus.ACTIVE.value
    vehicles = db.execute(
        select(
            func.count(Vehicle.id),
            func.coalesce(func.sum(case((is_active, 1), else_=0)), 0),
            func.coalesce(func.sum(Vehicle.quantity), 0),
            func.coalesce(func.sum(Vehicle.price_cents * Vehicle.quantity), 0),
            func.coalesce(
                func.sum(case((is_active & (Vehicle.quantity <= low_stock_threshold), 1), else_=0)),
                0,
            ),
        )
    ).one()
    sales = db.execute(
        select(
            func.coalesce(func.sum(Purchase.total_cents), 0),
            func.coalesce(func.sum(Purchase.quantity), 0),
        )
    ).one()
    return {
        "total_vehicles": int(vehicles[0]),
        "active_vehicles": int(vehicles[1]),
        "total_units": int(vehicles[2]),
        "inventory_value_cents": int(vehicles[3]),
        "revenue_cents": int(sales[0]),
        "units_sold": int(sales[1]),
        "low_stock_count": int(vehicles[4]),
    }


def low_stock(db: Session, threshold: int) -> list[Vehicle]:
    """Active vehicles with quantity at or below ``threshold``, least stock first (FR-19)."""
    return list(
        db.scalars(
            select(Vehicle)
            .where(Vehicle.status == VehicleStatus.ACTIVE.value, Vehicle.quantity <= threshold)
            .order_by(Vehicle.quantity, Vehicle.id)
        ).all()
    )


def sales(
    db: Session,
    group_by: Literal["day", "make"],
    start: datetime | None = None,
    end: datetime | None = None,
) -> list[dict[str, object]]:
    """Units sold and revenue per bucket, ordered by key (FR-28)."""
    key = func.date(Purchase.created_at) if group_by == "day" else Vehicle.make
    query = (
        select(
            key.label("key"),
            func.sum(Purchase.quantity).label("units"),
            func.sum(Purchase.total_cents).label("revenue_cents"),
        )
        .join(Vehicle, Vehicle.id == Purchase.vehicle_id)
        .group_by(key)
        .order_by(key)
    )
    if start is not None:
        query = query.where(Purchase.created_at >= start)
    if end is not None:
        query = query.where(Purchase.created_at <= end)
    return [
        {"key": str(row.key), "units": int(row.units), "revenue_cents": int(row.revenue_cents)}
        for row in db.execute(query)
    ]


def inventory_by_make(db: Session) -> list[dict[str, object]]:
    """Units and value on hand per make, largest value first (FE-11).

    Like the summary, this counts all stock on hand, including discontinued vehicles.
    """
    value = func.sum(Vehicle.price_cents * Vehicle.quantity)
    query = (
        select(
            Vehicle.make,
            func.sum(Vehicle.quantity).label("units"),
            value.label("value_cents"),
        )
        .group_by(Vehicle.make)
        .order_by(value.desc(), Vehicle.make)
    )
    return [
        {"make": row.make, "units": int(row.units), "value_cents": int(row.value_cents)}
        for row in db.execute(query)
    ]
