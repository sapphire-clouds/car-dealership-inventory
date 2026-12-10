"""End-to-end stock flow: create, restock, purchase, then an oversell is refused."""

from fastapi.testclient import TestClient


def test_create_restock_purchase_flow(client: TestClient) -> None:
    vehicle = client.post(
        "/api/vehicles",
        json={"make": "Honda", "model": "Civic", "year": 2025, "price_cents": 2_500_000},
    ).json()
    assert vehicle["quantity"] == 0

    restock = client.post(
        "/api/restocks",
        json={
            "vehicle_id": vehicle["id"],
            "quantity": 5,
            "unit_cost_cents": 2_000_000,
            "supplier": "Honda Logistics",
        },
    )
    assert restock.status_code == 201

    def buy(quantity: int) -> int:
        response = client.post(
            "/api/purchases",
            json={
                "vehicle_id": vehicle["id"],
                "customer_name": "Asha Rao",
                "customer_email": "asha@example.com",
                "quantity": quantity,
            },
        )
        return response.status_code

    assert buy(2) == 201
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 3

    assert buy(4) == 409
    assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 3

    moves = client.get(f"/api/vehicles/{vehicle['id']}/movements").json()["items"]
    assert [(m["delta"], m["reason"]) for m in moves] == [(5, "restock"), (-2, "purchase")]
