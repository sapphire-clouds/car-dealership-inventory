"""Report endpoints."""

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import LowStockReport, SummaryReport
from app.services import reports as service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/low-stock", response_model=LowStockReport)
def low_stock(
    request: Request,
    threshold: int | None = Query(
        None, ge=0, le=100_000, description="Defaults to CDIS_LOW_STOCK_THRESHOLD (2)"
    ),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    limit = threshold if threshold is not None else request.app.state.settings.low_stock_threshold
    return {"threshold": limit, "items": service.low_stock(db, limit)}


@router.get("/summary", response_model=SummaryReport)
def summary(request: Request, db: Session = Depends(get_db)) -> dict[str, int]:
    return service.summary(db, request.app.state.settings.low_stock_threshold)
