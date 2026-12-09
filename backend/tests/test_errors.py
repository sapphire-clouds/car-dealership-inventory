"""SRS section 6: every error uses the standard error format."""

from fastapi.testclient import TestClient


def test_unknown_route_returns_standard_not_found_error(client: TestClient) -> None:
    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
    body = response.json()
    assert body["error"]["code"] == "NOT_FOUND"
    assert isinstance(body["error"]["message"], str)
    assert body["error"]["details"] == {}
