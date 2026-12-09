"""Restock endpoints."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Restock
from app.schemas import RestockCreate, RestockOut
from app.services import restocks as service

router = APIRouter(prefix="/restocks", tags=["restocks"])


@router.post("", response_model=RestockOut, status_code=status.HTTP_201_CREATED)
def create_restock(data: RestockCreate, db: Session = Depends(get_db)) -> Restock:
    return service.create_restock(db, data)
