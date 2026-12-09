"""FR-24: stock movement ledger."""

import random
from collections.abc import Callable
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import Settings
from app.database import make_engine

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


def ledger_snapshot(settings: Settings) -> list[tuple[int, int, int]]:
    """(vehicle_id, quantity, sum of ledger deltas) for every vehicle."""
    engine = make_engine(settings.database_url)
    try:
        with engine.connect() as conn:
            rows = conn.execute(
                text(
                    "SELECT v.id, v.quantity, COALESCE(SUM(m.delta), 0) "
                    "FROM vehicles v LEFT JOIN stock_movements m ON m.vehicle_id = v.id "
                    "GROUP BY v.id ORDER BY v.id"
                )
            ).all()
    finally:
        engine.dispose()
    return [(int(r[0]), int(r[1]), int(r[2])) for r in rows]


def test_quantity_equals_sum_of_ledger_deltas_for_every_vehicle(
    client: TestClient, make_vehicle: MakeVehicle, settings: Settings
) -> None:
    rng = random.Random(20261210)
    vehicles = [make_vehicle(quantity=rng.randint(0, 6)) for _ in range(8)]
    statuses = {201: 0, 409: 0}
    for _ in range(60):
        vehicle = rng.choice(vehicles)
        if rng.random() < 0.05:
            client.delete(f"/api/vehicles/{vehicle['id']}")
            continue
        response = client.post(
            "/api/purchases",
            json={
                "vehicle_id": vehicle["id"],
                "customer_name": "Load Test",
                "customer_email": "load@example.com",
                "quantity": rng.randint(1, 3),
            },
        )
        statuses[response.status_code] += 1

    snapshot = ledger_snapshot(settings)
    assert len(snapshot) == len(vehicles)
    for _vehicle_id, quantity, ledger_sum in snapshot:
        assert quantity == ledger_sum
        assert quantity >= 0
    assert statuses[201] > 0 and statuses[409] > 0  # both paths were exercised
