"""Stock movement ledger (FR-24) and manual adjustments (FR-27).

Every change to ``vehicles.quantity`` writes one immutable row here inside the same
transaction, so ``quantity == sum(delta)`` holds for every vehicle.
"""

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.dependencies import Pagination
from app.errors import AppError, not_found
from app.models import MovementReason, StockMovement, Vehicle, utcnow
from app.schemas import StockAdjustment


def record_movement(
    db: Session,
    vehicle_id: int,
    delta: int,
    reason: MovementReason,
    reference_id: int | None = None,
    note: str | None = None,
) -> StockMovement:
    """Add a ledger row to the current transaction. The caller commits."""
    movement = StockMovement(
        vehicle_id=vehicle_id,
        delta=delta,
        reason=reason.value,
        reference_id=reference_id,
        note=note,
    )
    db.add(movement)
    return movement


def list_movements(
    db: Session, vehicle_id: int, paging: Pagination
) -> tuple[list[StockMovement], int]:
    query = select(StockMovement).where(StockMovement.vehicle_id == vehicle_id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(StockMovement.id).offset(paging.offset).limit(paging.page_size)
    ).all()
    return list(items), total


def adjust_stock(db: Session, vehicle_id: int, data: StockAdjustment) -> StockMovement:
    """Apply a manual correction atomically; stock may never go below zero (FR-27)."""
    updated = db.execute(
        update(Vehicle)
        .where(Vehicle.id == vehicle_id, Vehicle.quantity + data.delta >= 0)
        .values(quantity=Vehicle.quantity + data.delta, updated_at=utcnow())
        .returning(Vehicle.id)
    ).scalar_one_or_none()
    if updated is None:
        db.rollback()
        vehicle = db.get(Vehicle, vehicle_id)
        if vehicle is None:
            raise not_found("vehicle", vehicle_id)
        raise AppError(
            409,
            "INSUFFICIENT_STOCK",
            f"Adjustment would leave {vehicle.quantity + data.delta} unit(s)",
            {"vehicle_id": vehicle_id, "requested": -data.delta, "available": vehicle.quantity},
        )
    movement = record_movement(
        db, vehicle_id, data.delta, MovementReason.ADJUSTMENT, note=data.reason
    )
    db.commit()
    db.refresh(movement)
    return movement
