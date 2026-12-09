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
