"""Vehicle business rules (FR-1 to FR-9)."""

from sqlalchemy import Select, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.orm.exc import StaleDataError

from app.dependencies import Pagination
from app.errors import AppError, not_found
from app.models import MovementReason, Vehicle, VehicleStatus
from app.schemas import VehicleCreate, VehicleFilters, VehicleUpdate
from app.services.stock import record_movement

SORT_COLUMNS = {
    "price": Vehicle.price_cents,
    "year": Vehicle.year,
    "created_at": Vehicle.created_at,
}


def _duplicate_error(vehicle: Vehicle) -> AppError:
    return AppError(
        409,
        "DUPLICATE_VEHICLE",
        "A vehicle with the same make, model, year, trim and color already exists",
        {
            "make": vehicle.make,
            "model": vehicle.model,
            "year": vehicle.year,
            "trim": vehicle.trim,
            "color": vehicle.color,
        },
    )


def _flush_or_duplicate(db: Session, vehicle: Vehicle) -> None:
    """Flush, translating the identity unique constraint into DUPLICATE_VEHICLE (FR-3)."""
    error = _duplicate_error(vehicle)  # capture attempted values before a failed flush
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise error from exc


def create_vehicle(db: Session, data: VehicleCreate) -> Vehicle:
    vehicle = Vehicle(**data.model_dump())
    db.add(vehicle)
    _flush_or_duplicate(db, vehicle)
    if vehicle.quantity:
        record_movement(db, vehicle.id, vehicle.quantity, MovementReason.INITIAL)
    db.commit()
    db.refresh(vehicle)
    return vehicle


def get_vehicle(db: Session, vehicle_id: int) -> Vehicle:
    vehicle = db.get(Vehicle, vehicle_id)
    if vehicle is None:
        raise not_found("vehicle", vehicle_id)
    return vehicle


def _filtered_query(filters: VehicleFilters) -> Select[Vehicle]:
    query = select(Vehicle)
    if filters.make:
        query = query.where(func.lower(Vehicle.make) == filters.make.strip().lower())
    if filters.model:
        query = query.where(func.lower(Vehicle.model) == filters.model.strip().lower())
    if filters.year is not None:
        query = query.where(Vehicle.year == filters.year)
    if filters.min_price is not None:
        query = query.where(Vehicle.price_cents >= filters.min_price)
    if filters.max_price is not None:
        query = query.where(Vehicle.price_cents <= filters.max_price)
    if filters.status is not None:
        query = query.where(Vehicle.status == filters.status)
    if filters.in_stock is True:
        query = query.where(Vehicle.quantity > 0)
    elif filters.in_stock is False:
        query = query.where(Vehicle.quantity == 0)
    if filters.q and filters.q.strip():
        term = filters.q.strip().lower()
        query = query.where(
            or_(
                *(
                    func.lower(column).contains(term, autoescape=True)
                    for column in (Vehicle.make, Vehicle.model, Vehicle.trim, Vehicle.color)
                )
            )
        )
    return query


def list_vehicles(
    db: Session, filters: VehicleFilters, paging: Pagination
) -> tuple[list[Vehicle], int]:
    query = _filtered_query(filters)
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    column = SORT_COLUMNS[filters.sort_by]
    ordering = (
        (column.asc(), Vehicle.id.asc())
        if filters.order == "asc"
        else (column.desc(), Vehicle.id.desc())
    )
    items = db.scalars(
        query.order_by(*ordering).offset(paging.offset).limit(paging.page_size)
    ).all()
    return list(items), total


def _stale(vehicle_id: int, expected: int, current: int) -> AppError:
    return AppError(
        409,
        "STALE_VERSION",
        "The vehicle was changed by someone else; reload and retry",
        {"expected_version": expected, "current_version": current},
    )


def update_vehicle(
    db: Session, vehicle_id: int, data: VehicleUpdate, expected_version: int | None
) -> Vehicle:
    """Apply a PATCH guarded by optimistic locking (FR-8, FR-26)."""
    vehicle = get_vehicle(db, vehicle_id)
    if expected_version is None:
        raise AppError(
            428,
            "PRECONDITION_REQUIRED",
            "Send the vehicle's current version as If-Match or a 'version' field",
            {"current_version": vehicle.version},
        )
    if vehicle.version != expected_version:
        raise _stale(vehicle_id, expected_version, vehicle.version)
    for field, value in data.model_dump(exclude_unset=True, exclude={"version"}).items():
        setattr(vehicle, field, value)
    try:
        _flush_or_duplicate(db, vehicle)
    except StaleDataError as exc:  # a concurrent PATCH committed between our read and write
        db.rollback()
        raise _stale(vehicle_id, expected_version, get_vehicle(db, vehicle_id).version) from exc
    db.commit()
    db.refresh(vehicle)
    return vehicle


def discontinue_vehicle(db: Session, vehicle_id: int) -> None:
    """Soft delete (FR-9): the row is kept so purchase history stays intact."""
    vehicle = get_vehicle(db, vehicle_id)
    vehicle.status = VehicleStatus.DISCONTINUED.value
    db.commit()
