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
