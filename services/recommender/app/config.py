"""Configuration settings for the Hybrid Recommender Microservice."""

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    database_url: str = os.getenv(
        "DATABASE_URL",
        "postgresql://lms_user:lms_password@localhost:5432/lms_db",
    )
    port: int = int(os.getenv("PORT", "8000"))
    cors_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:4000").split(",")
        if origin.strip()
    )
    refresh_interval_minutes: int = int(os.getenv("REFRESH_INTERVAL_MINUTES", "30"))
    content_weight: float = float(os.getenv("HYBRID_CB_WEIGHT", "0.4"))
    collaborative_weight: float = float(os.getenv("HYBRID_CF_WEIGHT", "0.4"))
    popularity_weight: float = float(os.getenv("HYBRID_POP_WEIGHT", "0.2"))
    max_per_category: int = int(os.getenv("MAX_PER_CATEGORY", "2"))


settings = Settings()
