"""Use Cases do módulo Bíblico e Trilhas de Estudo."""

from app.core.cache import SingleFlightCache
from app.core.vertical import DEFAULT_VERTICAL, VALID_VERTICALS, Vertical
from app.modules.bible.domain import (
    BibleNotFoundError,
    BibleValidationError,
    aggregate_study_trails,
    parse_verse_spec,
    resolve_book,
    validate_chapter_number,
    validate_version,
)
from app.modules.bible.repositories import BibleRepository, StudyTrailsRepository
from app.modules.bible.schemas import (
    BibleBooksResponse,
    BibleChapterResponse,
    BibleVerseResponse,
    StudyTrailsResponse,
)


class ListBibleBooks:
    """Lista os 66 livros bíblicos canônicos com cache Single-Flight."""

    def __init__(self, repository: BibleRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self) -> BibleBooksResponse:
        """Retorna todos os 66 livros canônicos."""

        async def _load() -> BibleBooksResponse:
            books = list(await self._repository.list_books())
            return BibleBooksResponse(books=books, total=len(books))

        return await self._cache.get_or_set("bible:books", _load)


class GetBibleChapter:
    """Obtém um capítulo bíblico completo do dataset estático."""

    def __init__(self, repository: BibleRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(
        self,
        *,
        book: str,
        chapter: int,
        version: str = "blivre",
    ) -> BibleChapterResponse:
        """Valida livro/capítulo/versão e retorna os versículos do capítulo."""
        resolved_version = validate_version(version)
        books = await self._repository.list_books()
        resolved_book = resolve_book(book, books)
        validated_chapter = validate_chapter_number(chapter, resolved_book)

        cache_key = f"bible:chapter:{resolved_version}:{resolved_book.abbrev}:{validated_chapter}"

        async def _load() -> BibleChapterResponse | None:
            verses = await self._repository.get_chapter_verses(
                resolved_book.abbrev,
                validated_chapter,
            )
            if verses is None:
                return None
            return BibleChapterResponse(
                book=resolved_book.name,
                abbrev=resolved_book.abbrev,
                chapter=validated_chapter,
                version=resolved_version,
                reference=f"{resolved_book.name} {validated_chapter}",
                verses=list(verses),
            )

        result = await self._cache.get_or_set(cache_key, _load)
        if result is None:
            raise BibleNotFoundError(
                f"Capítulo {resolved_book.name} {validated_chapter} ainda não carregado no dataset."
            )
        return result


class GetBibleVerse:
    """Obtém um versículo ou faixa de versículos do dataset estático."""

    def __init__(self, repository: BibleRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(
        self,
        *,
        book: str,
        chapter: int,
        verse: str,
        version: str = "blivre",
    ) -> BibleVerseResponse:
        """Valida referência e retorna o versículo ou faixa solicitada."""
        resolved_version = validate_version(version)
        books = await self._repository.list_books()
        resolved_book = resolve_book(book, books)
        validated_chapter = validate_chapter_number(chapter, resolved_book)
        start_v, end_v = parse_verse_spec(verse)

        chapter_key = f"bible:chapter:{resolved_version}:{resolved_book.abbrev}:{validated_chapter}"

        async def _load_chapter() -> BibleChapterResponse | None:
            verses = await self._repository.get_chapter_verses(
                resolved_book.abbrev,
                validated_chapter,
            )
            if verses is None:
                return None
            return BibleChapterResponse(
                book=resolved_book.name,
                abbrev=resolved_book.abbrev,
                chapter=validated_chapter,
                version=resolved_version,
                reference=f"{resolved_book.name} {validated_chapter}",
                verses=list(verses),
            )

        chapter_data = await self._cache.get_or_set(chapter_key, _load_chapter)
        if chapter_data is None:
            raise BibleNotFoundError(
                f"Capítulo {resolved_book.name} {validated_chapter} ainda não carregado no dataset."
            )

        max_verse = chapter_data.verses[-1].number if chapter_data.verses else 0
        if end_v > max_verse:
            raise BibleValidationError(
                f"Versículo '{verse}' fora dos limites de {resolved_book.name} "
                f"{validated_chapter} (1-{max_verse})."
            )

        selected = [v for v in chapter_data.verses if start_v <= v.number <= end_v]
        verse_label = f"{start_v}" if start_v == end_v else f"{start_v}-{end_v}"
        return BibleVerseResponse(
            book=resolved_book.name,
            abbrev=resolved_book.abbrev,
            chapter=validated_chapter,
            verse=verse_label,
            reference=f"{resolved_book.name} {validated_chapter}:{verse_label}",
            version=resolved_version,
            verses=selected,
        )


class ListStudyTrails:
    """Agrega artigos em trilhas de estudo por ``series_id``, ``pillar`` e ``books[]``."""

    def __init__(self, repository: StudyTrailsRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(
        self,
        *,
        series_id: str | None = None,
        pillar: str | None = None,
        book: str | None = None,
        vertical: Vertical = DEFAULT_VERTICAL,
    ) -> StudyTrailsResponse:
        """Executa agregação de trilhas com cache Single-Flight."""
        if vertical not in VALID_VERTICALS:
            raise ValueError(f"Vertical inválida: {vertical!r}. Esperado um de {VALID_VERTICALS}")
        cache_key = (
            f"study_trails:list:series={series_id or ''}:pillar={pillar or ''}:"
            f"book={book or ''}:{vertical}"
        )

        async def _load() -> StudyTrailsResponse:
            articles = await self._repository.list_study_articles()
            vertical_articles = [a for a in articles if a.vertical == vertical]
            return aggregate_study_trails(
                vertical_articles,
                series_id=series_id,
                pillar=pillar,
                book=book,
            )

        return await self._cache.get_or_set(cache_key, _load)
