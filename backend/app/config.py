"""Application configuration loaded from environment variables."""

import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    """Centralized settings — all secrets come from .env, never hardcoded."""

    YANDEX_MAPS_API_KEY: str = os.getenv("YANDEX_MAPS_API_KEY", "")
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))
    DEBUG: bool = os.getenv("DEBUG", "true").lower() == "true"
    SIMULATION_TICK_INTERVAL_MS: int = int(os.getenv("SIMULATION_TICK_INTERVAL_MS", "2000"))
    DEFAULT_CITY: str = os.getenv("DEFAULT_CITY", "moscow")

    # Moscow map bounds for pollution grid
    GRID_LAT_MIN: float = 55.58
    GRID_LAT_MAX: float = 55.92
    GRID_LNG_MIN: float = 37.35
    GRID_LNG_MAX: float = 37.85
    GRID_ROWS: int = 10
    GRID_COLS: int = 10


settings = Settings()
