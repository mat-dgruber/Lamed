"""Rotas públicas somente-leitura para KPIs e ranking de bases teen."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.core.cache import SingleFlightCache
from app.modules.teen_bases.repository import (
    InMemoryTeenBasesRepository,
    TeenBasesReadRepository,
)
from app.modules.teen_bases.schemas import AbracosKpis, TeenBasePublic
from app.modules.teen_bases.use_cases import (
    GetAbracosKpis,
    ListTeenBasesRanking,
    TeenBasesRankingQuery,
)

CACHE_CONTROL_PUBLIC = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"

_default_repository = InMemoryTeenBasesRepository()
_default_cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.1)


def get_teen_bases_repository() -> TeenBasesReadRepository:
    """Provedor DI padrão do repositório de bases teen."""
    return _default_repository


def get_teen_bases_cache() -> SingleFlightCache:
    """Provedor DI padrão do cache Single-Flight de bases teen."""
    return _default_cache


router = APIRouter(prefix="/teen-bases", tags=["teen-bases"])


@router.get("/kpis", response_model=AbracosKpis)
async def get_kpis(
    response: Response,
    repository: Annotated[TeenBasesReadRepository, Depends(get_teen_bases_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
) -> AbracosKpis:
    """Retorna meta/abracos_kpis (~2 KB, sem ranking)."""
    result = await GetAbracosKpis(repository=repository, cache=cache).execute()
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    return result


@router.get("/ranking", response_model=list[TeenBasePublic])
async def get_ranking(
    response: Response,
    repository: Annotated[TeenBasesReadRepository, Depends(get_teen_bases_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_teen_bases_cache)],
    uf: Annotated[str | None, Query()] = None,
    country: Annotated[str | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> list[TeenBasePublic]:
    """Lista ranking pesquisável de bases teen ativas (zero PII)."""
    query = TeenBasesRankingQuery(uf=uf, country=country, q=q, limit=limit)
    items = await ListTeenBasesRanking(repository=repository, cache=cache).execute(query)
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    return items
