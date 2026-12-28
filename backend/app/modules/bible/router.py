"""Routers FastAPI do módulo Bíblico (``/bible``) e Trilhas de Estudo (``/study-trails``)."""

from typing import Annotated

from fastapi import APIRouter, Query, Response

from app.core.cache import SingleFlightCache
from app.core.errors import problem_response
from app.core.firestore_client import should_use_firestore
from app.core.vertical import DEFAULT_VERTICAL, Vertical
from app.modules.bible.domain import BibleNotFoundError, BibleValidationError
from app.modules.bible.repositories import (
    BibleRepository,
    FirestoreStudyTrailsRepository,
    InMemoryStudyTrailsRepository,
    StaticBibleRepository,
    StudyTrailsRepository,
)
from app.modules.bible.schemas import (
    BibleBooksResponse,
    BibleChapterResponse,
    BibleVerseResponse,
    StudyTrailsResponse,
)
from app.modules.bible.use_cases import (
    GetBibleChapter,
    GetBibleVerse,
    ListBibleBooks,
    ListStudyTrails,
)

CACHE_CONTROL_PUBLIC = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"


def _clean_opt_str(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


def _parse_chapter_param(raw: str) -> int:
    stripped = raw.strip()
    if not stripped:
        raise BibleValidationError("O parâmetro 'chapter' é obrigatório.")
    try:
        return int(stripped)
    except ValueError as exc:
        raise BibleValidationError(f"Capítulo inválido: '{raw}'.") from exc


def create_bible_router(
    repository: BibleRepository | None = None,
    cache: SingleFlightCache | None = None,
) -> APIRouter:
    """Cria o router ``/bible`` com repositório estático e cache injetáveis."""
    repo = repository or StaticBibleRepository()
    resolved_cache = cache or SingleFlightCache(default_ttl_seconds=3600.0, jitter_ratio=0.0)

    list_books_uc = ListBibleBooks(repository=repo, cache=resolved_cache)
    get_chapter_uc = GetBibleChapter(repository=repo, cache=resolved_cache)
    get_verse_uc = GetBibleVerse(repository=repo, cache=resolved_cache)

    bible_router = APIRouter(prefix="/bible", tags=["bible"])

    @bible_router.get("/books", response_model=BibleBooksResponse)
    async def list_books(response: Response) -> BibleBooksResponse:
        response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
        return await list_books_uc.execute()

    @bible_router.get("/chapter", response_model=BibleChapterResponse)
    async def get_chapter(
        response: Response,
        book: str = Query(default=""),
        chapter: str = Query(default=""),
        version: str = Query(default="blivre"),
    ) -> BibleChapterResponse | Response:
        try:
            chapter_num = _parse_chapter_param(chapter)
            result = await get_chapter_uc.execute(
                book=book,
                chapter=chapter_num,
                version=version,
            )
        except BibleValidationError as exc:
            return problem_response(
                status=422,
                title="Invalid Bible Reference",
                detail=str(exc),
                type_uri="https://lamed148.com.br/problems/invalid-bible-reference",
                instance="/bible/chapter",
            )
        except BibleNotFoundError as exc:
            return problem_response(
                status=404,
                title="Bible Chapter Not Loaded",
                detail=str(exc),
                type_uri="https://lamed148.com.br/problems/bible-chapter-not-found",
                instance="/bible/chapter",
            )
        response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
        return result

    @bible_router.get("/verse", response_model=BibleVerseResponse)
    async def get_verse(
        response: Response,
        book: str = Query(default=""),
        chapter: str = Query(default=""),
        verse: str = Query(default=""),
        version: str = Query(default="blivre"),
    ) -> BibleVerseResponse | Response:
        try:
            chapter_num = _parse_chapter_param(chapter)
            result = await get_verse_uc.execute(
                book=book,
                chapter=chapter_num,
                verse=verse,
                version=version,
            )
        except BibleValidationError as exc:
            return problem_response(
                status=422,
                title="Invalid Bible Reference",
                detail=str(exc),
                type_uri="https://lamed148.com.br/problems/invalid-bible-reference",
                instance="/bible/verse",
            )
        except BibleNotFoundError as exc:
            return problem_response(
                status=404,
                title="Bible Chapter Not Loaded",
                detail=str(exc),
                type_uri="https://lamed148.com.br/problems/bible-chapter-not-found",
                instance="/bible/verse",
            )
        response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
        return result

    return bible_router


def create_study_trails_router(
    repository: StudyTrailsRepository | None = None,
    cache: SingleFlightCache | None = None,
) -> APIRouter:
    """Cria o router ``/study-trails`` com repositório injetável."""
    repo: StudyTrailsRepository = repository or (
        FirestoreStudyTrailsRepository()
        if should_use_firestore()
        else InMemoryStudyTrailsRepository()
    )
    resolved_cache = cache or SingleFlightCache(default_ttl_seconds=60.0)
    list_trails_uc = ListStudyTrails(repository=repo, cache=resolved_cache)

    trails_router = APIRouter(prefix="/study-trails", tags=["study-trails"])

    @trails_router.get("/", response_model=StudyTrailsResponse)
    async def list_study_trails(
        response: Response,
        series_id: str | None = Query(default=None),
        pillar: str | None = Query(default=None),
        book: str | None = Query(default=None),
        vertical: Annotated[Vertical, Query()] = DEFAULT_VERTICAL,
    ) -> StudyTrailsResponse:
        response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
        return await list_trails_uc.execute(
            series_id=_clean_opt_str(series_id),
            pillar=_clean_opt_str(pillar),
            book=_clean_opt_str(book),
            vertical=vertical,
        )

    return trails_router


router = create_bible_router()
router_trails = create_study_trails_router()
