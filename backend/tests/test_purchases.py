"""FR-10 to FR-14: purchase workflow."""

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import Settings
from app.database import make_engine

MakeVehicle = Callable[..., dict[str, Any]]


def count_rows(settings: Settings, table: str) -> int:
    engine = make_engine(settings.database_url)
    try:
        with engine.connect() as conn:
            return int(conn.execute(text(f"SELECT COUNT(*) FROM {table}")).scalar_one())
    finally:
        engine.dispose()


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


def test_purchase_snapshots_price_and_ignores_client_totals(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(price_cents=2_899_900, quantity=5)

    response = client.post(
        "/api/purchases",
        json=purchase_payload(vehicle["id"], quantity=2, unit_price_cents=1, total_cents=1),
    )

    assert response.status_code == 201
    body = response.json()
    assert body["unit_price_cents"] == 2_899_900
    assert body["total_cents"] == 5_799_800


def test_purchase_exceeding_stock_returns_409_and_leaves_stock(
    client: TestClient, make_vehicle: MakeVehicle, settings: Settings
) -> None:
    vehicle = make_vehicle(quantity=2)

    response = client.post("/api/purchases", json=purchase_payload(vehicle["id"], quantity=3))

    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "INSUFFICIENT_STOCK"
    assert error["details"] == {"vehicle_id": vehicle["id"], "requested": 3, "available": 2}
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 2
    assert count_rows(settings, "purchases") == 0


def test_purchase_of_discontinued_vehicle_returns_409(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=4)
    client.delete(f"/api/vehicles/{vehicle['id']}")

    response = client.post("/api/purchases", json=purchase_payload(vehicle["id"]))

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "VEHICLE_DISCONTINUED"
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 4


def test_purchase_of_missing_vehicle_returns_404(client: TestClient) -> None:
    response = client.post("/api/purchases", json=purchase_payload(9999))

    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "NOT_FOUND"
    assert error["details"] == {"resource": "vehicle", "id": 9999}


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("quantity", 0),
        ("quantity", -1),
        ("customer_email", "not-an-email"),
        ("customer_email", ""),
        ("customer_name", ""),
        ("customer_name", "   "),
        ("customer_name", "x" * 101),
    ],
)
def test_purchase_rejects_invalid_input(
    client: TestClient, make_vehicle: MakeVehicle, field: str, value: Any
) -> None:
    vehicle = make_vehicle(quantity=5)

    response = client.post("/api/purchases", json=purchase_payload(vehicle["id"], **{field: value}))

    assert response.status_code == 422
    assert field in response.json()["error"]["details"]["fields"]
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 5


def test_get_purchase_by_id_keeps_price_snapshot(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(price_cents=1_000_000)
    created = client.post("/api/purchases", json=purchase_payload(vehicle["id"])).json()
    client.patch(f"/api/vehicles/{vehicle['id']}", json={"price_cents": 2_000_000})

    response = client.get(f"/api/purchases/{created['id']}")

    assert response.status_code == 200
    assert response.json() == created
    assert response.json()["unit_price_cents"] == 1_000_000


def test_get_missing_purchase_returns_404(client: TestClient) -> None:
    response = client.get("/api/purchases/9999")

    assert response.status_code == 404
    assert response.json()["error"]["details"] == {"resource": "purchase", "id": 9999}


def set_created_at(settings: Settings, table: str, row_id: int, timestamp: str) -> None:
    engine = make_engine(settings.database_url)
    try:
        with engine.begin() as conn:
            conn.execute(
                text(f"UPDATE {table} SET created_at = :ts WHERE id = :id"),
                {"ts": timestamp, "id": row_id},
            )
    finally:
        engine.dispose()


def test_list_purchases_paginates_and_filters(
    client: TestClient, make_vehicle: MakeVehicle, settings: Settings
) -> None:
    first = make_vehicle(quantity=10)
    second = make_vehicle(quantity=10)
    dates = ["2026-01-10 09:00:00", "2026-02-15 12:00:00", "2026-03-20 18:30:00"]
    ids = []
    for vehicle, date in zip([first, first, second], dates, strict=True):
        purchase = client.post("/api/purchases", json=purchase_payload(vehicle["id"])).json()
        set_created_at(settings, "purchases", purchase["id"], date)
        ids.append(purchase["id"])

    everything = client.get("/api/purchases").json()
    assert [p["id"] for p in everything["items"]] == list(reversed(ids))
    assert (everything["total"], everything["page"], everything["page_size"]) == (3, 1, 20)

    paged = client.get("/api/purchases", params={"page_size": 2, "page": 2}).json()
    assert [p["id"] for p in paged["items"]] == [ids[0]]

    by_vehicle = client.get("/api/purchases", params={"vehicle_id": first["id"]}).json()
    assert {p["id"] for p in by_vehicle["items"]} == {ids[0], ids[1]}

    in_range = client.get(
        "/api/purchases", params={"from": "2026-02-01", "to": "2026-03-20T18:30:00Z"}
    ).json()
    assert {p["id"] for p in in_range["items"]} == {ids[1], ids[2]}


def test_list_purchases_rejects_bad_dates(client: TestClient) -> None:
    response = client.get("/api/purchases", params={"from": "yesterday"})

    assert response.status_code == 422
    assert "from" in response.json()["error"]["details"]["fields"]
