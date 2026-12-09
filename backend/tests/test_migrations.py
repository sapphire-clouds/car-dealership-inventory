"""NFR-10 / FR-23: Alembic manages the schema."""

from pathlib import Path

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import inspect

from app.config import Settings
from app.database import make_engine
from app.main import create_app
from app.migrations import head_revision, upgrade_database
from app.models import Base


def test_upgrade_head_on_empty_database(tmp_path: Path) -> None:
    url = f"sqlite:///{(tmp_path / 'migrate.db').as_posix()}"

    upgrade_database(url)

    engine = make_engine(url)
    try:
        with engine.connect() as conn:
            current = MigrationContext.configure(conn).get_current_revision()
            tables = set(inspect(conn).get_table_names())
    finally:
        engine.dispose()
    assert current == head_revision()
    assert "alembic_version" in tables


def test_migrations_match_models(tmp_path: Path) -> None:
    url = f"sqlite:///{(tmp_path / 'diff.db').as_posix()}"
    upgrade_database(url)

    engine = make_engine(url)
    try:
        with engine.connect() as conn:
            diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)
    finally:
        engine.dispose()
    assert diff == []


def test_app_migrates_database_on_startup(tmp_path: Path) -> None:
    url = f"sqlite:///{(tmp_path / 'startup.db').as_posix()}"
    app = create_app(Settings(database_url=url, run_migrations_on_startup=True))

    with TestClient(app):
        pass

    engine = make_engine(url)
    try:
        with engine.connect() as conn:
            current = MigrationContext.configure(conn).get_current_revision()
    finally:
        engine.dispose()
    assert current == head_revision()


def test_vehicles_table_has_indexes_for_filter_columns(tmp_path: Path) -> None:
    url = f"sqlite:///{(tmp_path / 'indexes.db').as_posix()}"
    upgrade_database(url)

    engine = make_engine(url)
    try:
        with engine.connect() as conn:
            indexes = inspect(conn).get_indexes("vehicles")
    finally:
        engine.dispose()
    indexed_columns = {column for index in indexes for column in index["column_names"]}
    assert {"make", "model", "year", "status"} <= indexed_columns
