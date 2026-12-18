"""Casos de uso de leitura e filtragem de bundles."""

import unicodedata
from dataclasses import dataclass

from app.core.cache import SingleFlightCache
from app.modules.bundles.repository import BundleRepository
from app.modules.bundles.schemas import BundleDetail, BundleSummary

BUNDLES_INDEX_CACHE_KEY = "bundles:index"
BUNDLES_LATEST_CACHE_KEY = "bundles:latest"


def _normalize_search(value: str) -> str:
    compat = unicodedata.normalize("NFKC", value)
    decomposed = unicodedata.normalize("NFKD", compat)
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return " ".join(stripped.casefold().split())


@dataclass(frozen=True)
class BundleQuery:
    """Parâmetros de filtragem combinada de bundles."""

    limit: int = 12
    year: int | None = None
    quarter: int | None = None
    resource_type: str | None = None
    q: str | None = None


def _matches_filters(bundle: BundleSummary, query: BundleQuery) -> bool:
    if query.year is not None and bundle.year != query.year:
        return False
    if query.quarter is not None and bundle.quarter != query.quarter:
        return False
    if query.resource_type:
        target_type = _normalize_search(query.resource_type)
        if not any(_normalize_search(rt) == target_type for rt in bundle.resource_types):
            return False
    if query.q and query.q.strip():
        tokens = _normalize_search(query.q).split()
        haystack = _normalize_search(
            " ".join(
                filter(
                    None,
                    [
                        bundle.title,
                        bundle.description,
                        bundle.lesson_key,
                        bundle.author,
                        *bundle.resource_types,
                    ],
                )
            )
        )
        if not all(token in haystack for token in tokens):
            return False
    return True


class ListBundles:
    """Lista bundles ativos aplicando filtros combinados sobre cache Single-Flight."""

    def __init__(self, repository: BundleRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self, query: BundleQuery) -> list[BundleSummary]:
        summaries = await self._cache.get_or_set(
            BUNDLES_INDEX_CACHE_KEY,
            self._repository.list_active_summaries,
        )
        filtered = [item for item in summaries if _matches_filters(item, query)]
        return filtered[: query.limit]


class GetLatestBundle:
    """Obtém o bundle ativo mais recente em cache Single-Flight."""

    def __init__(self, repository: BundleRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self) -> BundleDetail | None:
        async def _load() -> BundleDetail | None:
            record = await self._repository.get_latest()
            if record is None or not record.is_active:
                return None
            return BundleDetail.model_validate(record, from_attributes=True)

        return await self._cache.get_or_set(BUNDLES_LATEST_CACHE_KEY, _load)


class GetBundleById:
    """Obtém os detalhes de um bundle ativo por ID."""

    def __init__(self, repository: BundleRepository) -> None:
        self._repository = repository

    async def execute(self, bundle_id: str) -> BundleDetail | None:
        record = await self._repository.get_by_id(bundle_id)
        if record is None or not record.is_active:
            return None
        return BundleDetail.model_validate(record, from_attributes=True)
