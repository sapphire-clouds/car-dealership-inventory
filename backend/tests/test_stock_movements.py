"""FR-24: stock movement ledger."""

from collections.abc import Callable
from typing import Any

from fastapi.testclient import TestClient

MakeVehicle = Callable[..., dict[str, Any]]


def purchase(client: TestClient, vehicle_id: int, quantity: int) -> dict[str, Any]:
    response = client.post(
        "/api/purchases",
        json={
            "vehicle_id": vehicle_id,
            "customer_name": "Asha Rao",
            "customer_email": "asha@example.com",
            "quantity": quantity,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()  # type: ignore[no-any-return]


def test_movements_record_initial_stock_and_purchases(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=3)
    sale = purchase(client, vehicle["id"], 2)

    response = client.get(f"/api/vehicles/{vehicle['id']}/movements")

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    moves = [(m["delta"], m["reason"], m["reference_id"]) for m in body["items"]]
    assert moves == [(3, "initial", None), (-2, "purchase", sale["id"])]
    assert all(m["vehicle_id"] == vehicle["id"] for m in body["items"])
    assert all(m["created_at"].endswith(("Z", "+00:00")) for m in body["items"])


def test_vehicle_created_without_stock_has_no_movements(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=0)

    body = client.get(f"/api/vehicles/{vehicle['id']}/movements").json()

    assert body["items"] == []


def test_refused_purchase_writes_no_movement(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=1)
    client.post(
        "/api/purchases",
        json={
            "vehicle_id": vehicle["id"],
            "customer_name": "Asha Rao",
            "customer_email": "asha@example.com",
            "quantity": 2,
        },
    )

    body = client.get(f"/api/vehicles/{vehicle['id']}/movements").json()

    assert [m["reason"] for m in body["items"]] == ["initial"]


def test_movements_of_missing_vehicle_returns_404(client: TestClient) -> None:
    response = client.get("/api/vehicles/9999/movements")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"
