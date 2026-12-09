"""Purchase business rules (FR-10 to FR-14)."""

from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.dependencies import Pagination
from app.errors import AppError, not_found
from app.models import MovementReason, Purchase, Vehicle, VehicleStatus, utcnow
from app.schemas import PurchaseCreate, PurchaseOut
from app.services import idempotency
from app.services.idempotency import IdempotentRequest
from app.services.stock import record_movement


def _decrement_stock(db: Session, vehicle_id: int, quantity: int) -> int | None:
    """Atomically take ``quantity`` units; returns the price snapshot, or None if refused.

    The guard lives in the UPDATE's WHERE clause, so two concurrent purchases of the
    last unit cannot both succeed (NFR-2).
    """
    return db.execute(
        update(Vehicle)
        .where(
            Vehicle.id == vehicle_id,
            Vehicle.status == VehicleStatus.ACTIVE.value,
            Vehicle.quantity >= quantity,
        )
        .values(quantity=Vehicle.quantity - quantity, updated_at=utcnow())
        .returning(Vehicle.price_cents)
    ).scalar_one_or_none()


def _refusal(db: Session, data: PurchaseCreate) -> AppError:
    """Explain why the guarded decrement matched no row (FR-11, FR-12)."""
    vehicle = db.get(Vehicle, data.vehicle_id)
    if vehicle is None:
        return not_found("vehicle", data.vehicle_id)
    if vehicle.status == VehicleStatus.DISCONTINUED.value:
        return AppError(
            409,
            "VEHICLE_DISCONTINUED",
            "Discontinued vehicles cannot be purchased",
            {"vehicle_id": vehicle.id},
        )
    return AppError(
        409,
        "INSUFFICIENT_STOCK",
        f"Only {vehicle.quantity} unit(s) in stock",
        {"vehicle_id": vehicle.id, "requested": data.quantity, "available": vehicle.quantity},
    )


def create_purchase(
    db: Session, data: PurchaseCreate, idem: IdempotentRequest | None = None
) -> Purchase:
    """Decrement stock and record the sale in one transaction (FR-10, FR-11, FR-13, FR-25)."""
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
    db.flush()
    record_movement(db, data.vehicle_id, -data.quantity, MovementReason.PURCHASE, purchase.id)
    idempotency.remember(db, idem, 201, PurchaseOut.model_validate(purchase))
    idempotency.commit(db, idem)
    db.refresh(purchase)
    return purchase


def get_purchase(db: Session, purchase_id: int) -> Purchase:
    purchase = db.get(Purchase, purchase_id)
    if purchase is None:
        raise not_found("purchase", purchase_id)
    return purchase


def list_purchases(
    db: Session,
    paging: Pagination,
    vehicle_id: int | None = None,
    start: datetime | None = None,
    end: datetime | None = None,
) -> tuple[list[Purchase], int]:
    query = select(Purchase)
    if vehicle_id is not None:
        query = query.where(Purchase.vehicle_id == vehicle_id)
    if start is not None:
        query = query.where(Purchase.created_at >= start)
    if end is not None:
        query = query.where(Purchase.created_at <= end)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(Purchase.created_at.desc(), Purchase.id.desc())
        .offset(paging.offset)
        .limit(paging.page_size)
    ).all()
    return list(items), total
