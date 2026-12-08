"""Regras de domínio puras para filtragem, ordenação e paginação de vídeos."""

import unicodedata
from collections.abc import Sequence

from app.modules.videos.schemas import VideoItem


def normalize_search_text(value: str) -> str:
    """Normaliza texto com NFKC e casefold para busca em memória."""
    return unicodedata.normalize("NFKC", value).casefold().strip()


def extract_available_quarters(videos: Sequence[VideoItem]) -> list[str]:
    """Retorna os ``quarter_key`` distintos de vídeos ativos em ordem decrescente."""
    quarters = {
        v.quarter_key.strip()
        for v in videos
        if v.is_active and v.quarter_key and v.quarter_key.strip()
    }
    return sorted(quarters, reverse=True)


def filter_and_paginate_videos(
    videos: Sequence[VideoItem],
    *,
    limit: int = 24,
    start_after_id: str | None = None,
    is_short: bool | None = None,
    quarter_key: str | None = None,
    q: str | None = None,
) -> tuple[list[VideoItem], str | None, int]:
    """Filtra vídeos ativos, ordena por publicação decrescente e pagina via cursor."""
    active = sorted(
        (v for v in videos if v.is_active),
        key=lambda v: (v.published_at, v.id),
        reverse=True,
    )

    if is_short is not None:
        active = [v for v in active if v.is_short is is_short]

    if quarter_key is not None:
        norm_quarter = normalize_search_text(quarter_key)
        active = [
            v
            for v in active
            if v.quarter_key is not None and normalize_search_text(v.quarter_key) == norm_quarter
        ]

    if q is not None:
        norm_q = normalize_search_text(q)
        active = [
            v
            for v in active
            if norm_q in normalize_search_text(v.title)
            or (v.playlist_title is not None and norm_q in normalize_search_text(v.playlist_title))
            or (v.lesson_key is not None and norm_q in normalize_search_text(v.lesson_key))
            or (v.quarter_key is not None and norm_q in normalize_search_text(v.quarter_key))
        ]

    total = len(active)
    start_index = 0
    if start_after_id is not None:
        cursor_idx = next((idx for idx, v in enumerate(active) if v.id == start_after_id), None)
        if cursor_idx is None:
            return [], None, total
        start_index = cursor_idx + 1

    page = active[start_index : start_index + limit]
    has_more = (start_index + len(page)) < len(active)
    next_cursor = page[-1].id if has_more and page else None
    return page, next_cursor, total
