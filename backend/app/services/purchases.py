"""Purchase business rules (FR-10 to FR-14)."""

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import Purchase, Vehicle, utcnow
from app.schemas import PurchaseCreate


def _decrement_stock(db: Session, vehicle_id: int, quantity: int) -> int | None:
    """Atomically take ``quantity`` units; returns the price snapshot, or None if refused.

    The guard lives in the UPDATE's WHERE clause, so two concurrent purchases of the
    last unit cannot both succeed (NFR-2).
    """
    return db.execute(
        update(Vehicle)
        .where(Vehicle.id == vehicle_id, Vehicle.quantity >= quantity)
        .values(quantity=Vehicle.quantity - quantity, updated_at=utcnow())
        .returning(Vehicle.price_cents)
    ).scalar_one_or_none()


def _refusal(db: Session, data: PurchaseCreate) -> AppError:
    vehicle = db.get(Vehicle, data.vehicle_id)
    available = vehicle.quantity if vehicle else 0
    return AppError(
        409,
        "INSUFFICIENT_STOCK",
        f"Only {available} unit(s) in stock",
        {"vehicle_id": data.vehicle_id, "requested": data.quantity, "available": available},
    )


def create_purchase(db: Session, data: PurchaseCreate) -> Purchase:
    """Decrement stock and record the sale in one transaction (FR-10, FR-11, FR-13)."""
    unit_price_cents = _decrement_stock(db, data.vehicle_id, data.quantity)
    if unit_price_cents is None:
        db.rollback()
        raise _refusal(db, data)
    purchase = Purchase(
        vehicle_id=data.vehicle_id,
        customer_name=data.customer_name,
        customer_email=data.customer_email,
        quantity=data.quantity,
        unit_price_cents=unit_price_cents,
        total_cents=unit_price_cents * data.quantity,
    )
    db.add(purchase)
    db.commit()
    db.refresh(purchase)
    return purchase
