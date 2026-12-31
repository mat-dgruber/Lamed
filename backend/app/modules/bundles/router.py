"""Rotas públicas somente-leitura para bundles de materiais extras."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.core.cache import SingleFlightCache
from app.core.errors import problem_response
from app.core.firestore_client import should_use_firestore
from app.core.vertical import DEFAULT_VERTICAL, Vertical
from app.modules.bundles.repository import (
    BundleRepository,
    FirestoreBundleRepository,
    InMemoryBundleRepository,
)
from app.modules.bundles.schemas import BundleDetail, BundleListResponse
from app.modules.bundles.use_cases import (
    BundleQuery,
    GetBundleById,
    GetLatestBundle,
    ListBundles,
)

CACHE_CONTROL_PUBLIC = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"

_default_repository = InMemoryBundleRepository()
_default_firestore_repository = FirestoreBundleRepository()
_default_cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.1)


def get_bundle_repository() -> BundleRepository:
    """Provedor DI padrão do repositório de bundles."""
    if should_use_firestore():
        return _default_firestore_repository
    return _default_repository


def get_bundle_cache() -> SingleFlightCache:
    """Provedor DI padrão do cache Single-Flight de bundles."""
    return _default_cache


router = APIRouter(prefix="/bundles", tags=["bundles"])


@router.get("/", response_model=BundleListResponse)
async def list_bundles(
    response: Response,
    repository: Annotated[BundleRepository, Depends(get_bundle_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_bundle_cache)],
    limit: Annotated[int, Query(ge=1, le=100)] = 12,
    year: Annotated[int | None, Query(ge=2020, le=2100)] = None,
    quarter: Annotated[int | None, Query(ge=1, le=4)] = None,
    resource_type: Annotated[str | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
    vertical: Annotated[Vertical, Query()] = DEFAULT_VERTICAL,
) -> BundleListResponse:
    """Lista bundles ativos com filtros combinados sem retornar article_content."""
    query = BundleQuery(
        limit=limit,
        year=year,
        quarter=quarter,
        resource_type=resource_type,
        q=q,
        vertical=vertical,
    )
    items = await ListBundles(repository=repository, cache=cache).execute(query)
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    next_cursor = items[-1].id if len(items) == limit else None
    return BundleListResponse(items=items, next_cursor=next_cursor, total=len(items))


@router.get("/latest", response_model=BundleDetail)
async def get_latest_bundle(
    response: Response,
    repository: Annotated[BundleRepository, Depends(get_bundle_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_bundle_cache)],
    vertical: Annotated[Vertical, Query()] = DEFAULT_VERTICAL,
) -> BundleDetail | Response:
    """Retorna o bundle ativo mais recente ou 404 RFC 9457."""
    bundle = await GetLatestBundle(repository=repository, cache=cache).execute(vertical=vertical)
    if bundle is None:
        return problem_response(
            status=404,
            title="Not Found",
            detail="No active bundle available.",
            type_uri="https://lamed148.com.br/problems/bundle-not-found",
        )
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    return bundle


@router.get("/{bundle_id}", response_model=BundleDetail)
async def get_bundle(
    bundle_id: str,
    response: Response,
    repository: Annotated[BundleRepository, Depends(get_bundle_repository)],
) -> BundleDetail | Response:
    """Retorna detalhes completos de um bundle ativo ou 404 RFC 9457."""
    bundle = await GetBundleById(repository=repository).execute(bundle_id)
    if bundle is None:
        return problem_response(
            status=404,
            title="Not Found",
            detail=f"Bundle '{bundle_id}' not found.",
            type_uri="https://lamed148.com.br/problems/bundle-not-found",
        )
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    return bundle
