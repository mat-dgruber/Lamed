"""Casos de uso de leitura de KPIs e ranking de bases teen."""

from dataclasses import dataclass

from app.core.cache import SingleFlightCache
from app.modules.teen_bases.normalization import normalize_text
from app.modules.teen_bases.repository import TeenBasesReadRepository
from app.modules.teen_bases.schemas import AbracosKpis, TeenBasePublic

TEENS_KPIS_CACHE_KEY = "teen_bases:kpis"
TEENS_RANKING_CACHE_KEY = "teen_bases:ranking"


@dataclass(frozen=True)
class TeenBasesRankingQuery:
    """Parâmetros de filtragem do ranking de bases teen."""

    uf: str | None = None
    country: str | None = None
    q: str | None = None
    limit: int = 100


def _matches_ranking_filters(base: TeenBasePublic, query: TeenBasesRankingQuery) -> bool:
    if query.uf and (base.state_code or "").strip().upper() != query.uf.strip().upper():
        return False
    if query.country and base.country_code.strip().upper() != query.country.strip().upper():
        return False
    if query.q and query.q.strip():
        tokens = normalize_text(query.q).split()
        haystack = normalize_text(
            " ".join(
                filter(
                    None,
                    [
                        base.name,
                        base.church_or_district,
                        base.city,
                        base.state_code,
                        base.country_code,
                        base.normalized_key,
                    ],
                )
            )
        )
        if not all(token in haystack for token in tokens):
            return False
    return True


class GetAbracosKpis:
    """Lê KPIs agregados (meta/abracos_kpis) com cache Single-Flight."""

    def __init__(self, repository: TeenBasesReadRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self) -> AbracosKpis:
        return await self._cache.get_or_set(
            TEENS_KPIS_CACHE_KEY,
            self._repository.get_kpis,
        )


class ListTeenBasesRanking:
    """Lista ranking de bases teen ativas sobre cache Single-Flight sem PII."""

    def __init__(self, repository: TeenBasesReadRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self, query: TeenBasesRankingQuery) -> list[TeenBasePublic]:
        bases = await self._cache.get_or_set(
            TEENS_RANKING_CACHE_KEY,
            self._repository.list_active_bases,
        )
        filtered = [base for base in bases if _matches_ranking_filters(base, query)]
        return filtered[: query.limit]
