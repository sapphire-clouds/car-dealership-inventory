"""Vehicle business rules (FR-1 to FR-9)."""

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errors import AppError, not_found
from app.models import Vehicle
from app.schemas import VehicleCreate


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


def create_vehicle(db: Session, data: VehicleCreate) -> Vehicle:
    vehicle = Vehicle(**data.model_dump())
    db.add(vehicle)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise _duplicate_error(vehicle) from exc
    db.refresh(vehicle)
    return vehicle


def get_vehicle(db: Session, vehicle_id: int) -> Vehicle:
    vehicle = db.get(Vehicle, vehicle_id)
    if vehicle is None:
        raise not_found("vehicle", vehicle_id)
    return vehicle
