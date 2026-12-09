# ADR 0007: Optimistic locking for vehicle edits

- Status: accepted
- Date: 2026-12-10
- Requirements: FR-26, G4

## Context

Two managers editing the same vehicle would silently overwrite each other (lost update, G4).

## Decision

- `vehicles.version` is an integer managed by SQLAlchemy's `version_id_col`: every ORM update (PATCH, soft delete) bumps it, and the `UPDATE` includes `WHERE version = :loaded`.
- `GET` and `PATCH /api/vehicles/{id}` return `ETag: "<version>"`.
- PATCH must carry the expected version as `If-Match` (`"3"`, `W/"3"` or `3`) or a `version` body field:
  - missing: 428 `PRECONDITION_REQUIRED`
  - different from the current version: 409 `STALE_VERSION` with `expected_version` and `current_version`
  - a concurrent edit committed between read and write: SQLAlchemy raises `StaleDataError`, also mapped to 409 `STALE_VERSION`.
- Stock statements (purchase, restock, adjust) are single atomic `UPDATE`s that do **not** bump `version`. They never conflict with descriptive edits, so a sale must not force an editor to reload.

## Consequences

- Lost updates are impossible; the UI must send the version it displayed.
- A client that ignores versioning gets 428 rather than silently winning.
