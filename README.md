# Car Dealership Inventory System

A full-stack inventory system for a car dealership: FastAPI + SQLite REST API, React + Tailwind frontend, Docker Compose and GitHub Actions CI.

> Work in progress.

## Quick start (Docker)

```powershell
copy .env.example .env      # optional: change ports or settings
docker compose up --build
```

- App: http://localhost:8080
- API docs: http://localhost:8080/docs (the API is also exposed directly on http://localhost:8000)
- Health: http://localhost:8080/api/health

Data lives in the `cdis-data` volume and survives `docker compose down` / `up`. `docker compose down --volumes` wipes it.

End-to-end smoke test against the running stack: `cd frontend; npx playwright install chromium; npm run e2e`.

## Running locally (development)

```powershell
# API on http://localhost:8000 (docs at /docs)
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
cd backend; ..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload

# Frontend on http://localhost:5173, proxying /api to the API
cd frontend; npm ci; npm run dev
```

Frontend checks: `npm run lint`, `npm run coverage` (Vitest, 80% threshold), `npm run build`.

### Common tasks

| Task | Windows (PowerShell) | Linux / macOS |
| --- | --- | --- |
| Install dependencies and run API + frontend with reload | `.\scripts\dev.ps1 -Install` | `make install dev` |
| Unit tests with coverage (pytest, Vitest) | `.\scripts\test.ps1` | `make test` |
| Lint and type-check (Ruff, Black, mypy, ESLint, Prettier) | `.\scripts\lint.ps1` (`-Fix` to format) | `make lint` / `make format` |
| Start / stop the Docker stack | `docker compose up --build -d --wait` / `docker compose down` | `make up` / `make down` |

If PowerShell refuses to run local scripts, use `powershell -ExecutionPolicy Bypass -File scripts\test.ps1`.

Git hooks: `.venv\Scripts\pre-commit.exe install` runs Ruff, Black, ESLint, Prettier and a Conventional Commits message check on every commit.

## Security and releases

- **Dependabot** opens weekly update PRs for pip, npm, the Docker base images and GitHub Actions.
- **CI `security` job** runs `pip-audit` on the backend requirements, `npm audit --audit-level=high`, and a Trivy scan of both images that fails on fixable HIGH or CRITICAL findings. CI also runs weekly, so new advisories surface without a push.
- **Releases**: pushing a `vX.Y.Z` tag builds both images, pushes them to GHCR (`ghcr.io/sapphire-clouds/car-dealership-inventory/api` and `/web`) and creates a GitHub Release from the matching `CHANGELOG.md` section.

## Decisions

Choices made where the requirements left room for interpretation:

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

Architecture Decision Records live in [docs/adr/](docs/adr/).

---

Built with the help of an AI coding assistant; I designed the requirements and reviewed and tested the code.
