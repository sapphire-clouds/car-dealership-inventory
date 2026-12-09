"""FR-26: optimistic locking on vehicle edits."""

from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

MakeVehicle = Callable[..., dict[str, Any]]


def test_vehicle_starts_at_version_1_with_matching_etag(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    vehicle = make_vehicle()

    response = client.get(f"/api/vehicles/{vehicle['id']}")

    assert vehicle["version"] == 1
    assert response.headers["ETag"] == '"1"'


@pytest.mark.parametrize("via", ["if-match", "body"])
def test_patch_with_current_version_succeeds_and_bumps_version(
    client: TestClient, make_vehicle: MakeVehicle, via: str
) -> None:
    vehicle = make_vehicle()
    body: dict[str, Any] = {"price_cents": 1_234_500}
    headers = {}
    if via == "if-match":
        headers["If-Match"] = '"1"'
    else:
        body["version"] = 1

    response = client.patch(f"/api/vehicles/{vehicle['id']}", json=body, headers=headers)

    assert response.status_code == 200
    assert response.json()["version"] == 2
    assert response.headers["ETag"] == '"2"'


@pytest.mark.parametrize("via", ["if-match", "body"])
def test_patch_with_stale_version_returns_409_and_changes_nothing(
    client: TestClient, make_vehicle: MakeVehicle, via: str
) -> None:
    vehicle = make_vehicle(price_cents=1_000_000)
    client.patch(f"/api/vehicles/{vehicle['id']}", json={"color": "Red", "version": 1})

    body: dict[str, Any] = {"price_cents": 5}
    headers = {}
    if via == "if-match":
        headers["If-Match"] = '"1"'
    else:
        body["version"] = 1
    response = client.patch(f"/api/vehicles/{vehicle['id']}", json=body, headers=headers)

    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "STALE_VERSION"
    assert error["details"] == {"expected_version": 1, "current_version": 2}
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["price_cents"] == 1_000_000


def test_patch_without_version_returns_428(client: TestClient, make_vehicle: MakeVehicle) -> None:
    vehicle = make_vehicle()

    response = client.patch(f"/api/vehicles/{vehicle['id']}", json={"price_cents": 5})

    assert response.status_code == 428
    assert response.json()["error"]["code"] == "PRECONDITION_REQUIRED"


def test_soft_delete_bumps_version(client: TestClient, make_vehicle: MakeVehicle) -> None:
    vehicle = make_vehicle()

    client.delete(f"/api/vehicles/{vehicle['id']}")

    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["version"] == 2
