"""FR-27: manual stock adjustments."""

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

MakeVehicle = Callable[..., dict[str, Any]]


def test_adjustment_changes_stock_and_writes_ledger_with_reason(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=4)

    response = client.post(
        f"/api/vehicles/{vehicle['id']}/adjust",
        json={"delta": -1, "reason": "Hail damage, written off"},
    )

    assert response.status_code == 201
    movement = response.json()
    assert (movement["delta"], movement["reason"], movement["note"]) == (
        -1,
        "adjustment",
        "Hail damage, written off",
    )
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 3
    moves = client.get(f"/api/vehicles/{vehicle['id']}/movements").json()["items"]
    assert moves[-1] == movement


def test_adjustment_cannot_take_stock_below_zero(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle(quantity=1)

    response = client.post(
        f"/api/vehicles/{vehicle['id']}/adjust", json={"delta": -2, "reason": "Recount"}
    )

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "INSUFFICIENT_STOCK"
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 1


def test_adjustment_of_missing_vehicle_returns_404(client: TestClient) -> None:
    response = client.post("/api/vehicles/9999/adjust", json={"delta": 1, "reason": "Found one"})

    assert response.status_code == 404
    assert response.json()["error"]["details"] == {"resource": "vehicle", "id": 9999}


@pytest.mark.parametrize(
    "body",
    [
        {"delta": 0, "reason": "Nothing"},
        {"delta": 1, "reason": ""},
        {"delta": 1, "reason": "   "},
        {"delta": 1},
        {"reason": "No delta"},
    ],
)
def test_adjustment_requires_non_zero_delta_and_reason(
    client: TestClient, make_vehicle: MakeVehicle, body: dict[str, Any]
) -> None:
    vehicle = make_vehicle(quantity=1)

    response = client.post(f"/api/vehicles/{vehicle['id']}/adjust", json=body)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
