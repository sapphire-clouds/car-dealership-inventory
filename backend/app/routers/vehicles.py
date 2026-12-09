"""Vehicle endpoints. Thin: validation in schemas, rules in services."""

from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Response, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import Pagination, pagination
from app.models import StockMovement, Vehicle
from app.schemas import (
    Page,
    StockAdjustment,
    StockMovementOut,
    VehicleCreate,
    VehicleFilters,
    VehicleOut,
    VehicleUpdate,
    error_responses,
)
from app.services import stock
from app.services import vehicles as service

router = APIRouter(prefix="/vehicles", tags=["vehicles"])


@router.post(
    "",
    response_model=VehicleOut,
    status_code=status.HTTP_201_CREATED,
    responses=error_responses(409, 422),
)
def create_vehicle(data: VehicleCreate, db: Session = Depends(get_db)) -> Vehicle:
    return service.create_vehicle(db, data)


def _etag(vehicle: Vehicle) -> str:
    return f'"{vehicle.version}"'


def _parse_if_match(value: str | None) -> int | None:
    """Accept ``"3"``, ``W/"3"`` or ``3``. Anything unparsable can never match (0)."""
    if value is None:
        return None
    cleaned = value.strip().removeprefix("W/").strip('"')
    return int(cleaned) if cleaned.isdigit() else 0


@router.get("/{vehicle_id}", response_model=VehicleOut, responses=error_responses(404, 422))
def get_vehicle(vehicle_id: int, response: Response, db: Session = Depends(get_db)) -> Vehicle:
    vehicle = service.get_vehicle(db, vehicle_id)
    response.headers["ETag"] = _etag(vehicle)
    return vehicle


@router.get("", response_model=Page[VehicleOut], responses=error_responses(422))
def list_vehicles(
    filters: Annotated[VehicleFilters, Query()],
    paging: Pagination = Depends(pagination),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    items, total = service.list_vehicles(db, filters, paging)
    return {"items": items, "total": total, "page": paging.page, "page_size": paging.page_size}


@router.patch(
    "/{vehicle_id}", response_model=VehicleOut, responses=error_responses(404, 409, 422, 428)
)
def update_vehicle(
    vehicle_id: int,
    data: VehicleUpdate,
    response: Response,
    if_match: str | None = Header(None, alias="If-Match", max_length=64),
    db: Session = Depends(get_db),
) -> Vehicle:
    expected = data.version if data.version is not None else _parse_if_match(if_match)
    vehicle = service.update_vehicle(db, vehicle_id, data, expected)
    response.headers["ETag"] = _etag(vehicle)
    return vehicle


@router.delete(
    "/{vehicle_id}", status_code=status.HTTP_204_NO_CONTENT, responses=error_responses(404, 422)
)
def delete_vehicle(vehicle_id: int, db: Session = Depends(get_db)) -> Response:
    service.discontinue_vehicle(db, vehicle_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{vehicle_id}/adjust",
    response_model=StockMovementOut,
    status_code=status.HTTP_201_CREATED,
    responses=error_responses(404, 409, 422),
)
def adjust_vehicle_stock(
    vehicle_id: int, data: StockAdjustment, db: Session = Depends(get_db)
) -> StockMovement:
    return stock.adjust_stock(db, vehicle_id, data)


@router.get(
    "/{vehicle_id}/movements",
    response_model=Page[StockMovementOut],
    responses=error_responses(404, 422),
)
def list_vehicle_movements(
    vehicle_id: int,
    paging: Pagination = Depends(pagination),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    service.get_vehicle(db, vehicle_id)
    items, total = stock.list_movements(db, vehicle_id, paging)
    return {"items": items, "total": total, "page": paging.page, "page_size": paging.page_size}
