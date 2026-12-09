"""Stock movement ledger (FR-24).

Every change to ``vehicles.quantity`` writes one immutable row here inside the same
transaction, so ``quantity == sum(delta)`` holds for every vehicle.
"""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.dependencies import Pagination
from app.models import MovementReason, StockMovement


def record_movement(
    db: Session,
    vehicle_id: int,
    delta: int,
    reason: MovementReason,
    reference_id: int | None = None,
) -> StockMovement:
    """Add a ledger row to the current transaction. The caller commits."""
    movement = StockMovement(
        vehicle_id=vehicle_id, delta=delta, reason=reason.value, reference_id=reference_id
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
