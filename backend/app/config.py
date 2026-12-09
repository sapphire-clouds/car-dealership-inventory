"""Application settings loaded from environment variables (prefix ``CDIS_``)."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CDIS_", env_file=".env", extra="ignore")

    app_name: str = "Car Dealership Inventory System"
    database_url: str = "sqlite:///./cdis.db"
    cors_origins: list[str] = ["http://localhost:5173"]
    low_stock_threshold: int = 2
    log_level: str = "INFO"
    run_migrations_on_startup: bool = True
