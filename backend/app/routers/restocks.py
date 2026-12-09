"""Restock endpoints."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import Pagination, pagination
from app.models import Restock
from app.schemas import Page, RestockCreate, RestockOut
from app.services import restocks as service

router = APIRouter(prefix="/restocks", tags=["restocks"])


@router.post("", response_model=RestockOut, status_code=status.HTTP_201_CREATED)
def create_restock(data: RestockCreate, db: Session = Depends(get_db)) -> Restock:
    return service.create_restock(db, data)


@router.get("", response_model=Page[RestockOut])
def list_restocks(
    vehicle_id: int | None = Query(None, description="Only restocks of this vehicle"),
    paging: Pagination = Depends(pagination),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    items, total = service.list_restocks(db, paging, vehicle_id)
    return {"items": items, "total": total, "page": paging.page, "page_size": paging.page_size}
