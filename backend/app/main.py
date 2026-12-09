"""FastAPI application factory."""

from fastapi import FastAPI

from app.config import Settings
from app.database import make_engine, make_session_factory
from app.errors import register_error_handlers
from app.logging_config import configure_logging
from app.middleware import register_middleware
from app.routers import health


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    configure_logging(settings.log_level)
    app = FastAPI(title=settings.app_name, version="0.1.0")
    app.state.settings = settings
    app.state.engine = make_engine(settings.database_url)
    app.state.session_factory = make_session_factory(app.state.engine)
    register_error_handlers(app)
    register_middleware(app)
    app.include_router(health.router, prefix="/api")
    return app


app = create_app()
