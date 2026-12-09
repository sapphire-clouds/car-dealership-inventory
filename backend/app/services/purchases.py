"""Purchase business rules (FR-10 to FR-14)."""

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.models import Purchase, Vehicle, utcnow
from app.schemas import PurchaseCreate


def create_purchase(db: Session, data: PurchaseCreate) -> Purchase:
    """Decrement stock and record the sale in one transaction (FR-10)."""
    unit_price_cents = db.execute(
        update(Vehicle)
        .where(Vehicle.id == data.vehicle_id)
        .values(quantity=Vehicle.quantity - data.quantity, updated_at=utcnow())
        .returning(Vehicle.price_cents)
    ).scalar_one()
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
