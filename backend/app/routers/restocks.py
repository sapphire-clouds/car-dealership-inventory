"""Restock endpoints."""

from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import Pagination, pagination
from app.models import Restock
from app.schemas import Page, RestockCreate, RestockOut, error_responses
from app.services import idempotency
from app.services import restocks as service

router = APIRouter(prefix="/restocks", tags=["restocks"])


@router.post(
    "",
    response_model=RestockOut,
    status_code=status.HTTP_201_CREATED,
    responses=error_responses(404, 409, 422),
)
def create_restock(
    data: RestockCreate,
    idempotency_key: str | None = Header(
        None, alias="Idempotency-Key", min_length=1, max_length=255
    ),
    db: Session = Depends(get_db),
) -> Restock:
    idem = idempotency.begin(db, "restocks", idempotency_key, data)
    return service.create_restock(db, data, idem)


@router.get("", response_model=Page[RestockOut], responses=error_responses(422))
def list_restocks(
    vehicle_id: int | None = Query(None, description="Only restocks of this vehicle"),
    paging: Pagination = Depends(pagination),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    items, total = service.list_restocks(db, paging, vehicle_id)
    return {"items": items, "total": total, "page": paging.page, "page_size": paging.page_size}
