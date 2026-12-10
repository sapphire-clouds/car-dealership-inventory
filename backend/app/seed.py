"""Sample data for demos and screenshots (FR-23).

Usage: ``python -m app.seed [--reset]`` (uses ``CDIS_DATABASE_URL`` like the API).

Everything goes through the services, so validation, the guarded stock updates and the
ledger behave exactly as they do for API calls. A fixed random seed makes the data
repeatable.
"""

import argparse
import random
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.config import Settings
from app.database import make_engine, make_session_factory
from app.migrations import upgrade_database
from app.models import Base, MovementReason, Purchase, Restock, StockMovement, Vehicle, utcnow
from app.schemas import PurchaseCreate, RestockCreate, StockAdjustment, VehicleCreate
from app.services import purchases as purchase_service
from app.services import restocks as restock_service
from app.services import stock as stock_service
from app.services import vehicles as vehicle_service

RANDOM_SEED = 2026

# make -> (model, trim, list price in dollars)
CATALOG: dict[str, list[tuple[str, str, int]]] = {
    "Toyota": [
        ("Camry", "LE", 28_400),
        ("Camry", "XSE", 34_600),
        ("RAV4", "XLE", 32_800),
        ("Corolla", "SE", 24_200),
        ("Tacoma", "TRD Sport", 41_500),
    ],
    "Honda": [
        ("Civic", "Sport", 26_500),
        ("Accord", "EX", 31_200),
        ("CR-V", "EX-L", 36_900),
        ("Pilot", "Touring", 48_700),
        ("HR-V", "LX", 25_600),
    ],
    "Ford": [
        ("F-150", "XLT", 52_300),
        ("Escape", "SE", 30_900),
        ("Explorer", "Limited", 49_800),
        ("Mustang", "GT", 44_100),
        ("Bronco", "Big Bend", 43_900),
    ],
    "Chevrolet": [
        ("Silverado 1500", "LT", 50_400),
        ("Equinox", "RS", 33_200),
        ("Malibu", "LT", 27_900),
        ("Tahoe", "Z71", 68_900),
        ("Trax", "2RS", 24_800),
    ],
    "Nissan": [
        ("Altima", "SV", 28_900),
        ("Rogue", "SL", 37_400),
        ("Sentra", "SR", 24_300),
        ("Frontier", "PRO-4X", 41_700),
        ("Pathfinder", "Platinum", 50_200),
    ],
    "Hyundai": [
        ("Elantra", "SEL", 23_900),
        ("Tucson", "Limited", 38_400),
        ("Santa Fe", "Calligraphy", 46_200),
        ("Sonata", "N Line", 35_600),
        ("Kona", "SEL", 26_700),
    ],
    "BMW": [
        ("330i", "xDrive", 48_900),
        ("X3", "xDrive30", 51_500),
        ("X5", "xDrive40i", 69_800),
        ("M340i", "xDrive", 59_200),
        ("i4", "eDrive40", 57_900),
    ],
    "Tesla": [
        ("Model 3", "Long Range", 47_900),
        ("Model 3", "Rear-Wheel Drive", 38_900),
        ("Model Y", "Long Range", 49_900),
        ("Model S", "Plaid", 89_900),
        ("Model X", "Long Range", 79_900),
    ],
}

COLORS = ["Black", "White", "Silver", "Gray", "Blue", "Red", "Green", "Pearl White"]

SUPPLIERS = {
    "Toyota": "Toyota Motor North America",
    "Honda": "American Honda Motor Co.",
    "Ford": "Ford Motor Company",
    "Chevrolet": "General Motors",
    "Nissan": "Nissan North America",
    "Hyundai": "Hyundai Motor America",
    "BMW": "BMW of North America",
    "Tesla": "Tesla, Inc.",
}
AUCTION_SUPPLIER = "Manheim Auctions"
ADJUSTMENT_REASONS = [
    "Damaged in transit, returned to supplier",
    "Year-end stock count correction",
    "Hail damage, written off",
]

# fmt: off
FIRST_NAMES = [
    "Asha", "Ben", "Carmen", "Dev", "Elena", "Farah", "Gabriel", "Hana", "Isaac", "Jun",
    "Kofi", "Lena", "Mateo", "Nadia", "Omar", "Priya", "Quinn", "Rosa", "Sam", "Tara",
]
LAST_NAMES = [
    "Rao", "Okafor", "Silva", "Nguyen", "Kowalski", "Haddad", "Park", "Moreno", "Ito", "Brennan",
    "Mensah", "Fischer", "Costa", "Ahmed", "Larsen", "Shah", "Dubois", "Reyes", "Chen", "Walsh",
]
# fmt: on

HISTORY_DAYS = 180
PURCHASE_COUNT = 150
RESTOCK_COUNT = 60
DISCONTINUED_COUNT = 2


@dataclass
class _Stock:
    vehicle_id: int
    make: str
    price_cents: int
    quantity: int
    popularity: float
    active: bool = True


def _random_time(rng: random.Random, start: datetime, end: datetime) -> datetime:
    seconds = rng.uniform(0, (end - start).total_seconds())
    return (start + timedelta(seconds=seconds)).replace(microsecond=0)


def _create_catalog(db: Session, rng: random.Random, start: datetime) -> list[_Stock]:
    stock = []
    for make, models in CATALOG.items():
        for model, trim, dollars in models:
            vehicle = vehicle_service.create_vehicle(
                db,
                VehicleCreate(
                    make=make,
                    model=model,
                    year=rng.choice([start.year - 1, start.year, start.year + 1]),
                    trim=trim,
                    color=rng.choice(COLORS),
                    price_cents=dollars * 100,
                    quantity=rng.randint(1, 5),
                ),
            )
            when = _random_time(rng, start, start + timedelta(days=10))
            db.execute(
                update(Vehicle)
                .where(Vehicle.id == vehicle.id)
                .values(created_at=when, updated_at=when)
            )
            _backdate_movement(db, vehicle.id, MovementReason.INITIAL, None, when)
            stock.append(
                _Stock(vehicle.id, make, vehicle.price_cents, vehicle.quantity, rng.uniform(0.5, 2))
            )
    db.commit()
    return stock


def _backdate_movement(
    db: Session,
    vehicle_id: int,
    reason: MovementReason,
    reference_id: int | None,
    when: datetime,
) -> None:
    db.execute(
        update(StockMovement)
        .where(
            StockMovement.vehicle_id == vehicle_id,
            StockMovement.reason == reason.value,
            (
                StockMovement.reference_id.is_(None)
                if reference_id is None
                else StockMovement.reference_id == reference_id
            ),
        )
        .values(created_at=when)
    )
    db.execute(update(Vehicle).where(Vehicle.id == vehicle_id).values(updated_at=when))


def _purchase(db: Session, rng: random.Random, stock: list[_Stock], when: datetime) -> None:
    available = [item for item in stock if item.active and item.quantity > 0]
    item = rng.choices(available, weights=[i.popularity for i in available])[0]
    quantity = 2 if item.quantity >= 2 and rng.random() < 0.08 else 1
    first, last = rng.choice(FIRST_NAMES), rng.choice(LAST_NAMES)
    purchase = purchase_service.create_purchase(
        db,
        PurchaseCreate(
            vehicle_id=item.vehicle_id,
            customer_name=f"{first} {last}",
            customer_email=f"{first}.{last}@example.com".lower(),
            quantity=quantity,
        ),
    )
    item.quantity -= quantity
    db.execute(update(Purchase).where(Purchase.id == purchase.id).values(created_at=when))
    _backdate_movement(db, item.vehicle_id, MovementReason.PURCHASE, purchase.id, when)
    db.commit()


def _restock(db: Session, rng: random.Random, stock: list[_Stock], when: datetime) -> None:
    # Restock what is nearly sold out, as a dealer would.
    active = [item for item in stock if item.active]
    item = rng.choice(sorted(active, key=lambda i: (i.quantity, i.vehicle_id))[:5])
    quantity = rng.randint(1, 4)
    supplier = AUCTION_SUPPLIER if rng.random() < 0.15 else SUPPLIERS[item.make]
    restock = restock_service.create_restock(
        db,
        RestockCreate(
            vehicle_id=item.vehicle_id,
            quantity=quantity,
            unit_cost_cents=round(item.price_cents * rng.uniform(0.84, 0.92)),
            supplier=supplier,
        ),
    )
    item.quantity += quantity
    db.execute(update(Restock).where(Restock.id == restock.id).values(created_at=when))
    _backdate_movement(db, item.vehicle_id, MovementReason.RESTOCK, restock.id, when)
    db.commit()


def _adjust(db: Session, rng: random.Random, stock: list[_Stock], when: datetime) -> None:
    item = rng.choice([item for item in stock if item.active and item.quantity > 0])
    reason = ADJUSTMENT_REASONS[rng.randrange(len(ADJUSTMENT_REASONS))]
    movement = stock_service.adjust_stock(
        db, item.vehicle_id, StockAdjustment(delta=-1, reason=reason)
    )
    item.quantity -= 1
    db.execute(update(StockMovement).where(StockMovement.id == movement.id).values(created_at=when))
    db.execute(update(Vehicle).where(Vehicle.id == item.vehicle_id).values(updated_at=when))
    db.commit()


def _discontinue(db: Session, rng: random.Random, stock: list[_Stock], when: datetime) -> None:
    # The model the lot sells least of is dropped.
    item = min((item for item in stock if item.active), key=lambda i: (i.popularity, i.vehicle_id))
    vehicle_service.discontinue_vehicle(db, item.vehicle_id)
    item.active = False
    db.execute(update(Vehicle).where(Vehicle.id == item.vehicle_id).values(updated_at=when))
    db.commit()


EVENTS = {
    "purchase": _purchase,
    "restock": _restock,
    "adjust": _adjust,
    "discontinue": _discontinue,
}


def seed(db: Session, *, now: datetime | None = None, random_seed: int = RANDOM_SEED) -> None:
    """Load the sample catalog and six months of sales and deliveries into an empty database."""
    now = (now or utcnow()).replace(microsecond=0)
    rng = random.Random(random_seed)
    start = now - timedelta(days=HISTORY_DAYS)
    stock = _create_catalog(db, rng, start)

    history_start = start + timedelta(days=12)
    counts = {
        "purchase": PURCHASE_COUNT,
        "restock": RESTOCK_COUNT,
        "adjust": len(ADJUSTMENT_REASONS),
        "discontinue": DISCONTINUED_COUNT,
    }
    # The last delivery arrives two weeks ago, so recent sales leave some models sold out.
    last_delivery = now - timedelta(days=14)
    events = [
        (_random_time(rng, history_start, last_delivery if kind == "restock" else now), kind)
        for kind, count in counts.items()
        for _ in range(count)
    ]
    for when, kind in sorted(events):
        EVENTS[kind](db, rng, stock, when)


def _clear(db: Session) -> None:
    for table in reversed(Base.metadata.sorted_tables):
        db.execute(delete(table))
    db.commit()


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m app.seed", description="Load sample data into the database."
    )
    parser.add_argument(
        "--reset", action="store_true", help="delete all existing data before seeding"
    )
    args = parser.parse_args(argv)

    settings = Settings()
    upgrade_database(settings.database_url)
    engine = make_engine(settings.database_url)
    try:
        with make_session_factory(engine)() as db:
            if db.scalar(select(func.count()).select_from(Vehicle)):
                if not args.reset:
                    print(
                        "The database already has data; run with --reset to replace it.",
                        file=sys.stderr,
                    )
                    return 1
                _clear(db)
            seed(db)
            counts = [
                db.scalar(select(func.count()).select_from(m)) for m in (Vehicle, Purchase, Restock)
            ]
    finally:
        engine.dispose()
    print("Seeded {} vehicles, {} purchases, {} restocks.".format(*counts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
