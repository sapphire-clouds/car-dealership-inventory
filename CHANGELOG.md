# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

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
