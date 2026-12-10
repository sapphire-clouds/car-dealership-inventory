# Car Dealership Inventory System

A full-stack inventory system for a car dealership: a FastAPI + SQLite REST API that keeps stock correct under concurrent sales, a React + Tailwind UI, and the whole stack in Docker Compose, built test-first with CI on every push.

[![CI](https://github.com/sapphire-clouds/car-dealership-inventory/actions/workflows/ci.yml/badge.svg)](https://github.com/sapphire-clouds/car-dealership-inventory/actions/workflows/ci.yml)
![Backend coverage](https://img.shields.io/badge/backend%20coverage-98.6%25-brightgreen)
![Frontend coverage](https://img.shields.io/badge/frontend%20coverage-96%25-brightgreen)
![Python 3.12](https://img.shields.io/badge/python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker%20Compose-2496ED?logo=docker&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<!-- TODO(manual): record a ~20 second demo GIF (add vehicle, restock, purchase, badge changes, dashboard) and save it as docs/media/demo.gif -->
![Demo: adding a vehicle, restocking it and selling it](docs/media/demo.gif)

| Dashboard | Inventory | Vehicle detail |
| --- | --- | --- |
| ![Dashboard with summary cards and charts](docs/media/dashboard.png) | ![Inventory table with filters and stock badges](docs/media/inventory.png) | ![Vehicle detail with the stock movement timeline](docs/media/vehicle-detail.png) |

<!-- TODO(manual): take the three screenshots above from a seeded stack (make up && make seed-docker, or .\scripts\seed.ps1 -Docker) and save them in docs/media/ -->

**Live demo:** <!-- TODO(manual): deploy a seeded instance (for example Render or Fly.io) and replace this line with its URL --> not deployed yet. It will be a demo with sample data, reset regularly.

## Quick start

Requires Docker Desktop (or Docker Engine with Compose v2).

```powershell
git clone https://github.com/sapphire-clouds/car-dealership-inventory.git
cd car-dealership-inventory
copy .env.example .env          # Linux/macOS: cp .env.example .env (optional: ports and settings)
docker compose up --build -d --wait
docker compose exec api python -m app.seed   # optional: 40 vehicles and six months of sales
```

| What | URL |
| --- | --- |
| App | http://localhost:8080 |
| Interactive API docs (Swagger UI) | http://localhost:8080/docs |
| Health check | http://localhost:8080/api/health |
| API directly (bypassing nginx) | http://localhost:8000 |

Data lives in the `cdis-data` volume and survives `docker compose down` / `up`; `docker compose down --volumes` wipes it. Prebuilt images for each release are on GHCR (`ghcr.io/sapphire-clouds/car-dealership-inventory/api` and `/web`).

## Architecture

```mermaid
flowchart LR
    browser["Browser<br/>React 19 + Tailwind SPA"]
    subgraph compose["Docker Compose"]
        subgraph web["web container"]
            nginx["nginx (unprivileged)<br/>static files + /api proxy"]
        end
        subgraph api["api container"]
            routers["FastAPI routers<br/>validation, HTTP errors"]
            services["Services<br/>business rules, transactions"]
            orm["SQLAlchemy 2 + Alembic"]
            routers --> services --> orm
        end
        volume[("cdis-data volume<br/>SQLite (WAL)")]
    end
    browser -- "HTTP :8080" --> nginx
    nginx -- "/api, /docs" --> routers
    orm --> volume
```

- The browser only ever talks to nginx, so the UI and API share an origin and need no CORS.
- Routers stay thin; every rule (stock checks, price snapshots, the ledger, idempotency) lives in `backend/app/services/` and runs inside one database transaction.
- Stock changes are single guarded `UPDATE ... WHERE quantity >= :n` statements, so two buyers of the last unit get one `201` and one `409`, never negative stock.
- Migrations run on startup; the API runs as an unprivileged user with one uvicorn worker (SQLite has one writer at a time).

### Data model

```mermaid
erDiagram
    VEHICLES ||--o{ PURCHASES : "sold in"
    VEHICLES ||--o{ RESTOCKS : "delivered in"
    VEHICLES ||--o{ STOCK_MOVEMENTS : "ledger of"
    VEHICLES {
        int id PK
        string make
        string model
        int year
        string trim
        string color
        int price_cents
        int quantity
        string status "active | discontinued"
        int version "optimistic lock"
        datetime created_at
        datetime updated_at
    }
    PURCHASES {
        int id PK
        int vehicle_id FK
        string customer_name
        string customer_email
        int quantity
        int unit_price_cents "price snapshot"
        int total_cents
        datetime created_at
    }
    RESTOCKS {
        int id PK
        int vehicle_id FK
        int quantity
        int unit_cost_cents
        string supplier
        datetime created_at
    }
    STOCK_MOVEMENTS {
        int id PK
        int vehicle_id FK
        int delta "+restock, -purchase"
        string reason "initial | purchase | restock | adjustment"
        int reference_id "purchase or restock id"
        string note
        datetime created_at
    }
    IDEMPOTENCY_KEYS {
        string scope PK
        string key PK
        string fingerprint
        int status_code
        text response_body
        datetime created_at
    }
```

`make + model + year + trim + color` is unique. For every vehicle, `quantity` equals the sum of its `stock_movements.delta`, and a test checks this. Money is always integer cents.

## Features

Every endpoint is documented with request and response examples at **[/docs](http://localhost:8080/docs)** (schema: [docs/openapi.json](docs/openapi.json)). Errors share one format: `{"error": {"code", "message", "details"}}`.

| Feature | API | UI |
| --- | --- | --- |
| Add, edit and discontinue vehicles, with duplicate detection and optimistic locking (`If-Match` / `409 STALE_VERSION`) | `POST /api/vehicles`, `PATCH` / `DELETE /api/vehicles/{id}` | Inventory: add/edit dialog, discontinue |
| Browse with search, filters, sorting and pagination; shareable URLs | `GET /api/vehicles?q=&make=&model=&year=&min_price=&max_price=&status=&in_stock=&sort_by=&order=&page=` | Inventory page |
| Vehicle detail and stock movement timeline | `GET /api/vehicles/{id}`, `GET /api/vehicles/{id}/movements` | Vehicle detail page |
| Sell vehicles atomically, with a price snapshot and `409 INSUFFICIENT_STOCK` | `POST /api/purchases` (optional `Idempotency-Key`) | Purchase dialog with live total |
| Receive deliveries; reactivates discontinued vehicles | `POST /api/restocks` (optional `Idempotency-Key`) | Restock dialog |
| Manual stock corrections with a mandatory reason | `POST /api/vehicles/{id}/adjust` | Adjust stock dialog |
| Sales and delivery history | `GET /api/purchases`, `GET /api/purchases/{id}`, `GET /api/restocks` | Purchases and Restocks pages |
| Dashboard: summary, low stock, sales and inventory value | `GET /api/reports/summary`, `/low-stock`, `/sales?group_by=day\|make`, `/inventory-by-make` | Dashboard with charts and table views |
| Health and readiness | `GET /api/health` (checks the database, `503` if down) | |

Every response carries an `X-Request-ID`, and the JSON logs include it. The UI shows loading, empty and error-with-retry states, is keyboard accessible (axe-core checks in tests), and works from 360 px wide up.

## Testing

| Suite | Command | Result |
| --- | --- | --- |
| Backend (pytest) | `.\scripts\test.ps1 -Backend` or `make test-backend` | 143 tests, 98.6% coverage (CI gate: 90%) |
| Frontend (Vitest + Testing Library) | `.\scripts\test.ps1 -Frontend` or `make test-frontend` | 162 tests, 96% line coverage (CI gate: 80%) |
| End to end (Playwright, desktop and mobile) | `cd frontend; npx playwright install chromium; npm run e2e` against the running stack | add vehicle, restock, purchase; badges and timeline update |
| Static checks | `.\scripts\lint.ps1` or `make lint` | Ruff, Black, `mypy --strict`, ESLint, Prettier |

Some tests worth reading:

- `backend/tests/test_concurrency.py`: two threads buy the last unit at the same time; exactly one gets `201`.
- `backend/tests/test_acceptance.py`: create, restock 5, buy 2, leaving 3; buying 4 more gets `409` and stock stays 3.
- `backend/tests/test_stock_movements.py`: `quantity == sum(delta)` for every vehicle.

**Red-green history.** Every feature started as a failing `test:` commit, followed by the `feat:` or `fix:` commit that made it pass. Some examples:

1. Insufficient stock: [test](https://github.com/sapphire-clouds/car-dealership-inventory/commit/fcf1661de2ff7bcf7de5fde92e033d70d6dd2e76) → [feat](https://github.com/sapphire-clouds/car-dealership-inventory/commit/441cc5157e936c1a13a72cebcd7564afbd04e2a5)
2. Idempotency keys: [test](https://github.com/sapphire-clouds/car-dealership-inventory/commit/24c248588337caca3ef864e762066126d801ae3c) → [feat](https://github.com/sapphire-clouds/car-dealership-inventory/commit/82792d4650905916a60ad0ad0f218d3980e0f155)
3. A race between two filter changes in the UI, found under load: [test](https://github.com/sapphire-clouds/car-dealership-inventory/commit/807b3f58874fbc06242d679ed960bcf2d7da0351) → [fix](https://github.com/sapphire-clouds/car-dealership-inventory/commit/3270f57227128bd804f46b2f269fef713dae3a06)

`git log --oneline` shows the rest.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs on every push and pull request, plus weekly. It has four jobs: `backend` (Ruff, Black, mypy, Alembic on an empty database, pytest, OpenAPI freshness), `frontend` (lint, Vitest, build), `security` and `e2e` (Compose stack + Playwright). `main` only accepts pull requests with all four green.

## Development

```powershell
.\scripts\dev.ps1 -Install    # first time: creates .venv, installs pip and npm dependencies
.\scripts\seed.ps1            # optional: sample data in backend\cdis.db
.\scripts\dev.ps1             # API on :8000 with reload, Vite on :5173 (proxies /api)
```

| Task | Windows (PowerShell) | Linux / macOS |
| --- | --- | --- |
| Install dependencies, run API + frontend with reload | `.\scripts\dev.ps1 -Install` | `make install dev` |
| Load sample data (local / Docker; reset replaces data) | `.\scripts\seed.ps1 [-Docker] [-Reset]` | `make seed` / `make seed-docker` (`RESET=1`) |
| Unit tests with coverage | `.\scripts\test.ps1` (`-E2E` adds Playwright) | `make test` / `make e2e` |
| Lint and type-check | `.\scripts\lint.ps1` (`-Fix` to format) | `make lint` / `make format` |
| Start / stop the Docker stack | `docker compose up --build -d --wait` / `docker compose down` | `make up` / `make down` |

If PowerShell refuses to run local scripts, use `powershell -ExecutionPolicy Bypass -File scripts\test.ps1`. The scripts call `.venv\Scripts\python.exe` directly, so nothing needs activating.

Git hooks: `.venv\Scripts\pre-commit.exe install` runs Ruff, Black, ESLint, Prettier and a Conventional Commits message check on every commit. See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow.

### Security and releases

- **Dependabot** opens weekly update PRs for pip, npm, the Docker base images and GitHub Actions.
- **CI `security` job** runs `pip-audit` on the backend requirements, `npm audit --audit-level=high`, and a Trivy scan of both images that fails on fixable HIGH or CRITICAL findings.
- **Releases**: pushing a `vX.Y.Z` tag builds both images, pushes them to GHCR and creates a GitHub Release from the matching [CHANGELOG.md](CHANGELOG.md) section.

## Design decisions and trade-offs

The main decisions have Architecture Decision Records in [docs/adr/](docs/adr/):

| ADR | Decision |
| --- | --- |
| [0001](docs/adr/0001-sqlite-with-wal.md) | SQLite in WAL mode with a busy timeout, one writer at a time |
| [0002](docs/adr/0002-money-as-integer-cents.md) | Money as integer cents everywhere |
| [0003](docs/adr/0003-services-layer.md) | Business rules in a services layer, routers stay thin |
| [0004](docs/adr/0004-quantity-not-vin-tracking.md) | Track quantities per model, not individual VINs |
| [0005](docs/adr/0005-atomic-stock-and-ledger.md) | Guarded atomic stock updates plus an immutable movement ledger |
| [0006](docs/adr/0006-idempotency-keys.md) | `Idempotency-Key` for purchases and restocks |
| [0007](docs/adr/0007-optimistic-locking.md) | Optimistic locking with `version`, `ETag` and `If-Match` |
| [0008](docs/adr/0008-frontend-data-hooks.md) | Own data-fetching hooks instead of a query library |

Smaller choices made where the requirements left room for interpretation:

- **Blank trim/color are stored as `""`, not `NULL`.** SQLite treats `NULL`s as distinct in unique indexes, so `NULL` would let two identical "no trim, no color" vehicles slip past the FR-3 duplicate check.
- **Duplicate detection is exact after trimming whitespace** (case-sensitive), enforced by a database unique constraint so it is also race-safe.
- **Filters `make` and `model` are case-insensitive exact matches**; `q` is a case-insensitive substring search over make, model, trim and color.
- **Sorting uses `sort_by` (`price`, `year`, `created_at`) and `order` (`asc`, `desc`)**, default `created_at desc`, with `id` as a stable tiebreaker.
- **`min_price` / `max_price` are in cents** and inclusive, like every other money field.
- **PATCH rejects `quantity` and `status` with 422** rather than silently ignoring them, so clients learn that stock only changes through purchases, restocks and adjustments (FR-8).
- **Validation errors** use `details.fields`, a map of field name to message, e.g. `{"fields": {"price_cents": "Input should be greater than 0"}}`.
- **Vehicle creation accepts an initial `quantity`** (default 0).
- **Inputs have upper bounds** (price ≤ $100M, quantity ≤ 100,000, text ≤ 50 chars) as NFR-4 input length limits.
- **Purchase date filters are `from` / `to`** (ISO 8601, inclusive). A date-only value means midnight UTC, so `to=2026-03-20` excludes sales later that day; pass a full timestamp or the next day.
- **Initial stock is a ledger entry.** Creating a vehicle with `quantity > 0` writes an `initial` movement, so `quantity == sum(stock_movements.delta)` holds for every vehicle (FR-24).
- **Purchases decrement stock with one guarded `UPDATE ... WHERE status='active' AND quantity >= :q RETURNING price_cents`**, so the stock check, decrement and price snapshot are a single atomic statement. When no row matches, the service looks up why (404, `VEHICLE_DISCONTINUED` or `INSUFFICIENT_STOCK`).
- **Summary report** counts units and inventory value over all stock on hand, including discontinued vehicles (that stock still physically exists); `active_vehicles` and `low_stock_count` count active vehicles only.
- **Sales report** `group_by` is `day` (UTC date) or `make`; buckets are sorted by key.
- **Idempotency-Key** is scoped per endpoint; only successful responses are stored, so refused requests can be retried with the same key; reusing a key with a different body returns 409 `IDEMPOTENCY_KEY_REUSED`.
- **Optimistic locking**: PATCH without `If-Match`/`version` returns 428 `PRECONDITION_REQUIRED`; stock operations do not bump `version`.
- **Manual adjustments** return the created ledger row (201) and may not take stock below zero (409 `INSUFFICIENT_STOCK`).
- **Frontend data layer**: no React Query; `useFetch`/`useMutation` with a small tag-based invalidation bus cover the data-fetching needs with no extra dependency. Mutations refetch every view that shows the affected stock or money.
- **One idempotency key per dialog**: purchase and restock dialogs generate a key when opened and reuse it for retries, so a timed-out request retried from the same dialog cannot double-record.
- **Client validation mirrors the API** (`src/utils/validation.js`) but the server stays authoritative; its `details.fields` errors are shown on the same fields.
- **Times are shown in UTC** (`2026-06-03 14:22 UTC`), matching the API and the report date semantics.
- **Purchases/Restocks history shows the vehicle id** (the API returns `vehicle_id` only); it links to the vehicle.
- **Inventory value by make** has its own endpoint (`GET /api/reports/inventory-by-make`) rather than being computed client-side from paginated vehicles. Like the summary it counts discontinued stock; the chart hides makes worth $0 and folds makes beyond the top 8 into "Other".
- **Units sold chart** covers the last 30 UTC days, with days without sales plotted as 0; each chart has a table view as its accessible alternative.
- **URL-synced filters**: inventory search, status, in-stock, sort and page live in the query string (defaults omitted); search writes the URL 300 ms after typing stops (replacing the history entry), other filter changes push a new entry. History pages keep `?page=`.
- **Stock movements are listed oldest first** (ledger order), so page numbers stay stable as new movements are appended.
- **Charts are lazy-loaded**, so Recharts does not delay the first paint of the summary.
- **Containers**: nginx serves the built frontend and proxies `/api`, `/docs` and `/openapi.json` to the API, so the browser stays same-origin and needs no CORS. The API runs one uvicorn worker as an unprivileged user and migrates the database on startup; `web` starts only once `api` reports healthy.
- **E2E smoke test** creates uniquely named vehicles, so it can run repeatedly against the same database; it covers desktop and a mobile viewport.
- **Node 20 support** (CI): Vitest 4.1, jsdom 29 and jest-dom 6.9 are pinned because their newer majors require Node 22. Dependabot ignores those majors and newer Python/Node base images.
- **Image scanning** fails only on HIGH/CRITICAL findings that have a fix available; both Dockerfiles apply OS security updates on top of the base image so a fix released upstream is picked up on the next build.
- **Trivy runs from its pinned container image** (`aquasec/trivy:0.77.0`) rather than a third-party Action, so the scanner version is explicit and nothing else runs with the workflow's token.
- **Inventory filters** merge each change onto the last pending URL write, so a filter change and the debounced search landing in the same render cannot overwrite each other.
- **Sample data goes through the services.** `python -m app.seed` replays six months of purchases, restocks, three manual corrections and two discontinuations in date order through the same service functions the API uses, then backdates the rows. Validation, the stock guard and the ledger therefore hold for demo data too. A fixed random seed makes every run identical. It refuses a database that already has vehicles unless given `--reset`.
- **Dashboard charts load when they near the viewport**, so the Recharts chunk (128 kB gzip) is not fetched for a window where they are off-screen.

### Lighthouse

Measured once against the Docker stack with sample data loaded (Lighthouse 12, default mobile throttling and the desktop preset):

| Page | Performance (mobile / desktop) | Accessibility | Best practices |
| --- | --- | --- | --- |
| Dashboard `/` | 66–81 / 97 | 100 | 100 |
| Inventory `/vehicles` | 99 / 100 | 100 | 100 |
| Purchases `/purchases` | 99 / 100 | 100 | 100 |

The dashboard on a throttled phone misses the 90 target. Most of its time is the Recharts render, about 550 ms of blocking time at 4× CPU slowdown, much of it in layout effects that React cannot split. See the roadmap.

## Claims and evidence

| Claim | How to check it | Status |
| --- | --- | --- |
| REST API for inventory, purchase and restock workflows | [Features](#features), `/docs`, [docs/openapi.json](docs/openapi.json), `backend/tests/` | Done |
| Test-driven development | `.\scripts\test.ps1`: 143 pytest tests at 98.6% coverage; `test_acceptance.py` and `test_concurrency.py` cover the stock flow and the last-unit race | Done |
| Red-green commit history | `git log --oneline` shows each `test:` commit right before its `feat:`/`fix:`; three linked examples in [Testing](#testing) | Done |
| Tagged release milestones | `git tag` lists `v0.1.0` to `v1.0.0`; [Releases](https://github.com/sapphire-clouds/car-dealership-inventory/releases) with notes from [CHANGELOG.md](CHANGELOG.md) | Done |
| React and Tailwind frontend | `frontend/`; `npm run build`; screenshots above (to be added) | Done (screenshots pending) |
| Custom data-fetching hooks | `frontend/src/hooks/`: `useFetch`, `useMutation` and resource hooks, with `useFetch.test.js`, `useMutation.test.js` and `resources.test.js` | Done |
| Containerized full stack with Docker Compose | `docker compose up --build` from a clean clone; data in the `cdis-data` volume survives `down`/`up` | Done |
| GitHub Actions CI on every push | [`ci.yml`](.github/workflows/ci.yml) triggers on `push` and `pull_request`; badge above; [run history](https://github.com/sapphire-clouds/car-dealership-inventory/actions) | Done |
| Runs the full unit test suite | CI `backend` and `frontend` job logs show the pytest and Vitest results | Done |

## Known limitations

- **No authentication.** Anyone who can reach the app can change stock. Do not expose it to the internet as is.
- **Single node.** SQLite and one uvicorn worker suit a single dealership, not several API instances behind a load balancer.
- **Stock is counted per model, not per vehicle.** There are no VINs or individual vehicle histories ([ADR 0004](docs/adr/0004-quantity-not-vin-tracking.md)).
- **One currency (USD), and times are shown in UTC.**
- **Idempotency keys are kept forever**; nothing expires them yet.
- **No shared client cache.** Each screen fetches its own data; mutations refetch the affected views.
- **Dashboard mobile performance** is below 90 in Lighthouse (see above).

## Roadmap

- `v1.1.0`: JWT login with `staff` (read, purchase) and `manager` (all writes) roles, with 401/403 tests on every protected route.
- Expire idempotency keys after 24 hours.
- Replace Recharts with small hand-written SVG charts to bring dashboard mobile performance above 90.
- Optimistic UI for purchases and restocks with rollback, and dark mode.
- A k6 load test to back the response-time target with numbers.
- Optional PostgreSQL support for multi-instance deployments.
- VIN-level tracking if the dealership needs per-vehicle history.

---

Built with the help of an AI coding assistant; I designed the requirements and reviewed and tested the code.
