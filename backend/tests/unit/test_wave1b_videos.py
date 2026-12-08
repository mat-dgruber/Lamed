"""Testes unitários AAA do módulo videos (Onda 1B — TDD)."""

from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.modules.videos.repositories import InMemoryVideoRepository
from app.modules.videos.router import create_videos_router
from app.modules.videos.schemas import VideoItem

EXPECTED_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"


def _build_test_app(
    items: list[VideoItem] | None = None,
    cache: SingleFlightCache | None = None,
) -> FastAPI:
    app = FastAPI()
    repo = InMemoryVideoRepository(items=items)
    app.include_router(create_videos_router(repository=repo, cache=cache))
    return app


def _sample_videos() -> list[VideoItem]:
    return [
        VideoItem(
            id="vid-005",
            title="Daniel 6 e a Fidelidade na Oração",
            is_short=False,
            is_active=True,
            published_at=datetime(2026, 10, 10, 12, 0, tzinfo=UTC),
            quarter_key="2026-Q4",
            playlist_title="Escola Sabatina 2026 Q4",
            lesson_key="2026-Q4-L02",
        ),
        VideoItem(
            id="vid-004",
            title="Pílula: João 3:16 em 60 segundos",
            is_short=True,
            is_active=True,
            published_at=datetime(2026, 10, 8, 12, 0, tzinfo=UTC),
            quarter_key="2026-Q4",
            playlist_title="Shorts Lamed 2026 Q4",
            lesson_key="2026-Q4-L01",
        ),
        VideoItem(
            id="vid-003",
            title="Marcos 5 — Fé no Meio da Tempestade",
            is_short=False,
            is_active=True,
            published_at=datetime(2026, 7, 15, 12, 0, tzinfo=UTC),
            quarter_key="2026-Q3",
            playlist_title="Escola Sabatina 2026 Q3",
            lesson_key="2026-Q3-L03",
        ),
        VideoItem(
            id="vid-002",
            title="Short: Salmos 23",
            is_short=True,
            is_active=True,
            published_at=datetime(2026, 7, 1, 12, 0, tzinfo=UTC),
            quarter_key="2026-Q3",
            playlist_title="Shorts Lamed 2026 Q3",
            lesson_key=None,
        ),
        VideoItem(
            id="vid-001",
            title="Vídeo Inativo Arquivado",
            is_short=False,
            is_active=False,
            published_at=datetime(2026, 11, 1, 12, 0, tzinfo=UTC),
            quarter_key="2026-Q4",
            playlist_title="Rascunho",
            lesson_key=None,
        ),
    ]


def test_list_videos_filters_active_and_derives_youtube_thumbnails() -> None:
    # Arrange
    app = _build_test_app(_sample_videos())
    client = TestClient(app)

    # Act
    response = client.get("/videos/?limit=24&start_after_id=&is_short=&quarter_key=&q=")

    # Assert
    assert response.status_code == 200
    assert response.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    payload = response.json()
    ids = [item["id"] for item in payload["items"]]
    assert ids == ["vid-005", "vid-004", "vid-003", "vid-002"]
    assert "vid-001" not in ids
    assert payload["next_cursor"] is None
    assert payload["available_quarters"] == ["2026-Q4", "2026-Q3"]

    first = payload["items"][0]
    assert first["thumbnail_url"] == "https://i.ytimg.com/vi/vid-005/maxresdefault.jpg"
    assert first["fallback_thumbnail_url"] == "https://i.ytimg.com/vi/vid-005/sddefault.jpg"


def test_list_videos_filters_by_is_short_quarter_and_search_query() -> None:
    # Arrange
    app = _build_test_app(_sample_videos())
    client = TestClient(app)

    # Act
    shorts_resp = client.get("/videos/?is_short=true")
    longs_q4_resp = client.get("/videos/?is_short=false&quarter_key=2026-Q4")
    search_resp = client.get("/videos/?q=oração")

    # Assert
    assert shorts_resp.status_code == 200
    assert [i["id"] for i in shorts_resp.json()["items"]] == ["vid-004", "vid-002"]

    assert longs_q4_resp.status_code == 200
    assert [i["id"] for i in longs_q4_resp.json()["items"]] == ["vid-005"]

    assert search_resp.status_code == 200
    assert [i["id"] for i in search_resp.json()["items"]] == ["vid-005"]


def test_list_videos_cursor_pagination() -> None:
    # Arrange
    app = _build_test_app(_sample_videos())
    client = TestClient(app)

    # Act
    page1 = client.get("/videos/?limit=2")
    assert page1.status_code == 200
    cursor = page1.json()["next_cursor"]
    page2 = client.get(f"/videos/?limit=2&start_after_id={cursor}")

    # Assert
    assert [i["id"] for i in page1.json()["items"]] == ["vid-005", "vid-004"]
    assert cursor == "vid-004"
    assert [i["id"] for i in page2.json()["items"]] == ["vid-003", "vid-002"]
    assert page2.json()["next_cursor"] is None


def test_list_videos_unknown_cursor_returns_empty_page() -> None:
    # Arrange
    app = _build_test_app(_sample_videos())
    client = TestClient(app)

    # Act
    response = client.get("/videos/?limit=2&start_after_id=nao-existe")

    # Assert
    assert response.status_code == 200
    assert response.json()["items"] == []
    assert response.json()["next_cursor"] is None


def test_get_video_by_id_returns_item_and_404_rfc9457_for_missing_or_inactive() -> None:
    # Arrange
    app = _build_test_app(_sample_videos())
    client = TestClient(app)

    # Act
    ok_resp = client.get("/videos/vid-005")
    missing_resp = client.get("/videos/does-not-exist")
    inactive_resp = client.get("/videos/vid-001")

    # Assert
    assert ok_resp.status_code == 200
    assert ok_resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    assert ok_resp.json()["id"] == "vid-005"
    assert (
        ok_resp.json()["thumbnail_url"]
        == "https://i.ytimg.com/vi/vid-005/maxresdefault.jpg"
    )

    for err_resp in (missing_resp, inactive_resp):
        assert err_resp.status_code == 404
        assert err_resp.headers["content-type"].startswith("application/problem+json")
        body = err_resp.json()
        assert body["status"] == 404
        assert "title" in body
        assert "detail" in body
        assert "type" in body


def test_videos_default_seed_repository_is_populated_and_cached() -> None:
    # Arrange
    from app.modules.videos.router import router

    app = FastAPI()
    app.include_router(router)
    client = TestClient(app)

    # Act
    resp = client.get("/videos/")

    # Assert
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) >= 1
    assert len(data["available_quarters"]) >= 1


def test_list_videos_invalid_is_short_returns_422_rfc9457() -> None:
    # Arrange
    app = _build_test_app(_sample_videos())
    client = TestClient(app)

    # Act
    resp = client.get("/videos/?is_short=maybe")

    # Assert
    assert resp.status_code == 422
    assert resp.headers["content-type"].startswith("application/problem+json")
    body = resp.json()
    assert body["status"] == 422


def test_list_videos_uses_single_flight_cache_and_matches_lesson_key() -> None:
    # Arrange
    class SpyVideoRepo(InMemoryVideoRepository):
        def __init__(self) -> None:
            super().__init__(_sample_videos())
            self.calls = 0

        async def list_all(self) -> list[VideoItem]:
            self.calls += 1
            return await super().list_all()

    spy_repo = SpyVideoRepo()
    app = FastAPI()
    app.include_router(create_videos_router(repository=spy_repo))
    client = TestClient(app)

    # Act
    r1 = client.get("/videos/?q=2026-Q4-L02")
    r2 = client.get("/videos/?q=2026-Q4-L02")

    # Assert
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert [i["id"] for i in r1.json()["items"]] == ["vid-005"]
    assert spy_repo.calls == 1

