"""FR-25: Idempotency-Key on POST /api/purchases and POST /api/restocks."""

from collections.abc import Callable
from typing import Any

from fastapi.testclient import TestClient

MakeVehicle = Callable[..., dict[str, Any]]


def purchase_body(vehicle_id: int, quantity: int = 1) -> dict[str, Any]:
    return {
        "vehicle_id": vehicle_id,
        "customer_name": "Asha Rao",
        "customer_email": "asha@example.com",
        "quantity": quantity,
    }


def restock_body(vehicle_id: int, quantity: int = 2) -> dict[str, Any]:
    return {
        "vehicle_id": vehicle_id,
        "quantity": quantity,
        "unit_cost_cents": 1_500_000,
        "supplier": "Acme Auto",
    }


def test_repeated_purchase_key_replays_original_response(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=5)
    headers = {"Idempotency-Key": "purchase-abc-123"}

    first = client.post("/api/purchases", json=purchase_body(vehicle["id"]), headers=headers)
    second = client.post("/api/purchases", json=purchase_body(vehicle["id"]), headers=headers)

    assert first.status_code == second.status_code == 201
    assert second.json() == first.json()
    assert second.headers["Idempotent-Replayed"] == "true"
    assert "Idempotent-Replayed" not in first.headers
    assert client.get("/api/purchases").json()["total"] == 1
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 4


def test_repeated_restock_key_replays_original_response(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=0)
    headers = {"Idempotency-Key": "restock-xyz"}

    first = client.post("/api/restocks", json=restock_body(vehicle["id"]), headers=headers)
    second = client.post("/api/restocks", json=restock_body(vehicle["id"]), headers=headers)

    assert first.status_code == second.status_code == 201
    assert second.json() == first.json()
    assert client.get("/api/restocks").json()["total"] == 1
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 2


def test_same_key_with_different_body_is_rejected(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=5)
    headers = {"Idempotency-Key": "reused-key"}
    client.post("/api/purchases", json=purchase_body(vehicle["id"], 1), headers=headers)

    response = client.post("/api/purchases", json=purchase_body(vehicle["id"], 2), headers=headers)

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "IDEMPOTENCY_KEY_REUSED"
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 4


def test_keys_are_scoped_per_endpoint(client: TestClient, make_vehicle: MakeVehicle) -> None:
    vehicle = make_vehicle(quantity=5)
    headers = {"Idempotency-Key": "shared-key"}

    purchase = client.post("/api/purchases", json=purchase_body(vehicle["id"]), headers=headers)
    restock = client.post("/api/restocks", json=restock_body(vehicle["id"]), headers=headers)

    assert (purchase.status_code, restock.status_code) == (201, 201)


def test_failed_request_is_not_remembered(client: TestClient, make_vehicle: MakeVehicle) -> None:
    vehicle = make_vehicle(quantity=0)
    headers = {"Idempotency-Key": "retry-after-restock"}

    refused = client.post("/api/purchases", json=purchase_body(vehicle["id"]), headers=headers)
    client.post("/api/restocks", json=restock_body(vehicle["id"]))
    retried = client.post("/api/purchases", json=purchase_body(vehicle["id"]), headers=headers)

    assert refused.status_code == 409
    assert retried.status_code == 201


def test_overlong_key_is_rejected(client: TestClient, make_vehicle: MakeVehicle) -> None:
    vehicle = make_vehicle(quantity=5)

    response = client.post(
        "/api/purchases",
        json=purchase_body(vehicle["id"]),
        headers={"Idempotency-Key": "k" * 256},
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
