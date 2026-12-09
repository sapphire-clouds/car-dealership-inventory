"""FR-19, FR-20, FR-28: reports."""

from collections.abc import Callable
from typing import Any

from fastapi.testclient import TestClient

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
