"""Sample data for demos and screenshots (FR-23, section 14.6)."""

import shutil
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.database import make_engine, make_session_factory
from app.models import (
    MovementReason,
    Purchase,
    Restock,
    StockMovement,
    Vehicle,
    VehicleStatus,
)
from app.seed import main, seed
from tests.conftest import sqlite_url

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


def test_seed_shows_every_stock_state_and_is_repeatable(
    db: Session, tmp_path: Path, migrated_template: Path
) -> None:
    seed(db, now=NOW)

    vehicles = db.scalars(select(Vehicle).order_by(Vehicle.id)).all()
    active = [v for v in vehicles if v.status == VehicleStatus.ACTIVE]
    assert sum(v.status == VehicleStatus.DISCONTINUED for v in vehicles) >= 2
    assert sum(v.quantity == 0 for v in active) >= 1
    assert sum(1 <= v.quantity <= 2 for v in active) >= 3
    adjustments = db.scalars(
        select(StockMovement).where(StockMovement.reason == MovementReason.ADJUSTMENT)
    ).all()
    assert len(adjustments) >= 3
    assert all(m.note for m in adjustments)

    # A fixed random seed: a second database gets the same data.
    other_path = tmp_path / "other.db"
    shutil.copyfile(migrated_template, other_path)
    engine = make_engine(sqlite_url(other_path))
    with make_session_factory(engine)() as other:
        seed(other, now=NOW)
        snapshot = [(v.make, v.model, v.color, v.quantity, v.status) for v in vehicles]
        other_vehicles = other.scalars(select(Vehicle).order_by(Vehicle.id)).all()
        assert [
            (v.make, v.model, v.color, v.quantity, v.status) for v in other_vehicles
        ] == snapshot
    engine.dispose()


def test_seed_command_refuses_existing_data_unless_reset(
    settings: Settings, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("CDIS_DATABASE_URL", settings.database_url)

    assert main([]) == 0
    assert "40 vehicles, 150 purchases, 60 restocks" in capsys.readouterr().out

    assert main([]) == 1
    assert "--reset" in capsys.readouterr().err

    assert main(["--reset"]) == 0
    engine = make_engine(settings.database_url)
    with make_session_factory(engine)() as db:
        assert len(db.scalars(select(Vehicle)).all()) == 40
        assert len(db.scalars(select(Purchase)).all()) == 150
    engine.dispose()
