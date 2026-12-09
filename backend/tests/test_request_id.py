"""NFR-13: request IDs and structured request logging."""

from fastapi.testclient import TestClient


def test_response_carries_generated_request_id(client: TestClient) -> None:
    first = client.get("/api/health")
    second = client.get("/api/health")

    assert len(first.headers["X-Request-ID"]) >= 16
    assert first.headers["X-Request-ID"] != second.headers["X-Request-ID"]


def test_incoming_request_id_is_echoed(client: TestClient) -> None:
    response = client.get("/api/health", headers={"X-Request-ID": "abc-123"})

    assert response.headers["X-Request-ID"] == "abc-123"


def test_unsafe_incoming_request_id_is_replaced(client: TestClient) -> None:
    response = client.get("/api/health", headers={"X-Request-ID": "bad id\twith junk" + "x" * 200})

    assert response.headers["X-Request-ID"].isalnum()
    assert len(response.headers["X-Request-ID"]) <= 128
