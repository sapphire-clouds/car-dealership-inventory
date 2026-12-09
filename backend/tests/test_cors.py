"""NFR-4: strict CORS allow-list from config."""

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def _preflight(client: TestClient, origin: str) -> dict[str, str]:
    response = client.options(
        "/api/health",
        headers={"Origin": origin, "Access-Control-Request-Method": "GET"},
    )
    return dict(response.headers)


def test_cors_allows_only_configured_origins(settings: Settings) -> None:
    settings.cors_origins = ["http://allowed.example"]

    with TestClient(create_app(settings)) as client:
        allowed = _preflight(client, "http://allowed.example")
        denied = _preflight(client, "http://evil.example")

    assert allowed.get("access-control-allow-origin") == "http://allowed.example"
    assert "access-control-allow-origin" not in denied
