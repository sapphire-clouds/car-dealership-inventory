"""FR-19, FR-20, FR-28: reports."""

from collections.abc import Callable
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import Settings
from app.database import make_engine

MakeVehicle = Callable[..., dict[str, Any]]


def test_low_stock_lists_active_vehicles_at_or_below_threshold(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    empty = make_vehicle(quantity=0)
    two = make_vehicle(quantity=2)
    make_vehicle(quantity=3)
    gone = make_vehicle(quantity=1)
    client.delete(f"/api/vehicles/{gone['id']}")

    default = client.get("/api/reports/low-stock")
    custom = client.get("/api/reports/low-stock", params={"threshold": 0})

    assert default.status_code == 200
    assert default.json()["threshold"] == 2
    assert [v["id"] for v in default.json()["items"]] == [empty["id"], two["id"]]
    assert [v["id"] for v in custom.json()["items"]] == [empty["id"]]


def test_low_stock_rejects_negative_threshold(client: TestClient) -> None:
    response = client.get("/api/reports/low-stock", params={"threshold": -1})

    assert response.status_code == 422
    assert "threshold" in response.json()["error"]["details"]["fields"]


def test_summary_on_empty_database_is_all_zeros(client: TestClient) -> None:
    response = client.get("/api/reports/summary")

    assert response.status_code == 200
    assert response.json() == {
        "total_vehicles": 0,
        "active_vehicles": 0,
        "total_units": 0,
        "inventory_value_cents": 0,
        "revenue_cents": 0,
        "units_sold": 0,
        "low_stock_count": 0,
    }


def test_summary_totals_inventory_value_and_revenue(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    sedan = make_vehicle(price_cents=1_000_000, quantity=3)
    truck = make_vehicle(price_cents=2_000_000, quantity=1)
    client.delete(f"/api/vehicles/{truck['id']}")
    client.post(
        "/api/purchases",
        json={
            "vehicle_id": sedan["id"],
            "customer_name": "Asha Rao",
            "customer_email": "asha@example.com",
            "quantity": 1,
        },
    )

    summary = client.get("/api/reports/summary").json()

    assert summary == {
        "total_vehicles": 2,
        "active_vehicles": 1,
        "total_units": 3,
        "inventory_value_cents": 2 * 1_000_000 + 1 * 2_000_000,
        "revenue_cents": 1_000_000,
        "units_sold": 1,
        "low_stock_count": 1,
    }


def _buy(client: TestClient, vehicle_id: int, quantity: int) -> int:
    response = client.post(
        "/api/purchases",
        json={
            "vehicle_id": vehicle_id,
            "customer_name": "Asha Rao",
            "customer_email": "asha@example.com",
            "quantity": quantity,
        },
    )
    assert response.status_code == 201
    return int(response.json()["id"])


def _backdate(settings: Settings, purchase_id: int, timestamp: str) -> None:
    engine = make_engine(settings.database_url)
    try:
        with engine.begin() as conn:
            conn.execute(
                text("UPDATE purchases SET created_at = :ts WHERE id = :id"),
                {"ts": timestamp, "id": purchase_id},
            )
    finally:
        engine.dispose()


def test_sales_report_groups_by_day_and_make(
    client: TestClient, make_vehicle: MakeVehicle, settings: Settings
) -> None:
    toyota = make_vehicle(make="Toyota", price_cents=1_000_000, quantity=10)
    honda = make_vehicle(make="Honda", price_cents=3_000_000, quantity=10)
    _backdate(settings, _buy(client, toyota["id"], 2), "2026-01-10 09:00:00")
    _backdate(settings, _buy(client, honda["id"], 1), "2026-01-10 17:00:00")
    _backdate(settings, _buy(client, toyota["id"], 1), "2026-01-12 10:00:00")
    _backdate(settings, _buy(client, honda["id"], 1), "2026-02-01 10:00:00")

    by_day = client.get(
        "/api/reports/sales", params={"from": "2026-01-01", "to": "2026-01-31T23:59:59Z"}
    )
    by_make = client.get("/api/reports/sales", params={"group_by": "make"})

    assert by_day.status_code == 200
    assert by_day.json() == {
        "group_by": "day",
        "buckets": [
            {"key": "2026-01-10", "units": 3, "revenue_cents": 5_000_000},
            {"key": "2026-01-12", "units": 1, "revenue_cents": 1_000_000},
        ],
    }
    assert by_make.json() == {
        "group_by": "make",
        "buckets": [
            {"key": "Honda", "units": 2, "revenue_cents": 6_000_000},
            {"key": "Toyota", "units": 3, "revenue_cents": 3_000_000},
        ],
    }


def test_sales_report_rejects_unknown_grouping(client: TestClient) -> None:
    response = client.get("/api/reports/sales", params={"group_by": "color"})

    assert response.status_code == 422
    assert "group_by" in response.json()["error"]["details"]["fields"]


def test_inventory_by_make_sums_units_and_value_largest_first(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    """FE-11: dashboard chart of inventory value by make (all stock on hand, like the summary)."""
    make_vehicle(make="Honda", model="Civic", price_cents=2_000_000, quantity=2)
    make_vehicle(make="Honda", model="Accord", price_cents=3_000_000, quantity=1)
    make_vehicle(make="Toyota", model="Camry", price_cents=2_500_000, quantity=4)
    old = make_vehicle(make="Kia", model="Rio", price_cents=1_000_000, quantity=1)
    client.delete(f"/api/vehicles/{old['id']}")
    make_vehicle(make="Ford", model="Focus", price_cents=1_500_000, quantity=0)

    response = client.get("/api/reports/inventory-by-make")

    assert response.status_code == 200
    assert response.json() == {
        "buckets": [
            {"make": "Toyota", "units": 4, "value_cents": 10_000_000},
            {"make": "Honda", "units": 3, "value_cents": 7_000_000},
            {"make": "Kia", "units": 1, "value_cents": 1_000_000},
            {"make": "Ford", "units": 0, "value_cents": 0},
        ]
    }
