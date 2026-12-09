"""NFR-13: request IDs and structured request logging."""

from fastapi.testclient import TestClient


def test_response_carries_generated_request_id(client: TestClient) -> None:
    first = client.get("/api/health")
    second = client.get("/api/health")

    assert len(first.headers["X-Request-ID"]) >= 16
    assert first.headers["X-Request-ID"] != second.headers["X-Request-ID"]
