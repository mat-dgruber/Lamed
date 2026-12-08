"""Rota pública agregada da Home."""

from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.core.cache import SingleFlightCache
from app.modules.home.repository import HomeRepository, InMemoryHomeRepository
from app.modules.home.schemas import HomeSummaryResponse
from app.modules.home.use_cases import GetHomeSummary

CACHE_CONTROL_PUBLIC = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"

_default_repository = InMemoryHomeRepository()
_default_cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.1)


def get_home_repository() -> HomeRepository:
    """Provedor DI padrão do repositório agregado da Home."""
    return _default_repository


def get_home_cache() -> SingleFlightCache:
    """Provedor DI padrão do cache Single-Flight da Home."""
    return _default_cache


router = APIRouter(prefix="/home", tags=["home"])


@router.get("/summary", response_model=HomeSummaryResponse)
async def get_home_summary(
    response: Response,
    repository: Annotated[HomeRepository, Depends(get_home_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_home_cache)],
) -> HomeSummaryResponse:
    """Retorna o resumo agregado da Home combinando meta/* sem array top_bases."""
    summary = await GetHomeSummary(repository=repository, cache=cache).execute()
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    return summary
