"""Pydantic request and response schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class VehicleCreate(BaseModel):
    make: str
    model: str
    year: int
    trim: str = ""
    color: str = ""
    price_cents: int
    quantity: int = 0


class VehicleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    make: str
    model: str
    year: int
    trim: str
    color: str
    price_cents: int
    quantity: int
    status: str
    created_at: datetime
    updated_at: datetime
