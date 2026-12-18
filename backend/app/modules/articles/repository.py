"""Protocolo e repositório in-memory de artigos."""

import asyncio
import logging
from collections.abc import Sequence
from datetime import UTC
from typing import Any, Protocol

from pydantic import ValidationError

from app.modules.articles.schemas import ArticleRecord, ArticleSummary

logger = logging.getLogger(__name__)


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


class FirestoreArticleRepository:
    """Implementação Cloud Firestore (lamed-148) de ArticleRepository."""

    def __init__(self, client: Any | None = None) -> None:
        self._client = client

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    def _load_active_sync(self) -> list[ArticleRecord]:
        docs = self._db().collection("articles").where("is_active", "==", True).stream()
        records: list[ArticleRecord] = []
        for doc in docs:
            data = doc.to_dict() or {}
            data.setdefault("id", doc.id)
            try:
                records.append(ArticleRecord.model_validate(data))
            except ValidationError:
                logger.warning("Skipping invalid article doc id=%s", doc.id)
        records.sort(key=_published_sort_key, reverse=True)
        return records

    async def list_published_index(self) -> list[ArticleSummary]:
        records = await asyncio.to_thread(self._load_active_sync)
        return [_to_summary(r) for r in records]

    def _get_sync(self, id_or_slug: str) -> ArticleRecord | None:
        db = self._db()
        snap = db.collection("articles").document(id_or_slug).get()
        if snap.exists:
            data = snap.to_dict() or {}
            data.setdefault("id", snap.id)
            record = ArticleRecord.model_validate(data)
            return record if record.is_active else None
        docs = db.collection("articles").where("slug", "==", id_or_slug).limit(1).stream()
        for doc in docs:
            data = doc.to_dict() or {}
            data.setdefault("id", doc.id)
            record = ArticleRecord.model_validate(data)
            return record if record.is_active else None
        return None

    async def get_by_id_or_slug(self, id_or_slug: str) -> ArticleRecord | None:
        cleaned = id_or_slug.strip()
        if not cleaned:
            return None
        return await asyncio.to_thread(self._get_sync, cleaned)
