"""Vehicle business rules (FR-1 to FR-9)."""

from sqlalchemy.orm import Session

from app.models import Vehicle
from app.schemas import VehicleCreate


def create_vehicle(db: Session, data: VehicleCreate) -> Vehicle:
    vehicle = Vehicle(**data.model_dump())
    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    return vehicle
