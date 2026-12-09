"""FastAPI application factory."""

from fastapi import FastAPI

from app.config import Settings
from app.routers import health


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    app = FastAPI(title=settings.app_name, version="0.1.0")
    app.state.settings = settings
    app.include_router(health.router, prefix="/api")
    return app


app = create_app()
