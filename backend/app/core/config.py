"""Application settings and configuration management."""

from functools import lru_cache
from pathlib import Path
from typing import List, Optional, Union

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]
ENV_FILE_PATH = REPO_ROOT / ".env"


class Settings(BaseSettings):
    """NIRVYX application configuration settings."""

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # General & Application Info
    APPLICATION_NAME: str = "NIRVYX"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    LOG_LEVEL: str = "INFO"
    SECRET_KEY: str = "change-this-to-a-secure-random-secret-key-in-production"

    # Server Bindings
    BACKEND_HOST: str = "0.0.0.0"
    BACKEND_PORT: int = 8000

    # CORS
    ALLOWED_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # Database
    DATABASE_URL: Optional[str] = None
    TEST_DATABASE_URL: Optional[str] = None

    # Storage and Processing Limits
    STORAGE_DIR: str = "results"
    MAX_UPLOAD_MB: int = 200
    MAX_PIXELS: int = 25_000_000

    # Machine Learning Models
    MODEL_DEVICE: str = "cpu"
    FLOOD_PREDICTOR: str = "flood.predict"
    LANDSLIDE_PREDICTOR: str = "landslide.predict"
    FLOOD_CHECKPOINT_PATH: Optional[str] = None
    LANDSLIDE_CHECKPOINT_PATH: Optional[str] = None
    FLOOD_MODEL_VERSION: str = "v2"

    # Permanent Water Baseline (JRC Global Surface Water - Pekel et al. 2016)
    PERMANENT_WATER_OCCURRENCE_THRESHOLD: int = 80
    PERMANENT_WATER_DATA_DIR: str = "data/permanent_water"

    # Team Authentication & Authorization
    TEAM_API_KEY: str = "nirvyx-team-dev-secret-key-2026"

    # Copernicus Data Space Ecosystem (Sentinel Hub API)
    COPERNICUS_CLIENT_ID: Optional[str] = None
    COPERNICUS_CLIENT_SECRET: Optional[str] = None
    COPERNICUS_TOKEN_URL: str = (
        "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token"
    )
    COPERNICUS_SH_PROCESS_URL: str = "https://sh.dataspace.copernicus.eu/api/v1/process"
    COPERNICUS_SH_CATALOG_URL: str = (
        "https://sh.dataspace.copernicus.eu/api/v1/catalog/1.0.0/search"
    )
    COPERNICUS_DATA_CREDIT: str = (
        "Contains modified Copernicus Sentinel data [2026] processed by NIRVYX"
    )
    COPERNICUS_BACKSCATTER_VERIFIED: bool = False
    SATELLITE_AUTOMATION_ENABLED: bool = False

    # Official Information & Alerts (NDMA SACHET, staleness config)
    SACHET_RSS_URL: str = "https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml"
    SACHET_CACHE_TTL_SECONDS: int = 300
    SACHET_MAX_ITEMS: int = 40
    OBSERVATION_STALENESS_DAYS: int = 14
    HINDI_TRANSLATION_APPROVED: bool = False

    # Security & Rate Limiting
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_PUBLIC_RPM: int = 120
    RATE_LIMIT_MUTATION_RPM: int = 20

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def parse_allowed_origins(cls, value: Union[str, List[str]]) -> List[str]:
        """Parse comma-separated string into list of origins."""
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @property
    def max_upload_bytes(self) -> int:
        """Maximum upload size in bytes."""
        return self.MAX_UPLOAD_MB * 1024 * 1024

    @property
    def storage_path(self) -> Path:
        """Resolve storage path relative to repo root."""
        path = Path(self.STORAGE_DIR)
        if not path.is_absolute():
            return REPO_ROOT / path
        return path


@lru_cache()
def get_settings() -> Settings:
    """Return cached singleton settings instance."""
    return Settings()
