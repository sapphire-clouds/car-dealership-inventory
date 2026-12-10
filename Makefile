# Developer shortcuts for Linux/macOS (Windows: see scripts/*.ps1).
# Run `make install` once, then `make seed`, `make dev`, `make test`, `make lint`, `make up`.

ifeq ($(OS),Windows_NT)
  VENV_PY := .venv/Scripts/python.exe
else
  VENV_PY := .venv/bin/python
endif
PY := $(abspath $(VENV_PY))

.DEFAULT_GOAL := help
.PHONY: help install dev dev-api dev-web test test-backend test-frontend e2e lint format seed seed-docker up down logs

help: ## List the available targets
	@grep -E '^[a-z0-9-]+:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  %-14s %s\n", $$1, $$2}'

install: ## Create .venv and install backend and frontend dependencies
	test -x $(VENV_PY) || python3 -m venv .venv
	$(PY) -m pip install -r backend/requirements-dev.txt
	cd frontend && npm ci

dev: ## Run the API (:8000) and the Vite dev server (:5173) with reload
	$(MAKE) -j2 dev-api dev-web

dev-api:
	cd backend && $(PY) -m uvicorn app.main:app --reload --port 8000

dev-web:
	cd frontend && npm run dev

test: test-backend test-frontend ## Run the backend and frontend unit test suites

test-backend:
	cd backend && $(PY) -m pytest --cov --cov-fail-under=90

test-frontend:
	cd frontend && npm run coverage

e2e: ## Run the Playwright smoke test against the running stack (make up first)
	cd frontend && npm run e2e

lint: ## Ruff, Black, mypy, ESLint and Prettier (check only)
	cd backend && $(PY) -m ruff check . && $(PY) -m black --check . && $(PY) -m mypy
	cd frontend && npm run lint

format: ## Apply Ruff fixes, Black and Prettier
	cd backend && $(PY) -m ruff check --fix . && $(PY) -m black .
	cd frontend && npm run format

seed: ## Load sample data into the local dev database (RESET=1 replaces existing data)
	cd backend && $(PY) -m app.seed $(if $(RESET),--reset)

seed-docker: ## Load sample data into the running Docker stack (RESET=1 replaces existing data)
	docker compose exec api python -m app.seed $(if $(RESET),--reset)

up: ## Build and start the Docker stack (http://localhost:8080)
	docker compose up --build --detach --wait

down: ## Stop the Docker stack (data stays in the cdis-data volume)
	docker compose down

logs: ## Follow the container logs
	docker compose logs --follow
