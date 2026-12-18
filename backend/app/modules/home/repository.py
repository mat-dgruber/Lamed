"""Protocolo e repositório in-memory dos documentos agregados da Home."""

import asyncio
from typing import Any, Protocol

from app.modules.home.schemas import HomeStats, HomeSummaryMeta, HomeVideoSummary
from app.modules.teen_bases.schemas import AbracosKpis


class HomeRepository(Protocol):
    """Contrato de leitura dos documentos meta/* da Home."""

    async def get_home_summary_meta(self) -> HomeSummaryMeta:
        """Lê meta/home_summary (~4 KB)."""
        ...

    async def get_stats(self) -> HomeStats:
        """Lê meta/stats (~1 KB)."""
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
    ) -> None:
        self._summary_meta = summary_meta or HomeSummaryMeta()
        self._stats = stats or HomeStats()
        self._abracos_kpis = abracos_kpis or AbracosKpis()

    async def get_home_summary_meta(self) -> HomeSummaryMeta:
        return self._summary_meta

    async def get_stats(self) -> HomeStats:
        return self._stats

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

    async def _build_home_summary_fallback(self) -> HomeSummaryMeta:
        from app.modules.articles.repository import FirestoreArticleRepository
        from app.modules.bundles.repository import FirestoreBundleRepository
        from app.modules.videos.repositories import FirestoreVideoRepository

        db = self._db()
        bundles, articles, videos = await asyncio.gather(
            FirestoreBundleRepository(client=db).list_active_summaries(),
            FirestoreArticleRepository(client=db).list_published_index(),
            FirestoreVideoRepository(client=db).list_all(),
        )
        ordered = sorted(videos, key=lambda v: v.published_at, reverse=True)
        latest_videos = [v for v in ordered if not v.is_short][:3] + [
            v for v in ordered if v.is_short
        ][:4]
        return HomeSummaryMeta(
            latest_bundle=bundles[0] if bundles else None,
            latest_articles=articles[:5],
            latest_videos=[HomeVideoSummary.model_validate(v.model_dump()) for v in latest_videos],
        )

    async def _build_stats_fallback(self) -> HomeStats:
        from app.modules.articles.repository import FirestoreArticleRepository
        from app.modules.bundles.repository import FirestoreBundleRepository
        from app.modules.videos.repositories import FirestoreVideoRepository

        db = self._db()
        bundles, articles, videos = await asyncio.gather(
            FirestoreBundleRepository(client=db).list_active_summaries(),
            FirestoreArticleRepository(client=db).list_published_index(),
            FirestoreVideoRepository(client=db).list_all(),
        )
        shorts_count = sum(1 for v in videos if getattr(v, "is_short", False))
        return HomeStats(
            total_articles=len(articles),
            total_bundles=len(bundles),
            total_videos=len(videos),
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

    async def get_home_summary_meta(self) -> HomeSummaryMeta:
        data = await asyncio.to_thread(self._get_meta_sync, "home_summary")
        if data:
            return HomeSummaryMeta.model_validate(data)
        return await self._build_home_summary_fallback()

    async def get_stats(self) -> HomeStats:
        data = await asyncio.to_thread(self._get_meta_sync, "stats")
        if data:
            return HomeStats.model_validate(data)
        return await self._build_stats_fallback()

    async def get_abracos_kpis(self) -> AbracosKpis:
        data = await asyncio.to_thread(self._get_meta_sync, "abracos_kpis")
        if data:
            return AbracosKpis.model_validate(data)
        return await self._build_abracos_fallback()
