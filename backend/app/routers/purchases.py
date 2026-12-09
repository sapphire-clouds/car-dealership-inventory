"""Purchase endpoints."""

from datetime import datetime

from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import Pagination, pagination
from app.models import Purchase
from app.schemas import Page, PurchaseCreate, PurchaseOut, error_responses
from app.services import idempotency
from app.services import purchases as service

router = APIRouter(prefix="/purchases", tags=["purchases"])


@router.post(
    "",
    response_model=PurchaseOut,
    status_code=status.HTTP_201_CREATED,
    responses=error_responses(404, 409, 422),
)
def create_purchase(
    data: PurchaseCreate,
    idempotency_key: str | None = Header(
        None, alias="Idempotency-Key", min_length=1, max_length=255
    ),
    db: Session = Depends(get_db),
) -> Purchase:
    idem = idempotency.begin(db, "purchases", idempotency_key, data)
    return service.create_purchase(db, data, idem)


@router.get("/{purchase_id}", response_model=PurchaseOut, responses=error_responses(404, 422))
def get_purchase(purchase_id: int, db: Session = Depends(get_db)) -> Purchase:
    return service.get_purchase(db, purchase_id)


@router.get("", response_model=Page[PurchaseOut], responses=error_responses(422))
def list_purchases(
    vehicle_id: int | None = Query(None, description="Only purchases of this vehicle"),
    start: datetime | None = Query(None, alias="from", description="Inclusive start (ISO 8601)"),
    end: datetime | None = Query(None, alias="to", description="Inclusive end (ISO 8601)"),
    paging: Pagination = Depends(pagination),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    items, total = service.list_purchases(db, paging, vehicle_id, start, end)
    return {"items": items, "total": total, "page": paging.page, "page_size": paging.page_size}
