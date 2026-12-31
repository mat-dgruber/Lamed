"""Router FastAPI do módulo de Vídeos e Shorts (read-only público)."""

from typing import Annotated

from fastapi import APIRouter, Query, Response

from app.core.cache import SingleFlightCache
from app.core.errors import problem_response
from app.core.firestore_client import should_use_firestore
from app.core.vertical import DEFAULT_VERTICAL, Vertical
from app.modules.videos.repositories import (
    FirestoreVideoRepository,
    InMemoryVideoRepository,
    VideoRepository,
)
from app.modules.videos.schemas import VideoItem, VideoListResponse
from app.modules.videos.use_cases import GetVideoById, ListVideos, VideoNotFoundError

CACHE_CONTROL_PUBLIC = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"


def _clean_opt_str(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


def _parse_optional_bool(value: str | None) -> bool | None:
    if value is None:
        return None
    normalized = value.strip().casefold()
    if normalized == "":
        return None
    if normalized in {"true", "1", "yes", "sim"}:
        return True
    if normalized in {"false", "0", "no", "nao", "não"}:
        return False
    raise ValueError(f"Valor booleano inválido para 'is_short': {value!r}")


def create_videos_router(
    repository: VideoRepository | None = None,
    cache: SingleFlightCache | None = None,
) -> APIRouter:
    """Cria o router ``/videos`` com repositório e cache injetáveis."""
    repo: VideoRepository = repository or (
        FirestoreVideoRepository() if should_use_firestore() else InMemoryVideoRepository()
    )
    resolved_cache = cache or SingleFlightCache(default_ttl_seconds=60.0)
    list_videos_uc = ListVideos(repository=repo, cache=resolved_cache)
    get_video_uc = GetVideoById(repository=repo, cache=resolved_cache)

    videos_router = APIRouter(prefix="/videos", tags=["videos"])

    @videos_router.get(
        "/",
        response_model=VideoListResponse,
        response_model_exclude={"items": {"__all__": {"description"}}},
    )
    async def list_videos(
        response: Response,
        limit: int = Query(default=24, ge=1, le=100),
        start_after_id: str | None = Query(default=None),
        is_short: str | None = Query(default=None),
        quarter_key: str | None = Query(default=None),
        q: str | None = Query(default=None),
        vertical: Annotated[Vertical, Query()] = DEFAULT_VERTICAL,
    ) -> VideoListResponse | Response:
        try:
            parsed_is_short = _parse_optional_bool(is_short)
        except ValueError as exc:
            return problem_response(
                status=422,
                title="Unprocessable Content",
                detail=str(exc),
                type_uri="https://lamed148.com.br/problems/invalid-query-parameter",
                instance="/videos/",
            )
        response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
        return await list_videos_uc.execute(
            limit=limit,
            start_after_id=_clean_opt_str(start_after_id),
            is_short=parsed_is_short,
            quarter_key=_clean_opt_str(quarter_key),
            q=_clean_opt_str(q),
            vertical=vertical,
        )

    @videos_router.get(
        "/{video_id}", response_model=VideoItem, response_model_exclude={"description"}
    )
    async def get_video(video_id: str, response: Response) -> VideoItem | Response:
        try:
            video = await get_video_uc.execute(video_id)
        except VideoNotFoundError as exc:
            return problem_response(
                status=404,
                title="Video Not Found",
                detail=str(exc),
                type_uri="https://lamed148.com.br/problems/video-not-found",
                instance=f"/videos/{video_id}",
            )
        response.headers["Cache-Control"] = CACHE_CONTROL_PUBLIC
        return video

    return videos_router


router = create_videos_router()
