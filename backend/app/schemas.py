"""Pydantic request and response schemas."""

from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    field_validator,
)

MIN_YEAR = 1980
MAX_PRICE_CENTS = 10_000_000_000  # $100M sanity cap (NFR-4 input limits)
MAX_QUANTITY = 100_000

RequiredText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
OptionalText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=50)]
PriceCents = Annotated[int, Field(gt=0, le=MAX_PRICE_CENTS)]


def max_model_year() -> int:
    return datetime.now(UTC).year + 1


VEHICLE_EXAMPLE: dict[str, Any] = {
    "id": 3,
    "make": "Toyota",
    "model": "Camry",
    "year": 2024,
    "trim": "XLE",
    "color": "Silver",
    "price_cents": 2_899_900,
    "quantity": 4,
    "status": "active",
    "version": 1,
    "created_at": "2026-06-01T10:15:00Z",
    "updated_at": "2026-06-02T08:00:00Z",
}


class ErrorBody(BaseModel):
    code: str
    message: str
    details: dict[str, Any] = {}


class ErrorResponse(BaseModel):
    """Standard error envelope used by every error response (SRS section 6)."""

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "error": {
                        "code": "INSUFFICIENT_STOCK",
                        "message": "Only 2 unit(s) in stock",
                        "details": {"vehicle_id": 3, "requested": 4, "available": 2},
                    }
                }
            ]
        }
    )

    error: ErrorBody


ERROR_DESCRIPTIONS = {
    404: "Resource not found (`NOT_FOUND`)",
    409: "Conflict: `DUPLICATE_VEHICLE`, `INSUFFICIENT_STOCK`, `VEHICLE_DISCONTINUED`, "
    "`STALE_VERSION` or `IDEMPOTENCY_KEY_REUSED`",
    422: "Validation failed (`VALIDATION_ERROR`); `details.fields` maps field to message",
    428: "PATCH sent without If-Match or `version` (`PRECONDITION_REQUIRED`)",
    500: "Unexpected server error (`INTERNAL_ERROR`)",
    503: "Database unavailable (`SERVICE_UNAVAILABLE`)",
}


def error_responses(*codes: int) -> dict[int | str, dict[str, Any]]:
    """OpenAPI ``responses=`` entries documenting the standard error format (plus 500)."""
    return {
        code: {"model": ErrorResponse, "description": ERROR_DESCRIPTIONS[code]}
        for code in (*codes, 500)
    }


class HealthOut(BaseModel):
    model_config = ConfigDict(json_schema_extra={"examples": [{"status": "ok"}]})

    status: str


class VehicleCreate(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "make": "Toyota",
                    "model": "Camry",
                    "year": 2024,
                    "trim": "XLE",
                    "color": "Silver",
                    "price_cents": 2_899_900,
                    "quantity": 4,
                }
            ]
        }
    )

    make: RequiredText
    model: RequiredText
    year: int = Field(ge=MIN_YEAR)
    trim: OptionalText = ""
    color: OptionalText = ""
    price_cents: PriceCents
    quantity: int = Field(default=0, ge=0, le=MAX_QUANTITY)

    @field_validator("year")
    @classmethod
    def year_not_beyond_next_model_year(cls, value: int) -> int:
        if value > max_model_year():
            raise ValueError(f"year must be between {MIN_YEAR} and {max_model_year()}")
        return value


class VehicleUpdate(BaseModel):
    """PATCH body: descriptive fields and price only (FR-8).

    Unknown fields (including ``quantity`` and ``status``) are rejected: stock only
    changes through purchases, restocks and adjustments.
    """

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={"examples": [{"price_cents": 2_749_900, "color": "Blue", "version": 1}]},
    )

    make: RequiredText | None = None
    model: RequiredText | None = None
    year: int | None = Field(default=None, ge=MIN_YEAR)
    trim: OptionalText | None = None
    color: OptionalText | None = None
    price_cents: PriceCents | None = None
    version: int | None = Field(
        default=None, ge=1, description="Current version; alternative to If-Match (FR-26)"
    )

    @field_validator("*", mode="before")
    @classmethod
    def reject_explicit_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("may not be null")
        return value

    @field_validator("year")
    @classmethod
    def year_not_beyond_next_model_year(cls, value: int | None) -> int | None:
        if value is not None and value > max_model_year():
            raise ValueError(f"year must be between {MIN_YEAR} and {max_model_year()}")
        return value


class VehicleOut(BaseModel):
    model_config = ConfigDict(
        from_attributes=True, json_schema_extra={"examples": [VEHICLE_EXAMPLE]}
    )

    id: int
    make: str
    model: str
    year: int
    trim: str
    color: str
    price_cents: int
    quantity: int
    status: str
    version: int
    created_at: datetime
    updated_at: datetime


class Page[T](BaseModel):
    items: list[T]
    total: int
    page: int
    page_size: int


class VehicleFilters(BaseModel):
    """Query parameters for GET /api/vehicles (FR-5, FR-6)."""

    make: str | None = Field(default=None, max_length=50)
    model: str | None = Field(default=None, max_length=50)
    year: int | None = None
    min_price: int | None = Field(default=None, ge=0, description="Minimum price in cents")
    max_price: int | None = Field(default=None, ge=0, description="Maximum price in cents")
    status: Literal["active", "discontinued"] | None = None
    in_stock: bool | None = None
    q: str | None = Field(default=None, max_length=100, description="Free-text search")
    sort_by: Literal["price", "year", "created_at"] = "created_at"
    order: Literal["asc", "desc"] = "desc"


class PurchaseCreate(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "vehicle_id": 3,
                    "customer_name": "Asha Rao",
                    "customer_email": "asha@example.com",
                    "quantity": 1,
                }
            ]
        }
    )

    vehicle_id: int
    customer_name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
    ]
    customer_email: EmailStr
    quantity: int = Field(ge=1, le=MAX_QUANTITY)


class PurchaseOut(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "examples": [
                {
                    "id": 17,
                    "vehicle_id": 3,
                    "customer_name": "Asha Rao",
                    "customer_email": "asha@example.com",
                    "quantity": 1,
                    "unit_price_cents": 2_899_900,
                    "total_cents": 2_899_900,
                    "created_at": "2026-06-03T14:22:00Z",
                }
            ]
        },
    )

    id: int
    vehicle_id: int
    customer_name: str
    customer_email: str
    quantity: int
    unit_price_cents: int
    total_cents: int
    created_at: datetime


class RestockCreate(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "vehicle_id": 3,
                    "quantity": 5,
                    "unit_cost_cents": 2_450_000,
                    "supplier": "Toyota Motor North America",
                }
            ]
        }
    )

    vehicle_id: int
    quantity: int = Field(ge=1, le=MAX_QUANTITY)
    unit_cost_cents: PriceCents
    supplier: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class RestockOut(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "examples": [
                {
                    "id": 8,
                    "vehicle_id": 3,
                    "quantity": 5,
                    "unit_cost_cents": 2_450_000,
                    "supplier": "Toyota Motor North America",
                    "created_at": "2026-06-04T09:00:00Z",
                }
            ]
        },
    )

    id: int
    vehicle_id: int
    quantity: int
    unit_cost_cents: int
    supplier: str
    created_at: datetime


class StockMovementOut(BaseModel):
    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "examples": [
                {
                    "id": 41,
                    "vehicle_id": 3,
                    "delta": -1,
                    "reason": "purchase",
                    "reference_id": 17,
                    "note": None,
                    "created_at": "2026-06-03T14:22:00Z",
                }
            ]
        },
    )

    id: int
    vehicle_id: int
    delta: int
    reason: str
    reference_id: int | None
    note: str | None
    created_at: datetime


class LowStockReport(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [{"threshold": 2, "items": [VEHICLE_EXAMPLE | {"quantity": 1}]}]
        }
    )

    threshold: int
    items: list[VehicleOut]


class SummaryReport(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "total_vehicles": 40,
                    "active_vehicles": 37,
                    "total_units": 112,
                    "inventory_value_cents": 412_300_000,
                    "revenue_cents": 389_950_000,
                    "units_sold": 150,
                    "low_stock_count": 6,
                }
            ]
        }
    )

    total_vehicles: int
    active_vehicles: int
    total_units: int
    inventory_value_cents: int
    revenue_cents: int
    units_sold: int
    low_stock_count: int


class SalesBucket(BaseModel):
    key: str
    units: int
    revenue_cents: int


class SalesReport(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "group_by": "make",
                    "buckets": [
                        {"key": "Honda", "units": 21, "revenue_cents": 54_600_000},
                        {"key": "Toyota", "units": 34, "revenue_cents": 91_200_000},
                    ],
                }
            ]
        }
    )

    group_by: Literal["day", "make"]
    buckets: list[SalesBucket]


class MakeInventory(BaseModel):
    make: str
    units: int
    value_cents: int


class InventoryByMakeReport(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "buckets": [
                        {"make": "Toyota", "units": 12, "value_cents": 34_798_800},
                        {"make": "Honda", "units": 9, "value_cents": 22_491_000},
                    ]
                }
            ]
        }
    )

    buckets: list[MakeInventory]


class StockAdjustment(BaseModel):
    """Manual stock correction (FR-27). ``reason`` is mandatory and kept in the ledger."""

    model_config = ConfigDict(
        json_schema_extra={"examples": [{"delta": -1, "reason": "Hail damage, written off"}]}
    )

    delta: int = Field(ge=-MAX_QUANTITY, le=MAX_QUANTITY)
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]

    @field_validator("delta")
    @classmethod
    def delta_not_zero(cls, value: int) -> int:
        if value == 0:
            raise ValueError("delta must not be zero")
        return value
