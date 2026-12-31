"""Rotas públicas somente-leitura para artigos teológicos."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.core.cache import SingleFlightCache
from app.core.errors import problem_response
from app.core.firestore_client import should_use_firestore
from app.core.vertical import DEFAULT_VERTICAL, Vertical
from app.modules.articles.repository import (
    ArticleRepository,
    FirestoreArticleRepository,
    InMemoryArticleRepository,
)
from app.modules.articles.schemas import ArticleDetail, ArticleListResponse
from app.modules.articles.use_cases import (
    ArticleQuery,
    GetArticleByIdOrSlug,
    ListPublishedArticles,
    SearchArticles,
)

CACHE_CONTROL_PUBLIC = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"

_default_repository = InMemoryArticleRepository()
_default_firestore_repository = FirestoreArticleRepository()
_default_cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.1)


def get_article_repository() -> ArticleRepository:
    """Provedor DI padrão do repositório de artigos."""
    if should_use_firestore():
        return _default_firestore_repository
    return _default_repository


def get_article_cache() -> SingleFlightCache:
    """Provedor DI padrão do cache Single-Flight de artigos."""
    return _default_cache


router = APIRouter(prefix="/articles", tags=["articles"])


@router.get("/", response_model=ArticleListResponse)
async def list_articles(
    response: Response,
    repository: Annotated[ArticleRepository, Depends(get_article_repository)],
    cache: Annotated[SingleFlightCache, Depends(get_article_cache)],
    limit: Annotated[int, Query(ge=1, le=100)] = 12,
    start_after_id: Annotated[str | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
    pillar: Annotated[str | None, Query()] = None,
    author: Annotated[str | None, Query()] = None,
    book: Annotated[str | None, Query()] = None,
    series_id: Annotated[str | None, Query()] = None,
    vertical: Annotated[Vertical, Query()] = DEFAULT_VERTICAL,
) -> ArticleListResponse:
    """Lista ou busca artigos publicados em projeção leve (sem content)."""
    query = ArticleQuery(
        limit=limit,
        start_after_id=start_after_id,
        q=q,
        pillar=pillar,
        author=author,
        book=book,
        series_id=series_id,
        vertical=vertical,
    )
    if q and q.strip():
        items = await SearchArticles(repository=repository, cache=cache).execute(query)
    else:
        items = await ListPublishedArticles(repository=repository, cache=cache).execute(query)
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    next_cursor = items[-1].id if len(items) == limit else None
    return ArticleListResponse(items=items, next_cursor=next_cursor, total=len(items))


@router.get("/{id_or_slug}", response_model=ArticleDetail)
async def get_article(
    id_or_slug: str,
    response: Response,
    repository: Annotated[ArticleRepository, Depends(get_article_repository)],
) -> ArticleDetail | Response:
    """Retorna os detalhes de um artigo publicado ou 404 RFC 9457."""
    article = await GetArticleByIdOrSlug(repository=repository).execute(id_or_slug)
    if article is None:
        return problem_response(
            status=404,
            title="Not Found",
            detail=f"Article '{id_or_slug}' not found.",
            type_uri="https://lamed148.com.br/problems/article-not-found",
        )
    response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
    return article
