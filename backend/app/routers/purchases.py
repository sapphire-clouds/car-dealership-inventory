"""Purchase endpoints."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Purchase
from app.schemas import PurchaseCreate, PurchaseOut
from app.services import purchases as service

router = APIRouter(prefix="/purchases", tags=["purchases"])


@router.post("", response_model=PurchaseOut, status_code=status.HTTP_201_CREATED)
def create_purchase(data: PurchaseCreate, db: Session = Depends(get_db)) -> Purchase:
    return service.create_purchase(db, data)
