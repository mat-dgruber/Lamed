"""Schemas Pydantic v2 do módulo de artigos."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ArticlePillar = Literal["exegese", "escola-sabatina", "teologia", "vida-crista"]


class ArticleSummary(BaseModel):
    """Projeção leve de artigo para listagens e índice de busca (sem content)."""

    model_config = ConfigDict(extra="ignore")

    id: str
    title: str
    subtitle: str | None = None
    summary: str = ""
    cover_image: str | None = None
    tags: list[str] = Field(default_factory=list)
    author: str = ""
    published_at: datetime | None = None
    slug: str | None = None
    reading_time_minutes: int | None = None
    pillar: ArticlePillar | None = None
    books: list[str] = Field(default_factory=list)
    series_id: str | None = None
    lesson_key: str | None = None


class ArticleDetail(ArticleSummary):
    """Detalhe completo do artigo publicado."""

    content: str = ""
    highlights: list[str] = Field(default_factory=list)


class ArticleRecord(ArticleDetail):
    """Registro interno persistido de artigo (inclui metadados de controle)."""

    is_active: bool = True
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ArticleListResponse(BaseModel):
    """Envelope paginado de listagem pública de artigos."""

    items: list[ArticleSummary] = Field(default_factory=list)
    next_cursor: str | None = None
    total: int = 0
