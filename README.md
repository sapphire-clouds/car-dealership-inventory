# Car Dealership Inventory System

A FastAPI and React inventory system for a car dealership that keeps stock correct under concurrent sales, packaged as a Docker Compose stack.

[![CI](https://github.com/sapphire-clouds/car-dealership-inventory/actions/workflows/ci.yml/badge.svg)](https://github.com/sapphire-clouds/car-dealership-inventory/actions/workflows/ci.yml) ![Backend coverage](https://img.shields.io/badge/backend%20coverage-98.6%25-brightgreen) ![Frontend coverage](https://img.shields.io/badge/frontend%20coverage-96%25-brightgreen) ![Python 3.12](https://img.shields.io/badge/python-3.12-3776AB?logo=python&logoColor=white) ![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white) ![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black) ![Tailwind CSS 4](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white) [![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<!-- TODO(manual): screenshots of the dashboard, inventory and vehicle detail pages (docs/media/*.png) -->
<!-- TODO(manual): a ~20 second demo GIF: add a vehicle, restock it, sell one, watch the badge change -->
<!-- TODO(manual): live demo URL with sample data -->

## Features

- Add, edit and discontinue vehicles, with duplicate detection and optimistic locking.
- Sell and restock with atomic stock updates: the last unit can never be sold twice.
- Every stock change is written to an immutable movement ledger, shown as a timeline per vehicle.
- `Idempotency-Key` support, so a retried purchase or restock is never recorded twice.
- Search, filters, sorting and pagination kept in the URL, so every view is a shareable link.
- Dashboard with summary figures, low-stock alerts and sales and inventory charts.
- Accessible, responsive UI from 360 px wide, with loading, empty and error states.

## Tech stack

| Layer | Tools |
| --- | --- |
| API | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic 2, SQLite (WAL) |
| Frontend | React 19, React Router 7, Vite 8, Tailwind CSS 4, Recharts |
| Testing | pytest, Vitest, Testing Library, axe-core, Playwright |
| Delivery | Docker, Docker Compose, nginx, GitHub Actions, GHCR |

## Quick start

Requires Docker with Compose v2.

```powershell
git clone https://github.com/sapphire-clouds/car-dealership-inventory.git
cd car-dealership-inventory
copy .env.example .env    # Linux/macOS: cp .env.example .env
docker compose up --build -d --wait
docker compose exec api python -m app.seed    # optional sample data
```

| What | URL |
| --- | --- |
| App | http://localhost:8080 |
| API docs | http://localhost:8080/docs |
| Health check | http://localhost:8080/api/health |

Data is kept in the `cdis-data` volume across restarts. `docker compose down --volumes` deletes it.

## Architecture

- nginx serves the built frontend and proxies `/api` and `/docs`, so the browser talks to one origin and needs no CORS.
- Routers only handle HTTP. Business rules live in a services layer and run in one transaction each.
- Stock changes are a single guarded `UPDATE ... WHERE quantity >= :n`, so concurrent buyers of the last unit get one `201` and one `409`.
- Alembic migrations run when the API starts.

```mermaid
flowchart LR
    browser["Browser (React SPA)"] -->|port 8080| nginx["nginx: static files and proxy"]
    nginx -->|/api and /docs| routers["FastAPI routers"]
    routers --> services["Services layer"]
    services --> orm["SQLAlchemy"]
    orm --> db[("SQLite on the cdis-data volume")]
```

```mermaid
erDiagram
    VEHICLES ||--o{ PURCHASES : "sold in"
    VEHICLES ||--o{ RESTOCKS : "delivered in"
    VEHICLES ||--o{ STOCK_MOVEMENTS : "changed by"
    VEHICLES {
        int id PK
        string make_model_year
        int price_cents
        int quantity
        int version
    }
    PURCHASES {
        int vehicle_id FK
        int quantity
        int total_cents
    }
    RESTOCKS {
        int vehicle_id FK
        int quantity
        int unit_cost_cents
    }
    STOCK_MOVEMENTS {
        int vehicle_id FK
        int delta
        string reason
    }
```

## API overview

Full reference with examples at http://localhost:8080/docs (schema: [docs/openapi.json](docs/openapi.json)).

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/health` | Health check, including the database |
| GET, POST | `/api/vehicles` | List with filters, sorting and pages; create |
| GET, PATCH, DELETE | `/api/vehicles/{id}` | Read; edit (needs `If-Match`); discontinue |
| POST | `/api/vehicles/{id}/adjust` | Manual stock correction with a reason |
| GET | `/api/vehicles/{id}/movements` | Stock movement ledger |
| GET, POST | `/api/purchases` | Sales history filtered by vehicle and date; record a sale |
| GET, POST | `/api/restocks` | Delivery history; record a delivery |
| GET | `/api/reports/summary`, `/api/reports/low-stock` | Dashboard figures and low-stock list |
| GET | `/api/reports/sales`, `/api/reports/inventory-by-make` | Sales per day or make; stock value per make |

## Testing

| Suite | Command | Coverage |
| --- | --- | --- |
| Backend, 143 pytest tests | `cd backend; ..\.venv\Scripts\python.exe -m pytest --cov` | 98.6% |
| Frontend, 162 Vitest tests | `cd frontend; npm run coverage` | 96% |
| End to end, Playwright | `cd frontend; npm run e2e` (stack running) | desktop and mobile |

Tests worth reading:

- [test_concurrency.py](backend/tests/test_concurrency.py): two threads buy the last unit at once; exactly one succeeds.
- [test_acceptance.py](backend/tests/test_acceptance.py): create, restock 5, sell 2, then overselling is refused and stock stays 3.
- [test_stock_movements.py](backend/tests/test_stock_movements.py): stock equals the sum of the ledger for every vehicle.

Each feature started as a failing `test:` commit followed by the `feat:` or `fix:` commit that made it pass. Three examples:

1. Insufficient stock: [test](https://github.com/sapphire-clouds/car-dealership-inventory/commit/fcf1661de2ff7bcf7de5fde92e033d70d6dd2e76), then [feat](https://github.com/sapphire-clouds/car-dealership-inventory/commit/441cc5157e936c1a13a72cebcd7564afbd04e2a5)
2. Idempotency keys: [test](https://github.com/sapphire-clouds/car-dealership-inventory/commit/24c248588337caca3ef864e762066126d801ae3c), then [feat](https://github.com/sapphire-clouds/car-dealership-inventory/commit/82792d4650905916a60ad0ad0f218d3980e0f155)
3. A race between two filter changes in the UI: [test](https://github.com/sapphire-clouds/car-dealership-inventory/commit/807b3f58874fbc06242d679ed960bcf2d7da0351), then [fix](https://github.com/sapphire-clouds/car-dealership-inventory/commit/3270f57227128bd804f46b2f269fef713dae3a06)

## Development

| Task | Windows (PowerShell) | Linux / macOS |
| --- | --- | --- |
| Install | `.\scripts\dev.ps1 -Install` | `make install` |
| Run API and frontend with reload | `.\scripts\dev.ps1` | `make dev` |
| Test | `.\scripts\test.ps1` | `make test` |
| Lint and type-check | `.\scripts\lint.ps1` | `make lint` |
| Load sample data | `.\scripts\seed.ps1 -Reset` | `make seed RESET=1` |

The dev servers run on http://localhost:8000 (API) and http://localhost:5173 (frontend). If PowerShell blocks the scripts, run them with `powershell -ExecutionPolicy Bypass -File`.

## CI

[ci.yml](.github/workflows/ci.yml) runs on every push, every pull request and weekly. `backend` runs Ruff, Black, mypy, the migrations, pytest and an OpenAPI freshness check. `frontend` runs ESLint, Prettier, Vitest and the build. `security` runs pip-audit, npm audit and a Trivy image scan. `e2e` starts the Compose stack and runs Playwright. A version tag publishes both images to GHCR and creates a GitHub Release.

## Known limitations

- There is no authentication, so anyone who can reach the app can change stock.
- SQLite and a single API worker suit one site, not several API instances.
- Stock is counted per model; individual vehicles (VINs) are not tracked.
- One currency (USD), and times are shown in UTC.
- Idempotency keys are never expired.
- The dashboard scores below 90 for Lighthouse mobile performance because of the chart rendering.

## Roadmap

- Login with staff and manager roles.
- Expire idempotency keys after 24 hours.
- Lighter charts to speed up the dashboard on phones.
- Optimistic UI updates and dark mode.
- A load test with recorded results.
- Optional PostgreSQL for multi-instance deployments.

## License

MIT, see [LICENSE](LICENSE).

Built with the help of an AI coding assistant; I designed the requirements and reviewed and tested the code.
