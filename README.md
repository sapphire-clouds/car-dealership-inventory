# Car Dealership Inventory System

A full-stack inventory system for a car dealership: FastAPI + SQLite REST API, React + Tailwind frontend, Docker Compose and GitHub Actions CI.

> Work in progress. See [SRS.md](SRS.md) for the full specification.

## Decisions

Simple resolutions of points the SRS leaves open:

- **Blank trim/color are stored as `""`, not `NULL`.** SQLite treats `NULL`s as distinct in unique indexes, so `NULL` would let two identical "no trim, no color" vehicles slip past the FR-3 duplicate check.
- **Duplicate detection is exact after trimming whitespace** (case-sensitive), enforced by a database unique constraint so it is also race-safe.
- **Filters `make` and `model` are case-insensitive exact matches**; `q` is a case-insensitive substring search over make, model, trim and color.
- **Sorting uses `sort_by` (`price`, `year`, `created_at`) and `order` (`asc`, `desc`)**, default `created_at desc`, with `id` as a stable tiebreaker.
- **`min_price` / `max_price` are in cents** and inclusive, like every other money field.
- **PATCH rejects `quantity` and `status` with 422** rather than silently ignoring them, so clients learn that stock only changes through purchases, restocks and adjustments (FR-8).
- **Validation errors** use `details.fields`, a map of field name to message, e.g. `{"fields": {"price_cents": "Input should be greater than 0"}}`.
- **Vehicle creation accepts an initial `quantity`** (SRS 4.1 lists it with default 0).
- **Inputs have upper bounds** (price ≤ $100M, quantity ≤ 100,000, text ≤ 50 chars) as NFR-4 input length limits.
- **Purchase date filters are `from` / `to`** (ISO 8601, inclusive). A date-only value means midnight UTC, so `to=2026-03-20` excludes sales later that day; pass a full timestamp or the next day.
- **Initial stock is a ledger entry.** Creating a vehicle with `quantity > 0` writes an `initial` movement, so `quantity == sum(stock_movements.delta)` holds for every vehicle (FR-24).
- **Purchases decrement stock with one guarded `UPDATE ... WHERE status='active' AND quantity >= :q RETURNING price_cents`**, so the stock check, decrement and price snapshot are a single atomic statement. When no row matches, the service looks up why (404, `VEHICLE_DISCONTINUED` or `INSUFFICIENT_STOCK`).
- **Summary report** counts units and inventory value over all stock on hand, including discontinued vehicles (that stock still physically exists); `active_vehicles` and `low_stock_count` count active vehicles only.
- **Sales report** `group_by` is `day` (UTC date) or `make`; buckets are sorted by key.
- **Idempotency-Key** is scoped per endpoint; only successful responses are stored, so refused requests can be retried with the same key; reusing a key with a different body returns 409 `IDEMPOTENCY_KEY_REUSED`.
- **Optimistic locking**: PATCH without `If-Match`/`version` returns 428 `PRECONDITION_REQUIRED`; stock operations do not bump `version`.
- **Manual adjustments** return the created ledger row (201) and may not take stock below zero (409 `INSUFFICIENT_STOCK`).

Architecture Decision Records live in [docs/adr/](docs/adr/).
