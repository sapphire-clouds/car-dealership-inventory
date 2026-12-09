# ADR 0001: SQLite in WAL mode as the only database

- Status: accepted
- Date: 2026-12-10
- Requirements: SRS 2.4, NFR-2, G6

## Context

The SRS fixes SQLite as the only database and expects low concurrency, but stock updates must still be atomic and the app runs in Docker, where "database is locked" errors are a known failure mode (G6).

## Decision

- Use SQLite through SQLAlchemy 2 with every connection setting `journal_mode=WAL`, `busy_timeout=5000` and `foreign_keys=ON` (`app/database.py`).
- Run a single uvicorn worker. Writers are serialised by SQLite. The busy timeout makes a second writer wait instead of failing.
- Put every stock change in a single guarded `UPDATE` statement (ADR 0005) rather than read-modify-write.

## Consequences

- No database server to run; the whole state is one file on a Docker volume (`/data/cdis.db`).
- WAL lets readers proceed while one writer commits, which fits a dashboard-heavy workload.
- Write throughput is bounded by one writer at a time; fine for one dealership, not for multi-site.
- Moving to PostgreSQL later needs the dialect-specific bits revisited (`RETURNING` is supported by both; the PRAGMAs are SQLite-only and are only applied when the dialect is SQLite).
