# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-10

### Added
- `python -m app.seed [--reset]`, `make seed` / `make seed-docker` and `scripts/seed.ps1`: 40 vehicles
  across 8 makes, 150 purchases, 60 restocks, manual corrections and discontinued models over six
  months, replayed through the services with a fixed random seed (FR-23).
- ADR 0008 on the custom data-fetching hooks.
- `CONTRIBUTING.md`, issue templates and a pull request template.
- README: architecture and data model diagrams, feature-to-endpoint map, testing story with
  red-green examples, Lighthouse results, claims and evidence, limitations and roadmap.

### Changed
- The dashboard loads its charts when they near the viewport.
- The Playwright smoke test now restocks a sold-out vehicle before selling it (NFR-12).
- Comments and ADRs no longer refer to section numbers of the private specification.

## [0.8.0] - 2026-12-10

### Added
- Dependabot for pip, npm, Docker and GitHub Actions (weekly, minor/patch grouped) (NFR-11).
- CI `security` job: `pip-audit`, `npm audit --audit-level=high` and a Trivy scan of both images,
  required on `main`; CI also runs weekly (NFR-11).
- `pre-commit` hooks: Ruff, Black, ESLint, Prettier, file hygiene and a Conventional Commits
  message check (NFR-16).
- `Makefile` (`install`, `dev`, `test`, `e2e`, `lint`, `format`, `up`, `down`, `logs`) and
  `scripts/dev.ps1`, `test.ps1`, `lint.ps1` for Windows (NFR-17).
- Release workflow: a `vX.Y.Z` tag pushes the `api` and `web` images to GHCR and creates a
  GitHub Release from this changelog (NFR-18).

### Changed
- Both images apply OS security updates on top of their base image.

### Fixed
- Two inventory filter changes made before a re-render (for example a filter click while the
  debounced search fires) no longer overwrite each other.

## [0.7.0] - 2026-12-10

### Added
- API Dockerfile (Python 3.12 slim, non-root, `/data` volume, healthcheck) and web Dockerfile
  (Vite build served by unprivileged nginx with SPA fallback and `/api` proxy).
- `docker-compose.yml` with the `cdis-data` named volume, healthchecks and health-gated `depends_on`.
- `.env.example` for ports and API settings.
- Playwright smoke test (health, add vehicle, purchase, timeline) on desktop and mobile viewports,
  run in CI against the composed stack (`e2e` job, required on `main`).

### Changed
- The private specification is no longer part of the repository.

## [0.6.0] - 2026-12-10

### Added
- Dashboard charts (Recharts, lazy-loaded): units sold over the last 30 days and inventory value
  by make, each with a table view (FE-11).
- `GET /api/reports/inventory-by-make`.
- Vehicle detail page with the stock movement timeline, purchase/restock/edit actions and a manual
  stock adjustment dialog (FE-15, FR-27); vehicle names link to it.
- Debounced search and URL-synced filters, sort and pagination; history pages keep `?page=` (FE-13).
- Accessibility pass: axe-core checks for every page and dialog in Vitest, per-page document titles,
  reduced-motion spinner (FE-10). Real-browser axe (with contrast) clean at 360 px and 1440 px.

### Fixed
- The search box follows back/forward navigation.

## [0.5.0] - 2026-12-10

### Added
- React 19 + Vite + Tailwind frontend (`frontend/`).
- `api/client.js` with typed `ApiError`, `VITE_API_URL` base URL, `Idempotency-Key` and `If-Match` headers.
- Hooks: `useFetch` (abort on unmount/param change), `useMutation` (query invalidation), `useVehicles`,
  `usePurchases`, `useRestocks`, `useSummary`, `useLowStock`.
- Inventory page with search, status/in-stock filters, sort, pagination and responsive table/cards (FE-1);
  stock badges (FE-2); vehicle form with client and server validation (FE-3); purchase dialog with live
  total (FE-4); restock dialog (FE-5); purchases and restocks history (FE-6); dashboard (FE-7).
- Loading, empty and error-with-retry states (FE-8), toasts (FE-9), accessible modal, skip link,
  labelled fields and focus styles (FE-10).
- CI `frontend` job on Node 20: ESLint, Prettier, Vitest coverage (80% threshold) and build.

## [0.4.0] - 2026-12-10

### Added
- `POST /api/restocks` (atomic increment, ledger row, reactivates discontinued vehicles) and paginated
  `GET /api/restocks` with `vehicle_id` filter (FR-15 to FR-18).
- `POST /api/vehicles/{id}/adjust` for manual corrections with a mandatory reason (FR-27).
- Reports: `GET /api/reports/low-stock` (FR-19), `GET /api/reports/summary` (FR-20),
  `GET /api/reports/sales?group_by=day|make` (FR-28).
- `Idempotency-Key` on purchases and restocks with transactional response storage (FR-25).
- Optimistic locking: `version`, `ETag`, `If-Match`, 409 `STALE_VERSION`, 428 when missing (FR-26).
- OpenAPI examples and documented error responses for every endpoint; `docs/openapi.json`
  exported and checked for freshness in CI (NFR-14).
- Acceptance test for criterion 2 and ADRs 0001 to 0007.

### Changed
- PATCH `/api/vehicles/{id}` now requires the current version.

## [0.3.0] - 2026-12-10

### Added
- `POST /api/purchases`: atomic guarded stock decrement, server-side price snapshot and total (FR-10, FR-13).
- 409 `INSUFFICIENT_STOCK` (stock unchanged), 409 `VEHICLE_DISCONTINUED`, 404 for unknown vehicles (FR-11, FR-12).
- `GET /api/purchases/{id}` and paginated `GET /api/purchases` with `vehicle_id`, `from`, `to` filters (FR-14).
- `stock_movements` ledger written in the same transaction as every stock change, and
  `GET /api/vehicles/{id}/movements` (FR-24).
- Tests proving `quantity == sum(delta)` for every vehicle and that two simultaneous purchases of the
  last unit produce exactly one 201 and one 409 (NFR-2).

## [0.2.0] - 2026-12-10

### Added
- `POST /api/vehicles` with field validation and 422 `VALIDATION_ERROR` field maps (FR-1, FR-2).
- 409 `DUPLICATE_VEHICLE` on create and PATCH, backed by a unique constraint (FR-3).
- `GET /api/vehicles` with pagination (FR-4), filters `make`, `model`, `year`, `min_price`,
  `max_price`, `status`, `in_stock`, free-text `q` (FR-5) and sorting (FR-6).
- `GET /api/vehicles/{id}` with 404 `NOT_FOUND` details (FR-7).
- `PATCH /api/vehicles/{id}` for descriptive fields and price; rejects stock/status changes (FR-8).
- `DELETE /api/vehicles/{id}` soft-deletes to `discontinued` (FR-9).
- Indexes on make, model, year and status (NFR-1).

### Changed
- Test suite migrates a template database once per session.

## [0.1.0] - 2026-12-10

### Added
- FastAPI backend skeleton with an app factory and `CDIS_`-prefixed settings.
- SQLite engine with WAL journal mode, 5 s busy timeout and foreign keys on.
- Alembic baseline migration; migrations run on startup (FR-23, NFR-10).
- `GET /api/health` with a database connectivity check, 503 on failure (FR-21).
- Standard error format `{"error": {"code", "message", "details"}}` for HTTP and unhandled errors.
- `X-Request-ID` middleware and JSON request logging (NFR-8, NFR-13).
- CORS allow-list from settings (NFR-4).
- GitHub Actions CI: ruff, black, mypy, `alembic upgrade head` on an empty DB, pytest with a 90% coverage gate.
