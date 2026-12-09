# ADR 0005: Guarded atomic stock updates with an append-only ledger

- Status: accepted
- Date: 2026-12-10
- Requirements: FR-10, FR-11, FR-24, FR-27, NFR-2, G1

## Context

Two clerks selling the last unit at the same moment must not both succeed (NFR-2), and reviewers must be able to see how a quantity came to be (G1).

## Decision

- Purchases decrement stock with one statement:
  `UPDATE vehicles SET quantity = quantity - :q WHERE id = :id AND status = 'active' AND quantity >= :q RETURNING price_cents`.
  The check and the decrement cannot be separated, and the returned price is the snapshot stored on the purchase (FR-13). If no row matches, the service looks up why and returns 404, `VEHICLE_DISCONTINUED` or `INSUFFICIENT_STOCK`.
- Restocks and adjustments use the same pattern (`quantity + :q`, with `quantity + :delta >= 0` for adjustments).
- Every change writes one `stock_movements` row (`delta`, `reason`, `reference_id`, `note`) in the same transaction. Initial stock at creation is an `initial` movement.

## Evidence

- `tests/test_concurrency.py`: 10 rounds of two threads racing for the last unit, exactly one 201 and one 409 each. Replacing the guarded UPDATE with read-check-write makes it fail with `[201, 201]`.
- `tests/test_stock_movements.py`: after a seeded random mix of operations, `quantity == SUM(delta)` and `quantity >= 0` for every vehicle.

## Consequences

- Correct under concurrency without explicit locks or `SELECT ... FOR UPDATE` (which SQLite lacks).
- The ledger grows with every sale; it is indexed by `vehicle_id` and paginated.
