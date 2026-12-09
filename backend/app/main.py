"""FastAPI application factory."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.config import Settings
from app.database import make_engine, make_session_factory
from app.errors import register_error_handlers
from app.logging_config import configure_logging
from app.middleware import register_middleware
from app.migrations import upgrade_database
from app.routers import health, purchases, reports, restocks, vehicles


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings: Settings = app.state.settings
    if settings.run_migrations_on_startup:
        upgrade_database(settings.database_url)
    yield
    app.state.engine.dispose()


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    configure_logging(settings.log_level)
    app = FastAPI(title=settings.app_name, version=__version__, lifespan=lifespan)
    app.state.settings = settings
    app.state.engine = make_engine(settings.database_url)
    app.state.session_factory = make_session_factory(app.state.engine)
    register_error_handlers(app)
    register_middleware(app)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "Idempotency-Key", "If-Match", "X-Request-ID"],
        expose_headers=["X-Request-ID", "ETag"],
    )
    app.include_router(health.router, prefix="/api")
    app.include_router(vehicles.router, prefix="/api")
    app.include_router(purchases.router, prefix="/api")
    app.include_router(restocks.router, prefix="/api")
    app.include_router(reports.router, prefix="/api")
    return app


app = create_app()
