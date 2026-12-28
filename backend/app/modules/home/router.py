"""Rota pública agregada da Home."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.core.cache import SingleFlightCache
from app.core.firestore_client import should_use_firestore
from app.core.vertical import DEFAULT_VERTICAL, Vertical
from app.modules.home.repository import (
    FirestoreHomeRepository,
    HomeRepository,
    InMemoryHomeRepository,
)
from app.modules.home.schemas import HomeSummaryResponse
from app.modules.home.use_cases import GetHomeSummary

CACHE_CONTROL_PUBLIC = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"

_default_repository = InMemoryHomeRepository()
_default_firestore_repository = FirestoreHomeRepository()
_default_cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.1)


def get_home_repository() -> HomeRepository:
    """Provedor DI padrão do repositório agregado da Home."""
    if should_use_firestore():
        return _default_firestore_repository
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
    vertical: Annotated[Vertical, Query()] = DEFAULT_VERTICAL,
) -> HomeSummaryResponse:
    """Retorna o resumo agregado da Home combinando meta/* sem array top_bases."""
    summary = await GetHomeSummary(repository=repository, cache=cache).execute(vertical=vertical)
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    return summary
