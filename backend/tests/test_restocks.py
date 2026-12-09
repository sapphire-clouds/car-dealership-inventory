"""FR-15 to FR-18: restock workflow."""

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

MakeVehicle = Callable[..., dict[str, Any]]


def restock_payload(vehicle_id: int, **overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "vehicle_id": vehicle_id,
        "quantity": 5,
        "unit_cost_cents": 2_100_000,
        "supplier": "Toyota Motor North America",
    }
    payload.update(overrides)
    return payload


def test_restock_returns_201_increments_stock_and_writes_ledger(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=1)

    response = client.post("/api/restocks", json=restock_payload(vehicle["id"]))

    assert response.status_code == 201
    body = response.json()
    assert isinstance(body["id"], int)
    assert body["vehicle_id"] == vehicle["id"]
    assert body["quantity"] == 5
    assert body["unit_cost_cents"] == 2_100_000
    assert body["supplier"] == "Toyota Motor North America"
    assert body["created_at"].endswith(("Z", "+00:00"))
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 6
    moves = client.get(f"/api/vehicles/{vehicle['id']}/movements").json()["items"]
    assert (moves[-1]["delta"], moves[-1]["reason"], moves[-1]["reference_id"]) == (
        5,
        "restock",
        body["id"],
    )


def test_restock_of_missing_vehicle_returns_404(client: TestClient) -> None:
    response = client.post("/api/restocks", json=restock_payload(9999))

    assert response.status_code == 404
    assert response.json()["error"]["details"] == {"resource": "vehicle", "id": 9999}


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("quantity", 0),
        ("quantity", -3),
        ("unit_cost_cents", 0),
        ("unit_cost_cents", -1),
        ("supplier", ""),
        ("supplier", "  "),
        ("supplier", "x" * 101),
    ],
)
def test_restock_rejects_non_positive_values_and_blank_supplier(
    client: TestClient, make_vehicle: MakeVehicle, field: str, value: Any
) -> None:
    vehicle = make_vehicle(quantity=2)

    response = client.post("/api/restocks", json=restock_payload(vehicle["id"], **{field: value}))

    assert response.status_code == 422
    assert field in response.json()["error"]["details"]["fields"]
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 2


def test_restock_reactivates_discontinued_vehicle(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=0)
    client.delete(f"/api/vehicles/{vehicle['id']}")

    response = client.post("/api/restocks", json=restock_payload(vehicle["id"], quantity=2))

    assert response.status_code == 201
    stored = client.get(f"/api/vehicles/{vehicle['id']}").json()
    assert (stored["status"], stored["quantity"]) == ("active", 2)


def test_list_restocks_paginates_and_filters_by_vehicle(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    first = make_vehicle()
    second = make_vehicle()
    ids = [
        client.post("/api/restocks", json=restock_payload(vehicle["id"])).json()["id"]
        for vehicle in (first, second, first)
    ]

    everything = client.get("/api/restocks").json()
    assert [r["id"] for r in everything["items"]] == list(reversed(ids))
    assert (everything["total"], everything["page"], everything["page_size"]) == (3, 1, 20)

    paged = client.get("/api/restocks", params={"page": 2, "page_size": 2}).json()
    assert [r["id"] for r in paged["items"]] == [ids[0]]

    by_vehicle = client.get("/api/restocks", params={"vehicle_id": first["id"]}).json()
    assert {r["id"] for r in by_vehicle["items"]} == {ids[0], ids[2]}
    assert client.get("/api/restocks", params={"page_size": 500}).status_code == 422
