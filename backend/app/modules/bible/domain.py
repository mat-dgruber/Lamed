"""Regras de domínio para resolução de referências bíblicas e trilhas de estudo."""

import unicodedata
from collections import defaultdict
from collections.abc import Sequence

from app.modules.bible.schemas import (
    BibleBookInfo,
    StudySourceArticle,
    StudyTrail,
    StudyTrailArticleRef,
    StudyTrailsResponse,
)


class BibleValidationError(Exception):
    """Erro de validação de referência bíblica ou versão (HTTP 422)."""


class BibleNotFoundError(Exception):
    """Capítulo válido no cânon porém ainda ausente no dataset estático (HTTP 404)."""


def _strip_accents(value: str) -> str:
    nfkd = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def _normalize_compact(value: str) -> str:
    return "".join(_strip_accents(value).casefold().split())


def validate_version(version: str | None) -> str:
    """Valida a versão bíblica permitida (domínio público BLIVRE)."""
    if version is None or not version.strip():
        return "blivre"
    normalized = version.strip().casefold()
    if normalized != "blivre":
        raise BibleValidationError(
            f"Versão bíblica não suportada: '{version}'. Versão disponível: 'blivre'."
        )
    return "blivre"


def resolve_book(raw_book: str, books: Sequence[BibleBookInfo]) -> BibleBookInfo:
    """Resolve nome ou abreviação PT-BR (ex.: 'Jo', 'Jó', 'Mc') para um dos 66 livros."""
    cleaned = raw_book.strip()
    if not cleaned:
        raise BibleValidationError("O parâmetro 'book' é obrigatório.")

    exact_fold = cleaned.casefold()
    for book in books:
        if book.abbrev.casefold() == exact_fold or book.name.casefold() == exact_fold:
            return book

    compact = _normalize_compact(cleaned)
    for book in books:
        if _normalize_compact(book.name) == compact:
            return book
        if any(_normalize_compact(alias) == compact for alias in book.aliases):
            return book
        if _normalize_compact(book.abbrev) == compact:
            return book

    raise BibleValidationError(f"Livro bíblico inválido: '{raw_book}'.")


def validate_chapter_number(chapter: int, book: BibleBookInfo) -> int:
    """Valida se o capítulo pertence aos limites canônicos do livro."""
    if chapter < 1 or chapter > book.chapter_count:
        raise BibleValidationError(
            f"Capítulo {chapter} inválido para {book.name} (1-{book.chapter_count})."
        )
    return chapter


def parse_verse_spec(raw_verse: str) -> tuple[int, int]:
    """Interpreta versículo único ('16') ou faixa ('1-5') retornando (início, fim)."""
    cleaned = raw_verse.strip()
    if not cleaned:
        raise BibleValidationError("O parâmetro 'verse' é obrigatório.")

    parts = [part.strip() for part in cleaned.split("-")]
    if len(parts) > 2 or any(not part.isdigit() for part in parts):
        raise BibleValidationError(
            f"Formato de versículo inválido: '{raw_verse}'. Use '16' ou '1-5'."
        )

    start = int(parts[0])
    end = int(parts[1]) if len(parts) == 2 else start
    if start < 1 or end < start:
        raise BibleValidationError(
            f"Faixa de versículos inválida: '{raw_verse}'."
        )
    return start, end


def _dedupe_preserve_order(items: Sequence[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        stripped = item.strip()
        if stripped and stripped not in seen:
            seen.add(stripped)
            result.append(stripped)
    return result


def aggregate_study_trails(
    articles: Sequence[StudySourceArticle],
    *,
    series_id: str | None = None,
    pillar: str | None = None,
    book: str | None = None,
) -> StudyTrailsResponse:
    """Agrega artigos ativos em trilhas de estudo por ``series_id``, ``pillar`` e ``books[]``."""
    active = [article for article in articles if article.is_active]
    grouped: dict[str, list[StudySourceArticle]] = defaultdict(list)
    for article in active:
        group_key = (
            f"series:{article.series_id}"
            if article.series_id
            else f"pillar:{article.pillar}"
        )
        grouped[group_key].append(article)

    all_trails: list[StudyTrail] = []
    for group_key, group_articles in grouped.items():
        ordered = sorted(group_articles, key=lambda a: (a.published_at, a.id))
        first = ordered[0]
        trail_id = first.series_id if first.series_id else group_key.replace(":", "-")
        title = first.series_title or f"Trilha: {first.pillar}"

        books = _dedupe_preserve_order([b for a in ordered for b in a.books])
        lesson_keys = _dedupe_preserve_order(
            [a.lesson_key for a in ordered if a.lesson_key is not None]
        )
        article_refs = [
            StudyTrailArticleRef(
                id=a.id,
                title=a.title,
                slug=a.slug,
                pillar=a.pillar,
                books=list(a.books),
                lesson_key=a.lesson_key,
                bundle_id=a.bundle_id,
                reading_time_minutes=a.reading_time_minutes,
            )
            for a in ordered
        ]
        all_trails.append(
            StudyTrail(
                id=trail_id,
                series_id=first.series_id,
                title=title,
                pillar=first.pillar,
                books=books,
                lesson_keys=lesson_keys,
                article_count=len(ordered),
                total_reading_minutes=sum(a.reading_time_minutes for a in ordered),
                articles=article_refs,
            )
        )

    all_trails.sort(key=lambda t: (t.series_id is None, t.title.casefold()))

    available_pillars = _dedupe_preserve_order([t.pillar for t in all_trails])
    available_books = _dedupe_preserve_order([b for t in all_trails for b in t.books])

    filtered = all_trails
    if series_id is not None:
        norm_series = series_id.strip().casefold()
        filtered = [
            t for t in filtered if t.series_id is not None and t.series_id.casefold() == norm_series
        ]
    if pillar is not None:
        norm_pillar = pillar.strip().casefold()
        filtered = [t for t in filtered if t.pillar.casefold() == norm_pillar]
    if book is not None:
        norm_book = _normalize_compact(book)
        filtered = [
            t for t in filtered if any(_normalize_compact(b) == norm_book for b in t.books)
        ]

    return StudyTrailsResponse(
        trails=filtered,
        total_trails=len(filtered),
        available_pillars=available_pillars,
        available_books=available_books,
    )
