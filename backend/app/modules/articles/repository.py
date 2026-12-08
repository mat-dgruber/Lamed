"""Protocolo e repositório in-memory de artigos."""

from collections.abc import Sequence
from datetime import UTC
from typing import Protocol

from app.modules.articles.schemas import ArticleRecord, ArticleSummary


def _published_sort_key(record: ArticleRecord) -> tuple[float, str]:
    dt = record.published_at
    if dt is None:
        return (0.0, record.id)
    aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)
    return (aware.timestamp(), record.id)


def _to_summary(record: ArticleRecord) -> ArticleSummary:
    return ArticleSummary.model_validate(record, from_attributes=True)


class ArticleRepository(Protocol):
    """Contrato de leitura para artigos publicados."""

    async def list_published_index(self) -> list[ArticleSummary]:
        """Retorna projeções leves dos artigos ativos ordenados por publicação DESC."""
        ...

    async def get_by_id_or_slug(self, id_or_slug: str) -> ArticleRecord | None:
        """Busca artigo completo por ID ou slug."""
        ...


class InMemoryArticleRepository:
    """Implementação in-memory de ArticleRepository para testes e desenvolvimento."""

    def __init__(self, records: Sequence[ArticleRecord] = ()) -> None:
        self._records: list[ArticleRecord] = list(records)

    async def list_published_index(self) -> list[ArticleSummary]:
        active = [record for record in self._records if record.is_active]
        active.sort(key=_published_sort_key, reverse=True)
        return [_to_summary(record) for record in active]

    async def get_by_id_or_slug(self, id_or_slug: str) -> ArticleRecord | None:
        for record in self._records:
            if record.id == id_or_slug or (record.slug is not None and record.slug == id_or_slug):
                return record
        return None
