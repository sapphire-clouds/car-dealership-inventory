"""Export the OpenAPI schema (NFR-14).

Usage (from backend/): python -m scripts.export_openapi ../docs/openapi.json
"""

import json
import sys
from pathlib import Path

from app.config import Settings
from app.main import create_app


def export(destination: Path) -> None:
    app = create_app(Settings(run_migrations_on_startup=False))
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(app.openapi(), indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    export(Path(sys.argv[1] if len(sys.argv) > 1 else "../docs/openapi.json"))
