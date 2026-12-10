"""Report endpoints."""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    InventoryByMakeReport,
    LowStockReport,
    SalesReport,
    SummaryReport,
    error_responses,
)
from app.services import reports as service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/low-stock", response_model=LowStockReport, responses=error_responses(422))
def low_stock(
    request: Request,
    threshold: int | None = Query(
        None, ge=0, le=100_000, description="Defaults to CDIS_LOW_STOCK_THRESHOLD (2)"
    ),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    limit = threshold if threshold is not None else request.app.state.settings.low_stock_threshold
    return {"threshold": limit, "items": service.low_stock(db, limit)}


@router.get("/summary", response_model=SummaryReport, responses=error_responses())
def summary(request: Request, db: Session = Depends(get_db)) -> dict[str, int]:
    return service.summary(db, request.app.state.settings.low_stock_threshold)


@router.get("/sales", response_model=SalesReport, responses=error_responses(422))
def sales(
    group_by: Literal["day", "make"] = Query("day", description="Bucket by sale day or make"),
    start: datetime | None = Query(None, alias="from", description="Inclusive start (ISO 8601)"),
    end: datetime | None = Query(None, alias="to", description="Inclusive end (ISO 8601)"),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    return {"group_by": group_by, "buckets": service.sales(db, group_by, start, end)}


@router.get("/inventory-by-make", response_model=InventoryByMakeReport, responses=error_responses())
def inventory_by_make(db: Session = Depends(get_db)) -> dict[str, object]:
    return {"buckets": service.inventory_by_make(db)}
