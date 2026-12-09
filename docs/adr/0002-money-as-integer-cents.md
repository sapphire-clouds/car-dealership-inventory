# ADR 0002: Money as integer cents

- Status: accepted
- Date: 2026-12-10
- Requirements: SRS 2.5, FR-13, FR-20

## Context

Prices, costs, totals, inventory value and revenue are all money. Binary floating point cannot represent most decimal amounts exactly (0.1 + 0.2 != 0.3), and the errors accumulate in sums.

## Decision

Every money field is an integer number of US cents and its name ends in `_cents` (`price_cents`, `unit_cost_cents`, `total_cents`, `revenue_cents`, ...). The API accepts and returns cents; only the frontend formats them as dollars. Query filters on money (`min_price`, `max_price`) are also in cents.

## Consequences

- Sums and multiplications are exact, and SQL aggregates (`SUM(price_cents * quantity)`) stay integers.
- Clients must divide by 100 for display; the field suffix makes that hard to miss.
- Single currency only (SRS assumption). Multi-currency would need a currency column per amount.
