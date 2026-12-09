# ADR 0006: Idempotency-Key for purchases and restocks

- Status: accepted
- Date: 2026-12-10
- Requirements: FR-25, G3

## Context

A client that times out and retries `POST /api/purchases` would record a second sale (G3).

## Decision

- `POST /api/purchases` and `POST /api/restocks` accept an optional `Idempotency-Key` header (1-255 chars).
- Keys are scoped per endpoint and stored in `idempotency_keys` with a SHA-256 fingerprint of the request body and the exact response.
- The stored response is written **in the same transaction** as the purchase/restock and its ledger row. A retry finds both or neither.
- Repeat with the same body: the original status and body are replayed with `Idempotent-Replayed: true`, and nothing new is created.
- Repeat with a different body: 409 `IDEMPOTENCY_KEY_REUSED`.
- Only successful responses are stored. A refused request changed nothing, so the client may fix the cause and retry with the same key.
- If two requests with the same key race, the loser fails on the primary key at commit, rolls back its whole transaction and replays the winner's response (`tests/test_idempotency.py::test_concurrent_duplicate_key_rolls_back_and_replays_winner`).

## Consequences

- Safe client retries without duplicate sales.
- Keys are kept forever in v1; a cleanup job (for example, delete keys older than 24 hours) is a roadmap item.
