"""Configurações tipadas da aplicação via pydantic-settings."""

from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configurações globais do backend Lamed."""

    model_config = SettingsConfigDict(extra="ignore")

    env: Literal["development", "staging", "production"] = "development"
    trusted_proxy_count: int = Field(default=1, ge=0)
    allowed_origin: str = "https://lamed148.com.br"
    firebase_project_id: str = "lamed-148"
    storage_bucket: str = "lamed-148.firebasestorage.app"
    # Segredos: injetar via `op run` (nunca versionar).
    youtube_api_key: str = ""
    youtube_channel: str = "@Lamed148"
    youtube_channel_exploradores: str = "UCphTth3I6CuchoKcXHSkUNA"
    ga4_property_id: str = "495439954"
    ga4_measurement_id: str = "G-6XRD5FCRNY"
