"""FR-1 to FR-9: vehicle management."""

from typing import Any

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
