"""Protocolo e repositório in-memory dos documentos agregados da Home."""

import asyncio
from collections.abc import Mapping
from typing import Any, Protocol

from app.core.vertical import DEFAULT_VERTICAL, VALID_VERTICALS, Vertical
from app.modules.home.schemas import HomeStats, HomeSummaryMeta, HomeVideoSummary
from app.modules.teen_bases.schemas import AbracosKpis


def _validate_vertical(vertical: Vertical | str) -> Vertical:
    if vertical not in VALID_VERTICALS:
        raise ValueError(f"Vertical inválida: {vertical!r}. Esperado um de {VALID_VERTICALS}")
    return vertical  # type: ignore[return-value]


def _meta_doc_id(base_name: str, vertical: Vertical) -> str:
    resolved = _validate_vertical(vertical)
    return base_name if resolved == DEFAULT_VERTICAL else f"{base_name}_{resolved}"


class HomeRepository(Protocol):
    """Contrato de leitura dos documentos meta/* da Home."""

    async def get_home_summary_meta(self, vertical: Vertical = DEFAULT_VERTICAL) -> HomeSummaryMeta:
        """Lê meta/home_summary (ou meta/home_summary_{vertical}) (~4 KB)."""
        ...

    async def get_stats(self, vertical: Vertical = DEFAULT_VERTICAL) -> HomeStats:
        """Lê meta/stats (ou meta/stats_{vertical}) (~1 KB)."""
        ...

    async def get_abracos_kpis(self) -> AbracosKpis:
        """Lê meta/abracos_kpis (~2 KB, sem ranking)."""
        ...


class InMemoryHomeRepository:
    """Implementação in-memory de HomeRepository para testes e desenvolvimento."""

    def __init__(
        self,
        summary_meta: HomeSummaryMeta | None = None,
        stats: HomeStats | None = None,
        abracos_kpis: AbracosKpis | None = None,
        *,
        summary_by_vertical: Mapping[Vertical, HomeSummaryMeta] | None = None,
        stats_by_vertical: Mapping[Vertical, HomeStats] | None = None,
    ) -> None:
        self._summary_by_vertical: dict[Vertical, HomeSummaryMeta] = (
            dict(summary_by_vertical) if summary_by_vertical is not None else {}
        )
        if summary_meta is not None:
            self._summary_by_vertical.setdefault(DEFAULT_VERTICAL, summary_meta)
        self._summary_meta = self._summary_by_vertical.get(DEFAULT_VERTICAL, HomeSummaryMeta())

        self._stats_by_vertical: dict[Vertical, HomeStats] = (
            dict(stats_by_vertical) if stats_by_vertical is not None else {}
        )
        if stats is not None:
            self._stats_by_vertical.setdefault(DEFAULT_VERTICAL, stats)
        self._stats = self._stats_by_vertical.get(DEFAULT_VERTICAL, HomeStats())

        self._abracos_kpis = abracos_kpis or AbracosKpis()

    async def get_home_summary_meta(self, vertical: Vertical = DEFAULT_VERTICAL) -> HomeSummaryMeta:
        resolved = _validate_vertical(vertical)
        if resolved in self._summary_by_vertical:
            return self._summary_by_vertical[resolved]
        return self._summary_meta if resolved == DEFAULT_VERTICAL else HomeSummaryMeta()

    async def get_stats(self, vertical: Vertical = DEFAULT_VERTICAL) -> HomeStats:
        resolved = _validate_vertical(vertical)
        if resolved in self._stats_by_vertical:
            return self._stats_by_vertical[resolved]
        return self._stats if resolved == DEFAULT_VERTICAL else HomeStats()

    async def get_abracos_kpis(self) -> AbracosKpis:
        return self._abracos_kpis


class FirestoreHomeRepository:
    """Implementação Cloud Firestore (lamed-148) de HomeRepository (meta/*)."""

    def __init__(self, client: Any | None = None) -> None:
        self._client = client

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    def _get_meta_sync(self, doc_id: str) -> dict[str, Any]:
        snap = self._db().collection("meta").document(doc_id).get()
        return (snap.to_dict() or {}) if snap.exists else {}

    async def _build_home_summary_fallback(
        self,
        vertical: Vertical = DEFAULT_VERTICAL,
    ) -> HomeSummaryMeta:
        from app.modules.articles.repository import FirestoreArticleRepository
        from app.modules.bundles.repository import FirestoreBundleRepository
        from app.modules.videos.repositories import FirestoreVideoRepository

        resolved = _validate_vertical(vertical)
        db = self._db()
        bundles, articles, videos = await asyncio.gather(
            FirestoreBundleRepository(client=db).list_active_summaries(),
            FirestoreArticleRepository(client=db).list_published_index(),
            FirestoreVideoRepository(client=db).list_all(),
        )
        bundles = [b for b in bundles if b.vertical == resolved]
        articles = [a for a in articles if a.vertical == resolved]
        videos = [v for v in videos if v.is_active and v.vertical == resolved]
        ordered = sorted(videos, key=lambda v: v.published_at, reverse=True)
        latest_videos = [v for v in ordered if not v.is_short][:3] + [
            v for v in ordered if v.is_short
        ][:4]
        return HomeSummaryMeta(
            latest_bundle=bundles[0] if bundles else None,
            latest_articles=articles[:5],
            latest_videos=[HomeVideoSummary.model_validate(v.model_dump()) for v in latest_videos],
        )

    async def _build_stats_fallback(self, vertical: Vertical = DEFAULT_VERTICAL) -> HomeStats:
        from app.modules.articles.repository import FirestoreArticleRepository
        from app.modules.bundles.repository import FirestoreBundleRepository
        from app.modules.videos.repositories import FirestoreVideoRepository

        resolved = _validate_vertical(vertical)
        db = self._db()
        bundles, articles, videos = await asyncio.gather(
            FirestoreBundleRepository(client=db).list_active_summaries(),
            FirestoreArticleRepository(client=db).list_published_index(),
            FirestoreVideoRepository(client=db).list_all(),
        )
        bundles = [b for b in bundles if b.vertical == resolved]
        articles = [a for a in articles if a.vertical == resolved]
        videos = [v for v in videos if v.is_active and v.vertical == resolved]
        shorts_count = sum(1 for v in videos if getattr(v, "is_short", False))
        return HomeStats(
            total_articles=len(articles),
            total_bundles=len(bundles),
            total_videos=sum(1 for v in videos if not getattr(v, "is_short", False)),
            total_shorts=shorts_count,
        )

    async def _build_abracos_fallback(self) -> AbracosKpis:
        from app.modules.teen_bases.repository import (
            FirestoreTeenBasesRepository,
            compute_abracos_kpis,
        )

        repo = FirestoreTeenBasesRepository(client=self._db())
        bases = await repo.list_active_bases()
        return compute_abracos_kpis(bases)

    async def get_home_summary_meta(self, vertical: Vertical = DEFAULT_VERTICAL) -> HomeSummaryMeta:
        doc_id = _meta_doc_id("home_summary", vertical)
        data = await asyncio.to_thread(self._get_meta_sync, doc_id)
        if data:
            return HomeSummaryMeta.model_validate(data)
        return await self._build_home_summary_fallback(vertical=vertical)

    async def get_stats(self, vertical: Vertical = DEFAULT_VERTICAL) -> HomeStats:
        doc_id = _meta_doc_id("stats", vertical)
        data = await asyncio.to_thread(self._get_meta_sync, doc_id)
        if data:
            return HomeStats.model_validate(data)
        return await self._build_stats_fallback(vertical=vertical)

    async def get_abracos_kpis(self) -> AbracosKpis:
        data = await asyncio.to_thread(self._get_meta_sync, "abracos_kpis")
        if data:
            return AbracosKpis.model_validate(data)
        return await self._build_abracos_fallback()
