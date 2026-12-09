"""FR-1 to FR-9: vehicle management."""

from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient


def vehicle_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "make": "Toyota",
        "model": "Camry",
        "year": 2024,
        "trim": "XLE",
        "color": "Silver",
        "price_cents": 2_899_900,
        "quantity": 3,
    }
    payload.update(overrides)
    return payload


def test_create_vehicle_returns_201_with_stored_record(client: TestClient) -> None:
    response = client.post("/api/vehicles", json=vehicle_payload())

    assert response.status_code == 201
    body = response.json()
    assert isinstance(body["id"], int)
    assert body["make"] == "Toyota"
    assert body["model"] == "Camry"
    assert body["year"] == 2024
    assert body["trim"] == "XLE"
    assert body["color"] == "Silver"
    assert body["price_cents"] == 2_899_900
    assert body["quantity"] == 3
    assert body["status"] == "active"
    assert body["created_at"].endswith(("Z", "+00:00"))
    assert body["updated_at"].endswith(("Z", "+00:00"))


def test_create_vehicle_with_missing_fields_returns_422_with_field_errors(
    client: TestClient,
) -> None:
    response = client.post("/api/vehicles", json={"make": "Toyota"})

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert set(error["details"]["fields"]) >= {"model", "year", "price_cents"}


NEXT_YEAR = datetime.now(UTC).year + 1


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("price_cents", 0),
        ("price_cents", -100),
        ("year", 1979),
        ("year", NEXT_YEAR + 1),
        ("quantity", -1),
        ("make", ""),
        ("make", "   "),
        ("make", "x" * 51),
        ("model", ""),
        ("trim", "x" * 51),
        ("color", "x" * 51),
    ],
)
def test_create_vehicle_rejects_invalid_field(client: TestClient, field: str, value: Any) -> None:
    response = client.post("/api/vehicles", json=vehicle_payload(**{field: value}))

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert field in error["details"]["fields"]


def test_create_vehicle_accepts_boundary_years(client: TestClient) -> None:
    oldest = client.post("/api/vehicles", json=vehicle_payload(year=1980))
    newest = client.post("/api/vehicles", json=vehicle_payload(year=NEXT_YEAR))

    assert oldest.status_code == 201
    assert newest.status_code == 201


@pytest.mark.parametrize(
    "identity",
    [
        {},
        {"trim": "", "color": ""},
    ],
    ids=["with-trim-and-color", "blank-trim-and-color"],
)
def test_create_duplicate_vehicle_returns_409(client: TestClient, identity: dict[str, str]) -> None:
    first = client.post("/api/vehicles", json=vehicle_payload(**identity))
    second = client.post("/api/vehicles", json=vehicle_payload(price_cents=1, **identity))

    assert first.status_code == 201
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "DUPLICATE_VEHICLE"


def test_get_vehicle_by_id(client: TestClient) -> None:
    created = client.post("/api/vehicles", json=vehicle_payload()).json()

    response = client.get(f"/api/vehicles/{created['id']}")

    assert response.status_code == 200
    assert response.json() == created


def test_get_missing_vehicle_returns_404(client: TestClient) -> None:
    response = client.get("/api/vehicles/9999")

    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "NOT_FOUND"
    assert error["details"] == {"resource": "vehicle", "id": 9999}


def create_many(client: TestClient, count: int) -> list[dict[str, Any]]:
    created = []
    for index in range(count):
        response = client.post("/api/vehicles", json=vehicle_payload(model=f"Model {index:02d}"))
        assert response.status_code == 201
        created.append(response.json())
    return created


def test_list_vehicles_is_paginated_with_default_page_size(client: TestClient) -> None:
    create_many(client, 25)

    first = client.get("/api/vehicles").json()
    second = client.get("/api/vehicles", params={"page": 2}).json()
    custom = client.get("/api/vehicles", params={"page": 3, "page_size": 10}).json()

    assert (len(first["items"]), first["total"], first["page"], first["page_size"]) == (
        20,
        25,
        1,
        20,
    )
    assert (len(second["items"]), second["page"]) == (5, 2)
    assert (len(custom["items"]), custom["page_size"]) == (5, 10)
    first_ids = {item["id"] for item in first["items"]}
    assert first_ids.isdisjoint(item["id"] for item in second["items"])


@pytest.mark.parametrize("params", [{"page_size": 101}, {"page_size": 0}, {"page": 0}])
def test_list_vehicles_rejects_bad_pagination(client: TestClient, params: dict[str, int]) -> None:
    response = client.get("/api/vehicles", params=params)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
