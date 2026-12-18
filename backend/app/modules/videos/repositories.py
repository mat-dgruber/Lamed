"""Repositórios do módulo de Vídeos (Protocol + implementação in-memory)."""

import asyncio
import logging
from collections.abc import Sequence
from datetime import UTC, datetime
from typing import Any, Protocol

from pydantic import ValidationError

from app.modules.videos.schemas import VideoItem

logger = logging.getLogger(__name__)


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


class FirestoreVideoRepository:
    """Implementação Cloud Firestore (lamed-148) de VideoRepository."""

    def __init__(self, client: Any | None = None) -> None:
        self._client = client

    def _db(self) -> Any:
        if self._client is None:
            from app.core.firestore_client import get_firestore_client

            self._client = get_firestore_client()
        return self._client

    def _list_all_sync(self) -> list[VideoItem]:
        docs = self._db().collection("videos").stream()
        items: list[VideoItem] = []
        for doc in docs:
            data = doc.to_dict() or {}
            data.setdefault("id", doc.id)
            try:
                items.append(VideoItem.model_validate(data))
            except ValidationError:
                logger.warning("Skipping invalid video doc id=%s", doc.id)
        return items

    async def list_all(self) -> list[VideoItem]:
        return await asyncio.to_thread(self._list_all_sync)

    def _get_sync(self, video_id: str) -> VideoItem | None:
        snap = self._db().collection("videos").document(video_id).get()
        if not snap.exists:
            return None
        data = snap.to_dict() or {}
        data.setdefault("id", snap.id)
        return VideoItem.model_validate(data)

    async def get_by_id(self, video_id: str) -> VideoItem | None:
        return await asyncio.to_thread(self._get_sync, video_id)
