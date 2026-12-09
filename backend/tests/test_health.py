"""FR-21: health endpoint."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_health_returns_ok(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_returns_503_when_database_unreachable(tmp_path: Path) -> None:
    missing_dir = tmp_path / "does-not-exist" / "cdis.db"
    settings = Settings(
        database_url=f"sqlite:///{missing_dir.as_posix()}", run_migrations_on_startup=False
    )

    with TestClient(create_app(settings)) as client:
        response = client.get("/api/health")

    assert response.status_code == 503
