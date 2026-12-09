# Software Requirements Specification: Car Dealership Inventory System

Version 1.0 | Status: Draft | Stack: Python, FastAPI, SQLite, React, Tailwind CSS, Docker, GitHub Actions

## 1. Introduction

### 1.1 Purpose

This document specifies the requirements for the Car Dealership Inventory System (CDIS), a web application that lets dealership staff manage vehicle stock, record customer purchases, and restock inventory. It is the single source of truth for developers, testers and reviewers.

### 1.2 Scope

CDIS consists of three deliverables:

1. A REST API (FastAPI + SQLite) exposing inventory, purchase and restock workflows.
2. A single-page frontend (React + Tailwind CSS) consuming that API.
3. Delivery tooling: Docker Compose for local and production-style runs, and a GitHub Actions pipeline that runs the full unit test suite on every push.

Out of scope for v1: user authentication, payments, financing, trade-ins, multi-location inventory, image uploads, and email notifications.

### 1.3 Definitions

- **Vehicle**: a stockable catalog entry (make, model, year, trim) with a price and a quantity on hand.
- **Purchase**: a sale that decrements stock.
- **Restock**: an inbound delivery that increments stock.
- **Low stock**: quantity on hand at or below a configurable threshold (default 2).
- **TDD**: test-driven development; failing test (red) then minimal code (green), then refactor.

### 1.4 Key design decision

Real dealerships track individual VINs, but the workflows named here (restock, purchase) imply counted stock. CDIS therefore models a Vehicle as a stockable model/trim with a `quantity`. VIN-level tracking is listed as a future enhancement (section 11).

## 2. Overall Description

### 2.1 Product perspective

A self-contained, three-tier system: React SPA, FastAPI service, SQLite database file. No external services are required.

### 2.2 User classes

- **Sales staff**: browse inventory, record purchases.
- **Inventory manager**: add and edit vehicles, record restocks, review low-stock reports.
- **Developer/maintainer**: runs tests, CI and containers.

All users share one unauthenticated role in v1.

### 2.3 Operating environment

Python 3.12+, Node 20+, SQLite 3, Docker 24+ with Compose v2, modern evergreen browsers.

### 2.4 Constraints

- SQLite is the only database.
- All API behaviour must be driven by tests written first, with the red-green history preserved in git.
- The API is JSON only and versioned under the `/api` prefix.

### 2.5 Assumptions

- Single currency (USD), stored as integer cents to avoid floating-point error.
- Single dealership location.
- Low concurrency; SQLite write serialisation is acceptable, but stock updates must still be atomic.

## 3. System Architecture

```
Browser (React + Tailwind)  --HTTP/JSON-->  FastAPI  --SQLAlchemy-->  SQLite file
        :5173 / :80                         :8000                      /data/cdis.db
```

Suggested layout:

```
cdis/
  backend/
    app/ (main.py, config.py, database.py, models.py, schemas.py,
          routers/, services/, errors.py)
    tests/ (conftest.py, test_vehicles.py, test_purchases.py, test_restocks.py, test_reports.py)
    requirements.txt, Dockerfile
  frontend/
    src/ (api/, hooks/, components/, pages/, App.jsx)
    Dockerfile, nginx.conf, package.json, tailwind.config.js
  docker-compose.yml
  .github/workflows/ci.yml
  README.md, SRS.md, CHANGELOG.md
```

Business rules live in a `services/` layer so routers stay thin and rules are unit-testable without HTTP.

## 4. Data Model

### 4.1 vehicles

| Field | Type | Rules |
| --- | --- | --- |
| id | integer PK | auto |
| make | text | required, 1-50 chars |
| model | text | required, 1-50 chars |
| year | integer | 1980 to current year + 1 |
| trim | text | optional |
| color | text | optional |
| price\_cents | integer | required, > 0 |
| quantity | integer | required, >= 0, default 0 |
| status | text | `active` or `discontinued`, default `active` |
| created\_at, updated\_at | datetime | UTC, auto |

Uniqueness: (make, model, year, trim, color) must be unique among rows.

### 4.2 purchases

| Field | Type | Rules |
| --- | --- | --- |
| id | integer PK | auto |
| vehicle\_id | FK vehicles.id | required |
| customer\_name | text | required |
| customer\_email | text | required, valid email |
| quantity | integer | required, >= 1 |
| unit\_price\_cents | integer | snapshot of vehicle price at sale time |
| total\_cents | integer | quantity x unit\_price\_cents |
| created\_at | datetime | UTC, auto |

### 4.3 restocks

| Field | Type | Rules |
| --- | --- | --- |
| id | integer PK | auto |
| vehicle\_id | FK vehicles.id | required |
| quantity | integer | required, >= 1 |
| unit\_cost\_cents | integer | required, > 0 |
| supplier | text | required |
| created\_at | datetime | UTC, auto |

Invariant: for every vehicle, `quantity = sum(restocks.quantity) - sum(purchases.quantity) + manual adjustments`, and `quantity` never goes below zero.

## 5. Functional Requirements

Priority: M = must, S = should, C = could.

### 5.1 Vehicle management

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-1 | The system shall create a vehicle with valid fields and return 201 with the stored record. | M |
| FR-2 | The system shall reject invalid vehicles (missing fields, non-positive price, out-of-range year, negative quantity) with 422 and field-level errors. | M |
| FR-3 | The system shall reject a duplicate vehicle (same make, model, year, trim, color) with 409. | M |
| FR-4 | The system shall list vehicles with pagination (`page`, `page_size`, default 20, max 100). | M |
| FR-5 | The list endpoint shall support filters: `make`, `model`, `year`, `min_price`, `max_price`, `status`, `in_stock` and a free-text `q` search. | M |
| FR-6 | The list endpoint shall support sorting by `price`, `year`, `created_at`, asc or desc. | S |
| FR-7 | The system shall return a single vehicle by id, or 404. | M |
| FR-8 | The system shall update a vehicle's descriptive fields and price (PATCH); quantity changes only via purchase and restock. | M |
| FR-9 | The system shall soft-delete a vehicle by setting status to `discontinued`; discontinued vehicles cannot be purchased but can be restocked back to active. | M |

### 5.2 Purchase workflow

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-10 | The system shall record a purchase for an active vehicle and decrement stock atomically in one transaction. | M |
| FR-11 | The system shall reject a purchase exceeding stock with 409 and leave stock unchanged. | M |
| FR-12 | The system shall reject a purchase of a discontinued or non-existent vehicle (409 / 404). | M |
| FR-13 | The purchase shall snapshot the unit price and compute the total server-side; client-supplied totals are ignored. | M |
| FR-14 | The system shall list purchases (paginated, filter by `vehicle_id`, date range) and fetch one by id. | M |

### 5.3 Restock workflow

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-15 | The system shall record a restock for an existing vehicle and increment stock atomically. | M |
| FR-16 | The system shall reject restocks with non-positive quantity or cost (422). | M |
| FR-17 | A restock of a discontinued vehicle shall reactivate it. | S |
| FR-18 | The system shall list restocks (paginated, filter by `vehicle_id`). | M |

### 5.4 Reporting

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-19 | `GET /api/reports/low-stock?threshold=N` shall return active vehicles with quantity <= N (default 2). | M |
| FR-20 | `GET /api/reports/summary` shall return total vehicles, total units, total inventory value (price x quantity), and revenue to date. | S |

### 5.5 Operations

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-21 | `GET /api/health` shall return 200 `{"status":"ok"}` and verify database connectivity. | M |
| FR-22 | The service shall expose OpenAPI docs at `/docs`. | M |
| FR-23 | The database shall be created and migrated on startup; an optional seed command shall load sample data. | S |

## 6. API Specification

Base path `/api`. All bodies are JSON. Money fields end in `_cents`.

| Method | Path | Success | Errors |
| --- | --- | --- | --- |
| POST | /vehicles | 201 | 409, 422 |
| GET | /vehicles | 200 | 422 |
| GET | /vehicles/{id} | 200 | 404 |
| PATCH | /vehicles/{id} | 200 | 404, 409, 422 |
| DELETE | /vehicles/{id} | 204 | 404 |
| POST | /purchases | 201 | 404, 409, 422 |
| GET | /purchases | 200 | 422 |
| GET | /purchases/{id} | 200 | 404 |
| POST | /restocks | 201 | 404, 422 |
| GET | /restocks | 200 | 422 |
| GET | /reports/low-stock | 200 | 422 |
| GET | /reports/summary | 200 | none |
| GET | /health | 200 | 503 |

Paginated responses use `{"items": [...], "total": n, "page": p, "page_size": s}`.

Error format (all errors): `{"error": {"code": "INSUFFICIENT_STOCK", "message": "...", "details": {}}}`. Codes include `NOT_FOUND`, `DUPLICATE_VEHICLE`, `INSUFFICIENT_STOCK`, `VEHICLE_DISCONTINUED`, `VALIDATION_ERROR`.

Example purchase request:

```json
POST /api/purchases
{ "vehicle_id": 3, "customer_name": "Asha Rao", "customer_email": "asha@example.com", "quantity": 1 }
```

## 7. Frontend Requirements

| ID | Requirement | Pri |
| --- | --- | --- |
| FE-1 | Inventory page: responsive table/card grid of vehicles with search box, filters, sort and pagination. | M |
| FE-2 | Stock badges: green in stock, amber low stock, red out of stock, grey discontinued. | M |
| FE-3 | Vehicle form (create and edit) with client-side validation mirroring the API rules and server error display. | M |
| FE-4 | Purchase dialog from a vehicle row: customer details, quantity, live total, disabled when stock is 0. | M |
| FE-5 | Restock dialog: quantity, unit cost, supplier. | M |
| FE-6 | Purchases and Restocks history pages with pagination. | S |
| FE-7 | Dashboard with summary cards and low-stock list. | S |
| FE-8 | Every async view shall show loading, empty and error states, with retry on error. | M |
| FE-9 | Success and error toasts for every mutation. | S |
| FE-10 | Accessible: labelled inputs, keyboard-operable dialogs, visible focus, WCAG AA contrast. | S |

### 7.1 Custom data-fetching hooks

Hooks encapsulate all network access; components never call `fetch` directly.

- `useFetch(url, params)` returns `{ data, loading, error, refetch }`, aborts in-flight requests on unmount or param change.
- `useVehicles(filters)`, `usePurchases(filters)`, `useRestocks(filters)`, `useSummary()`, `useLowStock(threshold)` built on `useFetch`.
- `useMutation(fn)` returns `{ mutate, loading, error }` for create, purchase and restock actions, and triggers refetch of affected queries on success.
- A single `api/client.js` sets the base URL (from `VITE_API_URL`), parses the standard error format and throws typed errors.

Hooks and components shall be tested with Vitest and React Testing Library (fetch mocked).

## 8. Non-Functional Requirements

| ID | Category | Requirement |
| --- | --- | --- |
| NFR-1 | Performance | List endpoint p95 under 200 ms at 10,000 vehicles on a developer laptop; indexes on make, model, year, status. |
| NFR-2 | Data integrity | Purchase and restock run in a transaction; concurrent purchases of the last unit result in exactly one success. |
| NFR-3 | Reliability | Database file persisted on a Docker volume; data survives container restarts. |
| NFR-4 | Security | Parameterised queries only (ORM); strict CORS allow-list from config; input length limits; no secrets in the repository. |
| NFR-5 | Maintainability | Type hints throughout; `ruff` and `black` clean; ESLint and Prettier clean; business logic isolated in services. |
| NFR-6 | Testability | Backend line coverage of at least 90 percent; every requirement ID maps to at least one test. |
| NFR-7 | Portability | `docker compose up --build` starts the full stack on Linux, macOS and Windows. |
| NFR-8 | Observability | Structured request logging and consistent error responses. |
| NFR-9 | Usability | Usable from 360 px to 1440 px widths. |

## 9. Engineering Process Requirements

### 9.1 Test-driven development

Every backend behaviour is built red-green-refactor:

1. Commit a failing test (`test: ...`).
2. Commit the minimal implementation that makes it pass (`feat: ...` or `fix: ...`).
3. Optionally commit a refactor (`refactor: ...`) with tests still green.

The git log shall make this visible: a test commit precedes its implementation commit. Tests use pytest with FastAPI `TestClient` and an isolated in-memory or temp-file SQLite database per test.

### 9.2 Git and release management

- Conventional Commits; small, single-purpose commits.
- `main` is always green. Work happens in short-lived feature branches merged via PR where practical.
- Annotated tags mark milestones: `v0.1.0` project skeleton and health check; `v0.2.0` vehicle CRUD; `v0.3.0` purchases; `v0.4.0` restocks and reports; `v0.5.0` frontend; `v0.6.0` Docker Compose; `v1.0.0` CI, docs and polish.
- `CHANGELOG.md` updated at each tag.

### 9.3 Continuous integration

A GitHub Actions workflow (`.github/workflows/ci.yml`) shall:

- Trigger on every `push` and on `pull_request`.
- Backend job: set up Python 3.12, cache pip, install dependencies, run `ruff`, run `pytest --cov` and fail below 90 percent.
- Frontend job: set up Node 20, cache npm, `npm ci`, lint, run `vitest run`, and `npm run build`.
- Optional job: `docker compose build` to verify images build.
- Show a status badge in the README.

### 9.4 Containerisation

- `backend/Dockerfile`: slim Python image, non-root user, uvicorn entrypoint.
- `frontend/Dockerfile`: multi-stage build (Node build, nginx serve) with `/api` proxied to the backend.
- `docker-compose.yml`: services `api` and `web`, named volume `cdis-data` mounted at `/data`, healthcheck on `/api/health`, `web` depends on healthy `api`, configuration through environment variables with an `.env.example`.

## 10. Acceptance Criteria

1. `pytest` passes with at least 90 percent coverage; all FR "Must" items have passing tests.
2. Creating a vehicle, restocking 5 units, then purchasing 2 leaves quantity 3; purchasing 4 more returns 409 and quantity stays 3.
3. Two simultaneous purchases of the final unit produce one 201 and one 409.
4. `docker compose up --build` serves the UI and API, and data persists after `docker compose down` then `up`.
5. A push to GitHub triggers CI, and a deliberately broken test turns the run red.
6. Git history shows test commits preceding implementation commits and tags `v0.1.0` through `v1.0.0`.
7. The UI supports the full flow: add vehicle, restock, purchase, see badges update, with loading and error states.

## 11. Future Enhancements

VIN-level unit tracking, authentication and roles, customers as a first-class entity, PostgreSQL option, image uploads, CSV import and export, audit log, sales analytics charts.

## 12. Requirements Traceability (summary)

| Area | Requirements | Test file |
| --- | --- | --- |
| Vehicles | FR-1 to FR-9 | test\_vehicles.py |
| Purchases | FR-10 to FR-14 | test\_purchases.py |
| Restocks | FR-15 to FR-18 | test\_restocks.py |
| Reports and health | FR-19 to FR-21 | test\_reports.py, test\_health.py |
| Frontend | FE-1 to FE-10 | Vitest specs beside each component and hook |

## 13. Final Analysis

### 13.1 What is strong

- The scope is small enough to finish and large enough to show real engineering: transactions, validation, filtering, a hook-based frontend, containers and CI.
- The requirement IDs, traceability table and acceptance criteria make the work verifiable rather than a list of features.
- The TDD and tagging rules produce visible evidence in git, which is what a reviewer will actually inspect.

### 13.2 Gaps and risks found

| # | Gap or risk | Impact | Resolution |
| --- | --- | --- | --- |
| G1 | Stock is a mutable counter with no history, so the invariant in section 4.3 cannot be audited. | Reviewers cannot see how a quantity came to be. | Add a `stock_movements` ledger (FR-24). |
| G2 | Schema is created on startup only; no migrations. | Schema changes would destroy data in any real deployment. | Add Alembic migrations (NFR-10). |
| G3 | A retried purchase request creates a duplicate sale. | Classic real-world bug in transactional APIs. | Add `Idempotency-Key` support (FR-25). |
| G4 | Concurrent edits to a vehicle silently overwrite each other. | Lost updates. | Add a `version` field with optimistic locking (FR-26). |
| G5 | No authentication, so anyone can restock or delete. | Fine for a demo, but it is the first question reviewers ask. | Add optional JWT login with two roles (section 14.2). |
| G6 | SQLite under multiple uvicorn workers can raise "database is locked". | Flaky behaviour in Docker. | Enable WAL mode, set a busy timeout, run one worker, and document the limit. |
| G7 | Frontend has unit tests but no end-to-end test. | The full user flow is unproven. | Add a Playwright smoke test in CI (NFR-12). |
| G8 | No proof the project works without cloning it. | Most reviewers will not run it. | Add screenshots, a demo GIF and a hosted demo (section 14.5). |
| G9 | Dependencies and images are unscanned. | Security hygiene is invisible. | Add Dependabot, `pip-audit`, `npm audit`, Trivy (NFR-11). |
| G10 | A "90 percent coverage" claim is unenforced on the frontend. | Weak signal. | Enforce a Vitest coverage threshold of 80 percent. |

### 13.3 Honesty check against the resume bullets

Every claim must be true in the repository. Section 15 maps each phrase to evidence; treat any unchecked row as a release blocker for `v1.0.0`.

## 14. Portfolio Enhancements

Priority: M = must for portfolio quality, S = should, C = could.

### 14.1 Backend depth

| ID | Requirement | Pri |
| --- | --- | --- |
| FR-24 | Every restock, purchase and manual adjustment writes an immutable row to `stock_movements` (vehicle\_id, delta, reason, reference\_id, created\_at). `GET /api/vehicles/{id}/movements` lists them. A test proves `quantity` equals the sum of deltas for every vehicle. | M |
| FR-25 | `POST /api/purchases` and `POST /api/restocks` accept an `Idempotency-Key` header; repeating a key returns the original response and creates no second record. | S |
| FR-26 | Vehicles carry an integer `version`; PATCH requires `If-Match` or `version` and returns 409 `STALE_VERSION` on mismatch. | S |
| FR-27 | `POST /api/vehicles/{id}/adjust` records a manual stock correction with a mandatory reason, written to the ledger. | C |
| FR-28 | \`GET /api/reports/sales?from=&to=&group\_by=day | make\` returns revenue and units sold per bucket. |
| NFR-10 | Alembic manages all schema changes; the initial migration is committed and CI verifies `alembic upgrade head` on an empty database. | M |
| NFR-13 | Every response carries an `X-Request-ID`; logs are JSON and include it. | S |
| NFR-14 | OpenAPI schema includes request and response examples for every endpoint, and the schema is exported to `docs/openapi.json` in CI. | S |

### 14.2 Optional authentication

JWT login (`POST /api/auth/login`) with roles `staff` (read, purchase) and `manager` (all writes). Passwords hashed with a modern algorithm, secrets from environment, tests for 401 and 403 on every protected route. This is the highest-value optional feature, but it changes every endpoint, so build it last and tag it `v1.1.0` rather than delaying `v1.0.0`.

### 14.3 Frontend polish

| ID | Requirement | Pri |
| --- | --- | --- |
| FE-11 | Dashboard charts: units sold over time and inventory value by make (use Recharts). | S |
| FE-12 | Optimistic UI updates for purchase and restock with rollback on error. | C |
| FE-13 | Debounced search, URL-synced filters and pagination (shareable links). | S |
| FE-14 | Dark mode following system preference. | C |
| FE-15 | Vehicle detail page showing the stock movement timeline. | S |
| FE-16 | Lighthouse scores of at least 90 for performance, accessibility and best practices, checked once and recorded in the README. | S |

### 14.4 Engineering and DevOps

| ID | Requirement | Pri |
| --- | --- | --- |
| NFR-11 | Dependabot for pip, npm, Docker and Actions; CI runs `pip-audit`, `npm audit --audit-level=high` and a Trivy image scan. | S |
| NFR-12 | Playwright smoke test against the Compose stack: add vehicle, restock, purchase, assert badge change. Runs in CI. | M |
| NFR-15 | `mypy --strict` (or at least `--disallow-untyped-defs`) passes on `backend/app`. | S |
| NFR-16 | `pre-commit` hooks for ruff, black, prettier, ESLint and a commit-message check. | S |
| NFR-17 | A `Makefile` with `make dev`, `test`, `lint`, `seed`, `up`, `down`. | M |
| NFR-18 | A tag-triggered workflow builds images, pushes them to GHCR and creates a GitHub Release from `CHANGELOG.md`. | S |
| NFR-19 | Branch protection on `main` requires green CI; work lands via pull requests with descriptions. | S |
| NFR-20 | A small Locust or k6 script and recorded results back up NFR-1. | C |

### 14.5 Documentation and presentation

The README is the portfolio piece. It shall contain, in this order:

1. One-sentence pitch, CI badge, coverage badge, tech badges.
2. A demo GIF (about 20 seconds) and three screenshots.
3. A live demo link (Render, Fly.io or similar) with seeded data and a note that it is a demo.
4. Quick start: `git clone`, `cp .env.example .env`, `docker compose up --build`, URLs.
5. Architecture diagram (Mermaid) and data model diagram.
6. Feature list mapped to API endpoints, with a link to `/docs`.
7. Testing section: how to run tests, coverage figure, and a note on the red-green history with a link to a few example commit pairs.
8. Design decisions and trade-offs, with Architecture Decision Records in `docs/adr/` (for example: SQLite choice, cents for money, services layer, quantity versus VIN tracking, idempotency).
9. Known limitations and roadmap.

Also include `LICENSE` (MIT), `CONTRIBUTING.md`, issue and pull request templates, and repository topics and description set on GitHub.

### 14.6 Seed data

`make seed` loads about 40 realistic vehicles across 8 makes, 150 purchases and 60 restocks spread over six months using a fixed random seed, so charts, filters and reports look real in screenshots and the live demo.

## 15. Resume Claim Traceability

| Resume phrase | Evidence a reviewer can verify | Done |
| --- | --- | --- |
| REST API for inventory, purchase and restock workflows | Endpoints in section 6, `/docs` page, passing tests | \[ \] |
| Test-driven development | pytest suite, coverage report, acceptance criterion 2 and 3 | \[ \] |
| Red-green commit history | `git log --oneline` shows each `test:` commit directly before its `feat:` or `fix:` commit; README links three examples | \[ \] |
| Tagged release milestones | Tags `v0.1.0` to `v1.0.0` on GitHub with Releases and a changelog | \[ \] |
| React and Tailwind frontend | `frontend/` builds, screenshots in README | \[ \] |
| Custom data-fetching hooks | `src/hooks/` containing `useFetch`, `useMutation` and resource hooks, each with tests | \[ \] |
| Containerized full stack with Docker Compose | `docker compose up --build` works from a clean clone, data persists across restarts | \[ \] |
| GitHub Actions CI on every push | `ci.yml` triggers on `push`, green badge, visible run history | \[ \] |
| Runs the full unit test suite | CI log shows pytest and vitest results | \[ \] |

## 16. Revised Milestone Plan

| Tag | Content |
| --- | --- |
| v0.1.0 | Skeleton, config, DB session with WAL, Alembic baseline, error format, health endpoint, CI running |
| v0.2.0 | Vehicle CRUD, validation, filters, pagination, soft delete |
| v0.3.0 | Purchases, atomic stock, ledger, concurrency test |
| v0.4.0 | Restocks, adjustments, reports, idempotency keys |
| v0.5.0 | Frontend core pages, hooks, Vitest tests |
| v0.6.0 | Dashboard charts, movement timeline, URL-synced filters |
| v0.7.0 | Dockerfiles, Compose, Playwright smoke test in CI |
| v0.8.0 | Security scans, Dependabot, mypy, pre-commit, GHCR release workflow |
| v1.0.0 | README with demo GIF and screenshots, ADRs, seed data, live demo, resume traceability all checked |
| v1.1.0 (optional) | JWT authentication and roles |

### 16.1 Definition of done for v1.0.0

All Must items implemented and tested; every row in section 15 checked; CI green on `main`; a stranger can clone, run one command and use the app within five minutes; the README tells the story without the reader opening any other file.
