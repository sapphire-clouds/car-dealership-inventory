"""NFR-2 / acceptance criterion 3: concurrent purchases of the last unit."""

import threading
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from fastapi.testclient import TestClient

MakeVehicle = Callable[..., dict[str, Any]]
ROUNDS = 10


def test_two_simultaneous_purchases_of_last_unit_one_wins(
    client: TestClient, make_vehicle: MakeVehicle
) -> None:
    for _ in range(ROUNDS):
        vehicle = make_vehicle(quantity=1)
        barrier = threading.Barrier(2)

        def buy(vehicle_id: int = vehicle["id"], gate: threading.Barrier = barrier) -> int:
            gate.wait()
            response = client.post(
                "/api/purchases",
                json={
                    "vehicle_id": vehicle_id,
                    "customer_name": "Racer",
                    "customer_email": "racer@example.com",
                    "quantity": 1,
                },
            )
            return response.status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = sorted(pool.map(lambda _: buy(), range(2)))

        assert statuses == [201, 409]
        assert client.get(f"/api/vehicles/{vehicle['id']}").json()["quantity"] == 0
        purchases = client.get("/api/purchases", params={"vehicle_id": vehicle["id"]}).json()
        assert purchases["total"] == 1
