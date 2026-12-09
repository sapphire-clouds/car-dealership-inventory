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


INVENTORY = [
    {"make": "Toyota", "model": "Camry", "year": 2024, "trim": "XLE", "color": "Silver",
     "price_cents": 2_899_900, "quantity": 3},
    {"make": "Toyota", "model": "Corolla", "year": 2023, "trim": "LE", "color": "White",
     "price_cents": 2_199_900, "quantity": 0},
    {"make": "Honda", "model": "Civic", "year": 2024, "trim": "Sport", "color": "Blue",
     "price_cents": 2_499_900, "quantity": 5},
    {"make": "Honda", "model": "Accord", "year": 2022, "trim": "EX", "color": "Black",
     "price_cents": 2_699_900, "quantity": 1},
    {"make": "Ford", "model": "Mustang", "year": 2024, "trim": "GT", "color": "Race Red",
     "price_cents": 4_299_900, "quantity": 2},
]  # fmt: skip


@pytest.fixture
def inventory(client: TestClient) -> dict[str, int]:
    ids = {}
    for vehicle in INVENTORY:
        response = client.post("/api/vehicles", json=vehicle)
        assert response.status_code == 201
        ids[vehicle["model"]] = response.json()["id"]
    return ids


def list_models(client: TestClient, **params: Any) -> list[str]:
    response = client.get("/api/vehicles", params=params)
    assert response.status_code == 200, response.text
    return [item["model"] for item in response.json()["items"]]


@pytest.mark.usefixtures("inventory")
@pytest.mark.parametrize(
    ("params", "expected"),
    [
        ({"make": "Toyota"}, {"Camry", "Corolla"}),
        ({"make": "honda"}, {"Civic", "Accord"}),
        ({"model": "civic"}, {"Civic"}),
        ({"year": 2024}, {"Camry", "Civic", "Mustang"}),
        ({"make": "Toyota", "year": 2024}, {"Camry"}),
    ],
)
def test_list_vehicles_filters_by_make_model_year(
    client: TestClient, params: dict[str, Any], expected: set[str]
) -> None:
    assert set(list_models(client, **params)) == expected


@pytest.mark.usefixtures("inventory")
@pytest.mark.parametrize(
    ("params", "expected"),
    [
        ({"min_price": 2_699_900}, {"Camry", "Accord", "Mustang"}),
        ({"max_price": 2_499_900}, {"Corolla", "Civic"}),
        ({"min_price": 2_400_000, "max_price": 2_900_000}, {"Camry", "Civic", "Accord"}),
        ({"in_stock": True}, {"Camry", "Civic", "Accord", "Mustang"}),
        ({"in_stock": False}, {"Corolla"}),
    ],
)
def test_list_vehicles_filters_by_price_and_stock(
    client: TestClient, params: dict[str, Any], expected: set[str]
) -> None:
    assert set(list_models(client, **params)) == expected


@pytest.mark.usefixtures("inventory")
@pytest.mark.parametrize(
    ("q", "expected"),
    [
        ("cor", {"Corolla", "Accord"}),
        ("HONDA", {"Civic", "Accord"}),
        ("red", {"Mustang"}),
        ("sport", {"Civic"}),
        ("  camry ", {"Camry"}),
        ("nothing-matches", set()),
    ],
)
def test_list_vehicles_free_text_search(client: TestClient, q: str, expected: set[str]) -> None:
    assert set(list_models(client, q=q)) == expected


@pytest.mark.usefixtures("inventory")
@pytest.mark.parametrize(
    ("params", "expected"),
    [
        ({"sort_by": "price", "order": "asc"}, ["Corolla", "Civic", "Accord", "Camry", "Mustang"]),
        ({"sort_by": "price", "order": "desc"}, ["Mustang", "Camry", "Accord", "Civic", "Corolla"]),
        ({"sort_by": "year", "order": "asc"}, ["Accord", "Corolla", "Camry", "Civic", "Mustang"]),
        ({"sort_by": "year", "order": "desc"}, ["Mustang", "Civic", "Camry", "Corolla", "Accord"]),
        ({"sort_by": "created_at", "order": "asc"}, [v["model"] for v in INVENTORY]),
        ({"sort_by": "created_at", "order": "desc"}, [v["model"] for v in reversed(INVENTORY)]),
    ],
)
def test_list_vehicles_sorting(
    client: TestClient, params: dict[str, str], expected: list[str]
) -> None:
    assert list_models(client, **params) == expected


@pytest.mark.parametrize("params", [{"sort_by": "color"}, {"order": "sideways"}])
def test_list_vehicles_rejects_unknown_sort(client: TestClient, params: dict[str, str]) -> None:
    response = client.get("/api/vehicles", params=params)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_patch_vehicle_updates_descriptive_fields_and_price(client: TestClient) -> None:
    created = client.post("/api/vehicles", json=vehicle_payload()).json()

    response = client.patch(
        f"/api/vehicles/{created['id']}",
        json={
            "trim": "XSE",
            "color": "Midnight Black",
            "price_cents": 3_099_900,
            "version": created["version"],
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert (body["trim"], body["color"], body["price_cents"]) == (
        "XSE",
        "Midnight Black",
        3_099_900,
    )
    assert (body["make"], body["model"], body["year"]) == ("Toyota", "Camry", 2024)
    assert body["quantity"] == created["quantity"]
    assert body["updated_at"] > created["updated_at"]
    assert client.get(f"/api/vehicles/{created['id']}").json() == body


@pytest.mark.parametrize(
    "body",
    [
        {"quantity": 10},
        {"status": "discontinued"},
        {"price_cents": 0},
        {"year": NEXT_YEAR + 1},
        {"make": ""},
        {"make": None},
        {"price_cents": None},
    ],
)
def test_patch_vehicle_rejects_stock_status_and_invalid_values(
    client: TestClient, body: dict[str, Any]
) -> None:
    created = client.post("/api/vehicles", json=vehicle_payload()).json()

    response = client.patch(f"/api/vehicles/{created['id']}", json=body)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert client.get(f"/api/vehicles/{created['id']}").json() == created


def test_patch_missing_vehicle_returns_404(client: TestClient) -> None:
    response = client.patch("/api/vehicles/9999", json={"price_cents": 100})

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"


def test_patch_into_duplicate_identity_returns_409(client: TestClient) -> None:
    client.post("/api/vehicles", json=vehicle_payload(color="Silver"))
    other = client.post("/api/vehicles", json=vehicle_payload(color="Blue")).json()

    response = client.patch(
        f"/api/vehicles/{other['id']}", json={"color": "Silver", "version": other["version"]}
    )

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "DUPLICATE_VEHICLE"
    assert client.get(f"/api/vehicles/{other['id']}").json()["color"] == "Blue"


def test_delete_vehicle_soft_deletes_as_discontinued(client: TestClient) -> None:
    created = client.post("/api/vehicles", json=vehicle_payload()).json()

    response = client.delete(f"/api/vehicles/{created['id']}")

    assert response.status_code == 204
    assert response.content == b""
    stored = client.get(f"/api/vehicles/{created['id']}").json()
    assert stored["status"] == "discontinued"
    assert stored["quantity"] == created["quantity"]


def test_delete_missing_vehicle_returns_404(client: TestClient) -> None:
    response = client.delete("/api/vehicles/9999")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"


def test_list_vehicles_filters_by_status(client: TestClient, inventory: dict[str, int]) -> None:
    client.delete(f"/api/vehicles/{inventory['Mustang']}")

    assert set(list_models(client, status="discontinued")) == {"Mustang"}
    assert "Mustang" not in list_models(client, status="active")
    assert len(list_models(client)) == len(INVENTORY)
    assert client.get("/api/vehicles", params={"status": "sold"}).status_code == 422
