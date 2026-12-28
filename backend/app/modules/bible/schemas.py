"""Schemas Pydantic v2 do módulo Bíblico e Trilhas de Estudo."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.vertical import DEFAULT_VERTICAL, Vertical


class BibleBookInfo(BaseModel):
    """Metadados canônicos de um livro bíblico."""

    model_config = ConfigDict(frozen=True)

    order: int = Field(..., ge=1, le=66)
    name: str
    abbrev: str
    testament: Literal["AT", "NT"]
    chapter_count: int = Field(..., ge=1)
    aliases: tuple[str, ...] = Field(default=(), exclude=True)


class BibleBooksResponse(BaseModel):
    """Catálogo dos 66 livros bíblicos canônicos."""

    books: list[BibleBookInfo]
    total: int


class BibleVerseItem(BaseModel):
    """Versículo individual retornado pelo leitor bíblico."""

    model_config = ConfigDict(frozen=True)

    number: int = Field(..., ge=1)
    text: str


class BibleChapterResponse(BaseModel):
    """Resposta de capítulo bíblico completo."""

    book: str
    abbrev: str
    chapter: int
    version: str
    reference: str
    verses: list[BibleVerseItem]


class BibleVerseResponse(BaseModel):
    """Resposta de versículo único ou faixa de versículos."""

    book: str
    abbrev: str
    chapter: int
    verse: str
    reference: str
    version: str
    verses: list[BibleVerseItem]


class StudySourceArticle(BaseModel):
    """Projeção leve de artigo utilizada para agregar trilhas de estudo."""

    model_config = ConfigDict(frozen=True)

    id: str
    title: str
    slug: str | None = None
    pillar: str
    series_id: str | None = None
    series_title: str | None = None
    books: list[str] = Field(default_factory=list)
    lesson_key: str | None = None
    bundle_id: str | None = None
    reading_time_minutes: int = 5
    published_at: datetime
    is_active: bool = True
    vertical: Vertical = DEFAULT_VERTICAL

    @field_validator("vertical", mode="before")
    @classmethod
    def _default_missing_vertical(cls, v: Any) -> Any:
        if v is None or (isinstance(v, str) and not v.strip()):
            return DEFAULT_VERTICAL
        return v


class StudyTrailArticleRef(BaseModel):
    """Item de artigo dentro de uma trilha de estudo."""

    id: str
    title: str
    slug: str | None = None
    pillar: str
    books: list[str] = Field(default_factory=list)
    lesson_key: str | None = None
    bundle_id: str | None = None
    reading_time_minutes: int = 5


class StudyTrail(BaseModel):
    """Trilha de estudo agregada por série/pilar e livros bíblicos."""

    id: str
    series_id: str | None = None
    title: str
    pillar: str
    books: list[str] = Field(default_factory=list)
    lesson_keys: list[str] = Field(default_factory=list)
    article_count: int
    total_reading_minutes: int
    articles: list[StudyTrailArticleRef]


class StudyTrailsResponse(BaseModel):
    """Lista agregada de trilhas de estudo."""

    trails: list[StudyTrail]
    total_trails: int
    available_pillars: list[str]
    available_books: list[str]
