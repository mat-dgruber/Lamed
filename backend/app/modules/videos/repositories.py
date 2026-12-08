"""Repositórios do módulo de Vídeos (Protocol + implementação in-memory)."""

from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Protocol

from app.modules.videos.schemas import VideoItem


class VideoRepository(Protocol):
    """Contrato de leitura do catálogo de vídeos."""

    async def list_all(self) -> list[VideoItem]:
        """Retorna todos os registros de vídeo cadastrados."""
        ...

    async def get_by_id(self, video_id: str) -> VideoItem | None:
        """Retorna um vídeo pelo seu ID do YouTube ou ``None``."""
        ...


def _default_seed_videos() -> list[VideoItem]:
    return [
        VideoItem(
            id="lmd2026q4l01",
            title="Lição 01 — No Princípio: Gênesis 1 e a Criação",
            is_short=False,
            is_active=True,
            published_at=datetime(2026, 10, 4, 10, 0, tzinfo=UTC),
            quarter_key="2026-Q4",
            playlist_title="Escola Sabatina 2026 Q4",
            lesson_key="2026-Q4-L01",
        ),
        VideoItem(
            id="lmd2026q4s01",
            title="Short: João 3:16 — O Amor que Transforma",
            is_short=True,
            is_active=True,
            published_at=datetime(2026, 10, 3, 18, 0, tzinfo=UTC),
            quarter_key="2026-Q4",
            playlist_title="Shorts Lamed 2026 Q4",
            lesson_key="2026-Q4-L01",
        ),
        VideoItem(
            id="lmd2026q3l05",
            title="Lição 05 — Daniel 6: Fidelidade na Cova dos Leões",
            is_short=False,
            is_active=True,
            published_at=datetime(2026, 8, 2, 10, 0, tzinfo=UTC),
            quarter_key="2026-Q3",
            playlist_title="Escola Sabatina 2026 Q3",
            lesson_key="2026-Q3-L05",
        ),
        VideoItem(
            id="lmd2026q3s02",
            title="Short: Salmos 23 — O Senhor é o Meu Pastor",
            is_short=True,
            is_active=True,
            published_at=datetime(2026, 7, 25, 18, 0, tzinfo=UTC),
            quarter_key="2026-Q3",
            playlist_title="Shorts Lamed 2026 Q3",
            lesson_key=None,
        ),
        VideoItem(
            id="lmd2026q2l09",
            title="Marcos 5 — Autoridade Sobre a Tempestade e o Medo",
            is_short=False,
            is_active=True,
            published_at=datetime(2026, 5, 30, 10, 0, tzinfo=UTC),
            quarter_key="2026-Q2",
            playlist_title="Escola Sabatina 2026 Q2",
            lesson_key="2026-Q2-L09",
        ),
    ]


class InMemoryVideoRepository:
    """Implementação in-memory determinística do catálogo de vídeos."""

    def __init__(self, items: Sequence[VideoItem] | None = None) -> None:
        source = _default_seed_videos() if items is None else list(items)
        self._items: dict[str, VideoItem] = {item.id: item for item in source}

    async def list_all(self) -> list[VideoItem]:
        """Lista todos os vídeos armazenados em memória."""
        return list(self._items.values())

    async def get_by_id(self, video_id: str) -> VideoItem | None:
        """Busca vídeo por ID em memória."""
        return self._items.get(video_id)
