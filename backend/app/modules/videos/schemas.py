"""Schemas Pydantic v2 do módulo de Vídeos e Shorts."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, computed_field, field_validator

from app.core.vertical import DEFAULT_VERTICAL, Vertical


class VideoItem(BaseModel):
    """Representação pública de um vídeo ou Short do canal @Lamed148."""

    model_config = ConfigDict(frozen=True)

    id: str = Field(..., min_length=1, description="YouTube Video ID")
    title: str = Field(..., min_length=1)
    is_short: bool = False
    is_active: bool = True
    published_at: datetime
    quarter_key: str | None = None
    playlist_title: str | None = None
    lesson_key: str | None = None
    description: str = ""
    vertical: Vertical = DEFAULT_VERTICAL

    @field_validator("vertical", mode="before")
    @classmethod
    def _default_missing_vertical(cls, v: Any) -> Any:
        if v is None or (isinstance(v, str) and not v.strip()):
            return DEFAULT_VERTICAL
        return v

    @computed_field  # type: ignore[prop-decorator]
    @property
    def thumbnail_url(self) -> str:
        """Thumbnail de alta resolução derivada do ID do YouTube."""
        return f"https://i.ytimg.com/vi/{self.id}/maxresdefault.jpg"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def fallback_thumbnail_url(self) -> str:
        """Thumbnail fallback ``sddefault.jpg`` derivada do ID do YouTube."""
        return f"https://i.ytimg.com/vi/{self.id}/sddefault.jpg"


class VideoListResponse(BaseModel):
    """Resposta paginada por cursor de vídeos e Shorts."""

    items: list[VideoItem]
    next_cursor: str | None = None
    available_quarters: list[str]
    total: int
