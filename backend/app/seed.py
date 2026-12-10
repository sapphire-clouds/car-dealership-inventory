"""Sample data for demos and screenshots (FR-23).

Everything goes through the services, so validation, the guarded stock updates and the
ledger behave exactly as they do for API calls. A fixed random seed makes the data
repeatable.
"""

import random
from datetime import datetime

from sqlalchemy.orm import Session

from app.models import utcnow
from app.schemas import VehicleCreate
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


def seed(db: Session, *, now: datetime | None = None, random_seed: int = RANDOM_SEED) -> None:
    """Load the sample catalog into an empty database."""
    now = now or utcnow()
    rng = random.Random(random_seed)
    for make, models in CATALOG.items():
        for model, trim, dollars in models:
            vehicle_service.create_vehicle(
                db,
                VehicleCreate(
                    make=make,
                    model=model,
                    year=rng.choice([now.year - 1, now.year, now.year + 1]),
                    trim=trim,
                    color=rng.choice(COLORS),
                    price_cents=dollars * 100,
                    quantity=rng.randint(2, 8),
                ),
            )
