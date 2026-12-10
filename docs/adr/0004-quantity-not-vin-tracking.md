# ADR 0004: Track stock as a quantity per model/trim, not per VIN

- Status: accepted
- Date: 2026-12-10
- Requirements: product scope (counted stock); VIN tracking is a listed future enhancement

## Context

Real dealerships track individual vehicles by VIN. The required workflows (restock N units, purchase N units, low-stock reports) describe counted stock.

## Decision

A `Vehicle` is a stockable catalog entry identified by (make, model, year, trim, color) with an integer `quantity`. Identity is enforced by a unique constraint; blank trim/color are stored as `""` (not `NULL`) so the constraint also covers them, since SQLite treats `NULL`s as distinct.

## Consequences

- Purchases and restocks are simple atomic increments and decrements.
- There is no per-unit history (mileage, VIN, damage). The `stock_movements` ledger (ADR 0005) explains how each quantity came to be.
- VIN-level tracking remains a future enhancement: it would add a `units` table referencing `vehicles`, with `quantity` becoming a derived count.
