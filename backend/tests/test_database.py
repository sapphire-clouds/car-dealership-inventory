"""SQLite runs in WAL mode with a busy timeout, so concurrent writers wait instead of failing."""

from pathlib import Path

from sqlalchemy import text

from app.database import make_engine


def test_sqlite_connections_use_wal_and_busy_timeout(tmp_path: Path) -> None:
    engine = make_engine(f"sqlite:///{(tmp_path / 'wal.db').as_posix()}")
    try:
        with engine.connect() as conn:
            journal_mode = conn.execute(text("PRAGMA journal_mode")).scalar_one()
            busy_timeout = conn.execute(text("PRAGMA busy_timeout")).scalar_one()
            foreign_keys = conn.execute(text("PRAGMA foreign_keys")).scalar_one()
    finally:
        engine.dispose()

    assert journal_mode == "wal"
    assert busy_timeout >= 5000
    assert foreign_keys == 1
