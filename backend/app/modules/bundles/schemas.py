"""Schemas Pydantic v2 do módulo de bundles."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.vertical import DEFAULT_VERTICAL, Vertical


class BundleResource(BaseModel):
    """Recurso individual pertencente a um bundle semanal."""

    model_config = ConfigDict(extra="ignore")

    title: str
    type: str
    url: str
    preview_url: str | None = None
    file_name: str | None = None  # nome original do arquivo na pasta do Drive


class BundleSummary(BaseModel):
    """Projeção leve de bundle para listagens (sem article_content)."""

    model_config = ConfigDict(extra="ignore")

    id: str
    title: str
    description: str = ""
    week_number: int | None = None
    year: int | None = None
    quarter: int | None = None
    lesson_key: str | None = None
    author: str = ""
    video_id: str | None = None
    thumbnail_url: str | None = None
    zip_url: str | None = None
    resource_types: list[str] = Field(default_factory=list)
    resources_count: int = 0
    published_at: datetime | None = None
    vertical: Vertical = DEFAULT_VERTICAL

    @field_validator("vertical", mode="before")
    @classmethod
    def _default_missing_vertical(cls, v: Any) -> Any:
        if v is None or (isinstance(v, str) and not v.strip()):
            return DEFAULT_VERTICAL
        return v

    @field_validator("description", "author", mode="before")
    @classmethod
    def _none_to_empty_str(cls, v: Any) -> Any:
        return "" if v is None else v

    @field_validator("resource_types", mode="before")
    @classmethod
    def _none_to_empty_list(cls, v: Any) -> Any:
        return [] if v is None else v


class BundleDetail(BundleSummary):
    """Detalhe completo do bundle com conteúdo complementar e anexos."""

    article_content: str = ""
    article_url: str | None = None
    resources: list[BundleResource] = Field(default_factory=list)
    related_video_urls: list[str] = Field(default_factory=list)

    @field_validator("article_content", mode="before")
    @classmethod
    def _none_article_content_to_empty(cls, v: Any) -> Any:
        return "" if v is None else v

    @field_validator("resources", "related_video_urls", mode="before")
    @classmethod
    def _none_detail_lists_to_empty(cls, v: Any) -> Any:
        return [] if v is None else v


class BundleRecord(BundleDetail):
    """Registro interno persistido de bundle."""

    is_active: bool = True
    created_at: datetime | None = None
    updated_at: datetime | None = None


class BundleListResponse(BaseModel):
    """Envelope paginado de listagem pública de bundles."""

    items: list[BundleSummary] = Field(default_factory=list)
    next_cursor: str | None = None
    total: int = 0
