"""Schemas Pydantic v2 do módulo de bundles."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class BundleResource(BaseModel):
    """Recurso individual pertencente a um bundle semanal."""

    model_config = ConfigDict(extra="ignore")

    title: str
    type: str
    url: str
    preview_url: str | None = None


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


class BundleDetail(BundleSummary):
    """Detalhe completo do bundle com conteúdo complementar e anexos."""

    article_content: str = ""
    article_url: str | None = None
    resources: list[BundleResource] = Field(default_factory=list)
    related_video_urls: list[str] = Field(default_factory=list)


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
