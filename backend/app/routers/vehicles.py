"""Vehicle endpoints. Thin: validation in schemas, rules in services."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import Pagination, pagination
from app.models import Vehicle
from app.schemas import Page, VehicleCreate, VehicleOut
from app.services import vehicles as service

router = APIRouter(prefix="/vehicles", tags=["vehicles"])


@router.post("", response_model=VehicleOut, status_code=status.HTTP_201_CREATED)
def create_vehicle(data: VehicleCreate, db: Session = Depends(get_db)) -> Vehicle:
    return service.create_vehicle(db, data)


@router.get("/{vehicle_id}", response_model=VehicleOut)
def get_vehicle(vehicle_id: int, db: Session = Depends(get_db)) -> Vehicle:
    return service.get_vehicle(db, vehicle_id)


@router.get("", response_model=Page[VehicleOut])
def list_vehicles(
    paging: Pagination = Depends(pagination), db: Session = Depends(get_db)
) -> dict[str, object]:
    items, total = service.list_vehicles(db, paging)
    return {"items": items, "total": total, "page": paging.page, "page_size": paging.page_size}
