"""Use Cases do módulo de Vídeos e Shorts."""

from app.core.cache import SingleFlightCache
from app.core.vertical import DEFAULT_VERTICAL, VALID_VERTICALS, Vertical
from app.modules.videos.domain import (
    extract_available_quarters,
    filter_and_paginate_videos,
)
from app.modules.videos.repositories import VideoRepository
from app.modules.videos.schemas import VideoItem, VideoListResponse


class VideoNotFoundError(Exception):
    """Lançada quando o vídeo não existe ou está inativo para o público."""

    def __init__(self, video_id: str) -> None:
        self.video_id = video_id
        super().__init__(f"Vídeo '{video_id}' não encontrado.")


class ListVideos:
    """Lista vídeos ativos com filtros, busca e paginação por cursor via SingleFlightCache."""

    def __init__(self, repository: VideoRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(
        self,
        *,
        limit: int = 24,
        start_after_id: str | None = None,
        is_short: bool | None = None,
        quarter_key: str | None = None,
        q: str | None = None,
        vertical: Vertical = DEFAULT_VERTICAL,
    ) -> VideoListResponse:
        """Executa a consulta paginada de vídeos com deduplicação single-flight."""
        if vertical not in VALID_VERTICALS:
            raise ValueError(f"Vertical inválida: {vertical!r}. Esperado um de {VALID_VERTICALS}")
        cache_key = (
            f"videos:list:limit={limit}:after={start_after_id or ''}:"
            f"short={is_short}:quarter={quarter_key or ''}:q={q or ''}:{vertical}"
        )

        async def _load() -> VideoListResponse:
            all_videos = await self._repository.list_all()
            vertical_videos = [v for v in all_videos if v.vertical == vertical]
            quarters = extract_available_quarters(vertical_videos)
            page, next_cursor, total = filter_and_paginate_videos(
                vertical_videos,
                limit=limit,
                start_after_id=start_after_id,
                is_short=is_short,
                quarter_key=quarter_key,
                q=q,
            )
            return VideoListResponse(
                items=page,
                next_cursor=next_cursor,
                available_quarters=quarters,
                total=total,
            )

        return await self._cache.get_or_set(cache_key, _load)


class GetVideoById:
    """Obtém um vídeo ativo pelo YouTube ID via SingleFlightCache."""

    def __init__(self, repository: VideoRepository, cache: SingleFlightCache) -> None:
        self._repository = repository
        self._cache = cache

    async def execute(self, video_id: str) -> VideoItem:
        """Retorna o vídeo ativo ou lança ``VideoNotFoundError``."""
        cache_key = f"videos:detail:{video_id}"

        async def _load() -> VideoItem | None:
            return await self._repository.get_by_id(video_id)

        video = await self._cache.get_or_set(cache_key, _load)
        if video is None or not video.is_active:
            raise VideoNotFoundError(video_id)
        return video
