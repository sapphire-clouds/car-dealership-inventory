"""Sample data for demos and screenshots (FR-23, section 14.6)."""

from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.database import make_engine, make_session_factory
from app.models import Vehicle
from app.seed import seed

NOW = datetime(2026, 6, 30, 12, 0, tzinfo=UTC)


@pytest.fixture
def db(settings: Settings) -> Iterator[Session]:
    engine = make_engine(settings.database_url)
    with make_session_factory(engine)() as session:
        yield session
    engine.dispose()


def test_seed_creates_40_vehicles_across_8_makes(db: Session) -> None:
    seed(db, now=NOW)

    vehicles = db.scalars(select(Vehicle)).all()
    assert len(vehicles) == 40
    assert len({vehicle.make for vehicle in vehicles}) == 8
