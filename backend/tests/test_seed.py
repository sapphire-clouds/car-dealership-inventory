"""Sample data for demos and screenshots (FR-23, section 14.6)."""

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.database import make_engine, make_session_factory
from app.models import MovementReason, Purchase, Restock, StockMovement, Vehicle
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


def test_seed_records_150_purchases_and_60_restocks_over_six_months(db: Session) -> None:
    seed(db, now=NOW)

    purchases = db.scalars(select(Purchase)).all()
    restocks = db.scalars(select(Restock)).all()
    assert len(purchases) == 150
    assert len(restocks) == 60

    dates = [row.created_at for row in [*purchases, *restocks]]
    assert min(dates) >= NOW - timedelta(days=183)
    assert max(dates) <= NOW
    assert max(dates) - min(dates) >= timedelta(days=150)

    # The ledger is dated like the events it records and still matches stock (FR-24).
    movements = db.scalars(select(StockMovement)).all()
    purchase_dates = {p.id: p.created_at for p in purchases}
    for movement in movements:
        if movement.reason == MovementReason.PURCHASE:
            assert movement.created_at == purchase_dates[movement.reference_id]
    for vehicle in db.scalars(select(Vehicle)).all():
        deltas = [m.delta for m in movements if m.vehicle_id == vehicle.id]
        assert vehicle.quantity == sum(deltas) >= 0
        assert vehicle.created_at <= min(purchase_dates.values())
