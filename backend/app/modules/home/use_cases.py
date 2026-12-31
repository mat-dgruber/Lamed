"""Caso de uso agregado da Home com Single-Flight e degradação graciosa."""

import asyncio

from app.core.cache import SingleFlightCache
from app.core.vertical import DEFAULT_VERTICAL, VALID_VERTICALS, Vertical
from app.modules.home.repository import HomeRepository
from app.modules.home.schemas import HomeStats, HomeSummaryMeta, HomeSummaryResponse
from app.modules.teen_bases.schemas import AbracosKpis

HOME_SUMMARY_CACHE_KEY = "home:summary"


class GetHomeSummary:
    """Combina meta/home_summary, meta/stats e meta/abracos_kpis sem top_bases."""

    def __init__(self, repository: HomeRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self, vertical: Vertical = DEFAULT_VERTICAL) -> HomeSummaryResponse:
        if vertical not in VALID_VERTICALS:
            raise ValueError(f"Vertical inválida: {vertical!r}. Esperado um de {VALID_VERTICALS}")
        cache_key = f"{HOME_SUMMARY_CACHE_KEY}:{vertical}"
        had_partial_failure = False

        async def _load() -> HomeSummaryResponse:
            nonlocal had_partial_failure
            summary_coro = (
                self._repository.get_home_summary_meta()
                if vertical == DEFAULT_VERTICAL
                else self._repository.get_home_summary_meta(vertical=vertical)
            )
            stats_coro = (
                self._repository.get_stats()
                if vertical == DEFAULT_VERTICAL
                else self._repository.get_stats(vertical=vertical)
            )
            summary_res, stats_res, kpis_res = await asyncio.gather(
                summary_coro,
                stats_coro,
                self._repository.get_abracos_kpis(),
                return_exceptions=True,
            )

            if isinstance(summary_res, BaseException):
                had_partial_failure = True
                summary_meta = HomeSummaryMeta()
            else:
                summary_meta = summary_res

            if isinstance(stats_res, BaseException):
                had_partial_failure = True
                stats = HomeStats()
            else:
                stats = stats_res

            if isinstance(kpis_res, BaseException):
                had_partial_failure = True
                kpis = AbracosKpis()
            else:
                kpis = kpis_res

            return HomeSummaryResponse(
                latest_bundle=summary_meta.latest_bundle,
                latest_articles=summary_meta.latest_articles[:5],
                latest_videos=summary_meta.latest_videos[:7],
                stats=stats,
                abracos_kpis=kpis,
                updated_at=summary_meta.updated_at or kpis.updated_at or stats.updated_at,
            )

        result = await self._cache.get_or_set(cache_key, _load)
        if had_partial_failure:
            self._cache.invalidate(cache_key)
        return result
