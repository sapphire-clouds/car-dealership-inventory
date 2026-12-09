# ADR 0003: Business rules in a services layer, thin routers

- Status: accepted
- Date: 2026-12-10
- Requirements: SRS section 3, NFR-5

## Context

FastAPI makes it tempting to put queries and rules straight into route functions. That couples rules to HTTP and makes transactional behaviour hard to test on its own.

## Decision

- `app/routers/` only parse input (Pydantic schemas, query/header params), call one service function and shape the response (status code, `ETag`).
- `app/services/` own the rules and the transaction boundary: they decide what to check, which statements run and when to commit. Domain failures are raised as `AppError(status, code, message, details)` and rendered by one handler in `app/errors.py` into the standard error format.
- `app/services/stock.py` is the only place that writes ledger rows; purchases, restocks and adjustments call `record_movement` inside their own transaction.

## Consequences

- Rules are testable without HTTP (for example, the idempotency race test drives `create_purchase` directly with two sessions).
- Every error response has one shape, because routers never build error bodies.
- A little more indirection for trivial endpoints.
