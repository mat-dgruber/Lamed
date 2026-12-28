"""Casos de uso de leitura e busca de artigos."""

import unicodedata
from dataclasses import dataclass

from app.core.cache import SingleFlightCache
from app.core.vertical import DEFAULT_VERTICAL, VALID_VERTICALS, Vertical
from app.modules.articles.repository import ArticleRepository
from app.modules.articles.schemas import ArticleDetail, ArticleSummary

ARTICLES_INDEX_CACHE_KEY = "articles:index"


def _validate_vertical(vertical: Vertical | str) -> Vertical:
    if vertical not in VALID_VERTICALS:
        raise ValueError(f"Vertical inválida: {vertical!r}. Esperado um de {VALID_VERTICALS}")
    return vertical  # type: ignore[return-value]


def _normalize_search(value: str) -> str:
    """Normaliza texto via NFKC + remoção de acentos + casefold para busca tolerante."""
    compat = unicodedata.normalize("NFKC", value)
    decomposed = unicodedata.normalize("NFKD", compat)
    stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
    return " ".join(stripped.casefold().split())


@dataclass(frozen=True)
class ArticleQuery:
    """Parâmetros de filtragem e paginação de artigos."""

    limit: int = 12
    start_after_id: str | None = None
    q: str | None = None
    pillar: str | None = None
    author: str | None = None
    book: str | None = None
    series_id: str | None = None
    vertical: Vertical = DEFAULT_VERTICAL


def _matches_filters(article: ArticleSummary, query: ArticleQuery) -> bool:
    if article.vertical != query.vertical:
        return False
    if query.pillar and article.pillar != query.pillar:
        return False
    if query.author and _normalize_search(article.author) != _normalize_search(query.author):
        return False
    if query.series_id and article.series_id != query.series_id:
        return False
    if query.book:
        target_book = _normalize_search(query.book)
        if not any(_normalize_search(book) == target_book for book in article.books):
            return False
    if query.q and query.q.strip():
        tokens = _normalize_search(query.q).split()
        haystack = _normalize_search(
            " ".join(
                filter(
                    None,
                    [
                        article.title,
                        article.subtitle,
                        article.summary,
                        article.author,
                        article.pillar,
                        article.slug,
                        article.series_id,
                        article.lesson_key,
                        *article.tags,
                        *article.books,
                    ],
                )
            )
        )
        if not all(token in haystack for token in tokens):
            return False
    return True


def _apply_cursor(items: list[ArticleSummary], start_after_id: str | None) -> list[ArticleSummary]:
    if not start_after_id:
        return items
    for idx, item in enumerate(items):
        if item.id == start_after_id:
            return items[idx + 1 :]
    return items


class ListPublishedArticles:
    """Lista artigos publicados com projeção leve e filtros estruturados."""

    def __init__(self, repository: ArticleRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self, query: ArticleQuery) -> list[ArticleSummary]:
        vertical = _validate_vertical(query.vertical)
        cache_key = f"{ARTICLES_INDEX_CACHE_KEY}:{vertical}"

        async def _load() -> list[ArticleSummary]:
            items = await self._repository.list_published_index()
            return [item for item in items if item.vertical == vertical]

        index = await self._cache.get_or_set(cache_key, _load)
        filtered = [item for item in index if _matches_filters(item, query)]
        sliced = _apply_cursor(filtered, query.start_after_id)
        return sliced[: query.limit]


class SearchArticles:
    """Busca artigos sobre o índice leve em cache Single-Flight (NFKC + casefold)."""

    def __init__(self, repository: ArticleRepository, cache: SingleFlightCache) -> None:
        self._list_use_case = ListPublishedArticles(repository=repository, cache=cache)

    async def execute(self, query: ArticleQuery) -> list[ArticleSummary]:
        return await self._list_use_case.execute(query)


class GetArticleByIdOrSlug:
    """Obtém detalhes completos de um artigo publicado por ID ou slug."""

    def __init__(self, repository: ArticleRepository) -> None:
        self._repository = repository

    async def execute(self, id_or_slug: str) -> ArticleDetail | None:
        record = await self._repository.get_by_id_or_slug(id_or_slug)
        if record is None or not record.is_active:
            return None
        return ArticleDetail.model_validate(record, from_attributes=True)
