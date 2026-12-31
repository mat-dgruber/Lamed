"""Repositório e protocolo de dados para sitemap.xml e rss.xml."""

import asyncio
import logging
from dataclasses import dataclass, field, replace
from typing import Any, Protocol

from app.core.vertical import DEFAULT_VERTICAL, Vertical, normalize_vertical

logger = logging.getLogger(__name__)


def _resolve_doc_vertical(collection: str, doc_id: str, raw_vertical: Any) -> Vertical | None:
    try:
        return normalize_vertical(raw_vertical)
    except ValueError:
        logger.warning(
            "Skipping SEO %s doc id=%s with invalid vertical=%r",
            collection,
            doc_id,
            raw_vertical,
        )
        return None


@dataclass(frozen=True)
class SeoArticleEntry:
    id: str
    title: str
    summary: str
    published_at: str
    updated_at: str
    slug: str | None = None
    vertical: Vertical = DEFAULT_VERTICAL


@dataclass(frozen=True)
class SeoBundleEntry:
    id: str
    updated_at: str
    vertical: Vertical = DEFAULT_VERTICAL


class SeoDataRepository(Protocol):
    async def list_active_articles(self) -> list[SeoArticleEntry]: ...
    async def list_active_bundles(self) -> list[SeoBundleEntry]: ...


@dataclass
class InMemorySeoDataRepository:
    articles: list[SeoArticleEntry] = field(default_factory=list)
    bundles: list[SeoBundleEntry] = field(default_factory=list)

    async def list_active_articles(self) -> list[SeoArticleEntry]:
        return [replace(a, vertical=a.vertical or DEFAULT_VERTICAL) for a in self.articles]

    async def list_active_bundles(self) -> list[SeoBundleEntry]:
        return [replace(b, vertical=b.vertical or DEFAULT_VERTICAL) for b in self.bundles]


class FirestoreSeoDataRepository:
    """Implementação Cloud Firestore (lamed-148) de SeoDataRepository."""

    def __init__(self, client: Any | None = None) -> None:
        self._client = client

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    def _list_articles_sync(self) -> list[SeoArticleEntry]:
        docs = self._db().collection("articles").where("is_active", "==", True).stream()
        entries: list[SeoArticleEntry] = []
        for doc in docs:
            data = doc.to_dict() or {}
            vertical = _resolve_doc_vertical("article", doc.id, data.get("vertical"))
            if vertical is None:
                continue
            pub = str(data.get("published_at") or "")
            upd = str(data.get("updated_at") or pub)
            entries.append(
                SeoArticleEntry(
                    id=doc.id,
                    title=str(data.get("title") or ""),
                    summary=str(data.get("summary") or ""),
                    published_at=pub,
                    updated_at=upd,
                    slug=data.get("slug"),
                    vertical=vertical,
                )
            )
        return entries

    def _list_bundles_sync(self) -> list[SeoBundleEntry]:
        docs = self._db().collection("bundles").where("is_active", "==", True).stream()
        entries: list[SeoBundleEntry] = []
        for doc in docs:
            data = doc.to_dict() or {}
            vertical = _resolve_doc_vertical("bundle", doc.id, data.get("vertical"))
            if vertical is None:
                continue
            upd = str(data.get("updated_at") or data.get("published_at") or "")
            entries.append(
                SeoBundleEntry(
                    id=doc.id,
                    updated_at=upd,
                    vertical=vertical,
                )
            )
        return entries

    async def list_active_articles(self) -> list[SeoArticleEntry]:
        return await asyncio.to_thread(self._list_articles_sync)

    async def list_active_bundles(self) -> list[SeoBundleEntry]:
        return await asyncio.to_thread(self._list_bundles_sync)
