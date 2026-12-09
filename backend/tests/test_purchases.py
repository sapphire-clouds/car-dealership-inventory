"""FR-10 to FR-14: purchase workflow."""

from collections.abc import Callable
from typing import Any

from fastapi.testclient import TestClient

MakeVehicle = Callable[..., dict[str, Any]]


def purchase_payload(vehicle_id: int, **overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "vehicle_id": vehicle_id,
        "customer_name": "Asha Rao",
        "customer_email": "asha@example.com",
        "quantity": 1,
    }
    payload.update(overrides)
    return payload


def test_purchase_records_sale_and_decrements_stock(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=3)

    response = client.post("/api/purchases", json=purchase_payload(vehicle["id"]))

    assert response.status_code == 201
    body = response.json()
    assert isinstance(body["id"], int)
    assert body["vehicle_id"] == vehicle["id"]
    assert body["customer_name"] == "Asha Rao"
    assert body["customer_email"] == "asha@example.com"
    assert body["quantity"] == 1
    assert body["created_at"].endswith(("Z", "+00:00"))
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 2
