# Contributing

Thanks for taking a look. This is a small project with a few firm habits; following them keeps the history easy to read.

## Set up

```powershell
# Windows
.\scripts\dev.ps1 -Install          # .venv, pip and npm dependencies, then API + frontend with reload
.venv\Scripts\pre-commit.exe install
```

```sh
# Linux / macOS
make install && make dev
.venv/bin/pre-commit install
```

`make seed` (or `.\scripts\seed.ps1`) loads sample data into the local database.

## Workflow

1. Branch from `main` (`feat/...`, `fix/...`, `docs/...`, `chore/...`).
2. **Test first.** Write one failing test and commit it on its own as `test: ...`. Then write the smallest change that makes it pass and commit that as `feat: ...` or `fix: ...`. Never weaken or delete a test to make it pass.
3. Run `.\scripts\test.ps1` and `.\scripts\lint.ps1` (or `make test lint`) before pushing.
4. Open a pull request using the template: what changed, why, how you tested it, and the requirement IDs it touches.
5. `main` is protected. A PR merges once the `backend`, `frontend`, `security` and `e2e` checks pass.

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/): `feat`, `fix`, `test`, `docs`, `refactor`, `perf`, `build`, `ci`, `chore`, `style`, `revert`. One logical change per commit, written in the imperative ("add", not "added"). The `commit-msg` hook checks the format.

## Code style

- Backend: Ruff and Black (100 columns), `mypy --strict` on `backend/app`. Business rules live in `app/services/`, not in routers. Money is always integer cents.
- Frontend: ESLint and Prettier. Components never call `fetch`; go through `src/api/client.js` and the hooks in `src/hooks/`.
- Schema changes go through an Alembic migration. After changing the API, re-export the schema with `cd backend; ..\.venv\Scripts\python.exe -m scripts.export_openapi ..\docs\openapi.json`; CI fails if it is stale.

## Releases

Update `CHANGELOG.md`, bump the version in `backend/app/__init__.py` and `frontend/package.json`, merge, then push an annotated `vX.Y.Z` tag from `main`. The release workflow publishes the images and the GitHub Release.
