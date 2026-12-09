"""Restock business rules (FR-15 to FR-18)."""

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.dependencies import Pagination
from app.errors import not_found
from app.models import MovementReason, Restock, Vehicle, VehicleStatus, utcnow
from app.schemas import RestockCreate, RestockOut
from app.services import idempotency
from app.services.idempotency import IdempotentRequest
from app.services.stock import record_movement


def create_restock(
    db: Session, data: RestockCreate, idem: IdempotentRequest | None = None
) -> Restock:
    """Increment stock and record the delivery in one transaction (FR-15, FR-25)."""
    updated = db.execute(
        update(Vehicle)
        .where(Vehicle.id == data.vehicle_id)
        .values(
            quantity=Vehicle.quantity + data.quantity,
            status=VehicleStatus.ACTIVE.value,  # FR-17: a restock reactivates
            updated_at=utcnow(),
        )
        .returning(Vehicle.id)
    ).scalar_one_or_none()
    if updated is None:
        db.rollback()
        raise not_found("vehicle", data.vehicle_id)
    restock = Restock(**data.model_dump())
    db.add(restock)
    db.flush()
    record_movement(db, data.vehicle_id, data.quantity, MovementReason.RESTOCK, restock.id)
    idempotency.remember(db, idem, 201, RestockOut.model_validate(restock))
    idempotency.commit(db, idem)
    db.refresh(restock)
    return restock


def list_restocks(
    db: Session, paging: Pagination, vehicle_id: int | None = None
) -> tuple[list[Restock], int]:
    query = select(Restock)
    if vehicle_id is not None:
        query = query.where(Restock.vehicle_id == vehicle_id)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(
        query.order_by(Restock.created_at.desc(), Restock.id.desc())
        .offset(paging.offset)
        .limit(paging.page_size)
    ).all()
    return list(items), total
