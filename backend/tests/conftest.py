import shutil
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.migrations import upgrade_database


def sqlite_url(path: Path) -> str:
    return f"sqlite:///{path.as_posix()}"


@pytest.fixture(scope="session")
def migrated_template(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Run Alembic once per session; each test gets a copy of the migrated file."""
    template = tmp_path_factory.mktemp("template") / "template.db"
    upgrade_database(sqlite_url(template))
    return template


@pytest.fixture
def settings(tmp_path: Path, migrated_template: Path) -> Settings:
    database = tmp_path / "test.db"
    shutil.copyfile(migrated_template, database)
    return Settings(database_url=sqlite_url(database), run_migrations_on_startup=False)


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    app = create_app(settings)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def make_vehicle(client: TestClient) -> Callable[..., dict[str, Any]]:
    """Create a vehicle through the API; each call gets a unique model name."""
    counter = iter(range(1, 10_000))

    def factory(**overrides: Any) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "make": "Toyota",
            "model": f"Model {next(counter)}",
            "year": 2024,
            "price_cents": 2_500_000,
            "quantity": 5,
        }
        payload.update(overrides)
        response = client.post("/api/vehicles", json=payload)
        assert response.status_code == 201, response.text
        return response.json()  # type: ignore[no-any-return]

    return factory
