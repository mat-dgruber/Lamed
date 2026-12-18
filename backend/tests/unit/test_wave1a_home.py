"""Testes unitários do módulo home (Onda 1A — TDD)."""

from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.modules.articles.repository import FirestoreArticleRepository
from app.modules.articles.schemas import ArticleSummary
from app.modules.bundles.repository import FirestoreBundleRepository
from app.modules.bundles.schemas import BundleSummary
from app.modules.home.repository import FirestoreHomeRepository, InMemoryHomeRepository
from app.modules.home.router import get_home_cache, get_home_repository, router
from app.modules.home.schemas import HomeStats, HomeSummaryMeta, HomeVideoSummary
from app.modules.teen_bases.schemas import AbracosKpis
from app.modules.videos.repositories import FirestoreVideoRepository
from app.modules.videos.schemas import VideoItem

EXPECTED_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"


async def test_home_fallback_latest_videos_ordered_by_published_at_desc() -> None:
    # Arrange
    videos = [
        VideoItem(
            id="antiga",
            title="Lição 13",
            is_short=False,
            is_active=True,
            published_at=datetime(2025, 9, 25, tzinfo=UTC),
        ),
        VideoItem(
            id="recente",
            title="Davi",
            is_short=False,
            is_active=True,
            published_at=datetime(2026, 10, 1, tzinfo=UTC),
        ),
        VideoItem(
            id="meio",
            title="Lição 10",
            is_short=False,
            is_active=True,
            published_at=datetime(2025, 12, 4, tzinfo=UTC),
        ),
        VideoItem(
            id="mais-antiga",
            title="Lição 1",
            is_short=False,
            is_active=True,
            published_at=datetime(2024, 1, 7, tzinfo=UTC),
        ),
    ]
    client = MagicMock()
    client.collection.return_value.document.return_value.get.return_value.exists = False

    # Act
    with (
        patch.object(FirestoreVideoRepository, "list_all", new=AsyncMock(return_value=videos)),
        patch.object(
            FirestoreBundleRepository, "list_active_summaries", new=AsyncMock(return_value=[])
        ),
        patch.object(
            FirestoreArticleRepository, "list_published_index", new=AsyncMock(return_value=[])
        ),
    ):
        meta = await FirestoreHomeRepository(client=client).get_home_summary_meta()

    # Assert
    assert [v.id for v in meta.latest_videos] == ["recente", "meio", "antiga"]


async def test_home_fallback_picks_three_episodes_then_four_shorts() -> None:
    # Arrange
    episodes = [
        VideoItem(
            id=f"ep{i}",
            title=f"Episódio {i}",
            is_short=False,
            is_active=True,
            published_at=datetime(2026, 1, i, tzinfo=UTC),
        )
        for i in range(1, 6)
    ]
    shorts = [
        VideoItem(
            id=f"sh{i}",
            title=f"Short {i}",
            is_short=True,
            is_active=True,
            published_at=datetime(2026, 2, i, tzinfo=UTC),
        )
        for i in range(1, 7)
    ]
    client = MagicMock()
    client.collection.return_value.document.return_value.get.return_value.exists = False

    # Act
    with (
        patch.object(
            FirestoreVideoRepository, "list_all", new=AsyncMock(return_value=episodes + shorts)
        ),
        patch.object(
            FirestoreBundleRepository, "list_active_summaries", new=AsyncMock(return_value=[])
        ),
        patch.object(
            FirestoreArticleRepository, "list_published_index", new=AsyncMock(return_value=[])
        ),
    ):
        meta = await FirestoreHomeRepository(client=client).get_home_summary_meta()

    # Assert
    assert [v.id for v in meta.latest_videos] == [
        "ep5",
        "ep4",
        "ep3",
        "sh6",
        "sh5",
        "sh4",
        "sh3",
    ]


def _build_test_app(
    repo: InMemoryHomeRepository,
    cache: SingleFlightCache | None = None,
) -> FastAPI:
    app = FastAPI()
    resolved_cache = cache or SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)
    app.dependency_overrides[get_home_repository] = lambda: repo
    app.dependency_overrides[get_home_cache] = lambda: resolved_cache
    app.include_router(router)
    return app


def _seed_home_repo() -> InMemoryHomeRepository:
    summary_meta = HomeSummaryMeta(
        latest_bundle=BundleSummary(
            id="bun-latest",
            title="Lição 10 — Santuário",
            description="Resumo do kit semanal.",
            week_number=10,
            year=2026,
            quarter=4,
            lesson_key="2026-Q4-L10",
            zip_url="https://cdn.lamed148.com.br/bundles-zips/2026-Q4-L10.zip",
            resource_types=["pdf", "slides", "audio"],
            resources_count=3,
        ),
        latest_articles=[
            ArticleSummary(id=f"art-{i}", title=f"Artigo {i}", summary=f"Resumo {i}")
            for i in range(1, 7)  # 6 no mock para garantir corte [:5]
        ],
        latest_videos=[
            HomeVideoSummary(id=f"vid-{i}", title=f"Vídeo {i}", video_id=f"yt-{i}")
            for i in range(1, 9)  # 8 no mock para garantir corte [:7]
        ],
        updated_at=datetime(2026, 12, 8, 12, 0, tzinfo=UTC),
    )
    stats = HomeStats(
        total_articles=28,
        total_bundles=44,
        total_videos=386,
        total_shorts=90,
    )
    kpis = AbracosKpis(
        total_hugs=120,
        total_bases=18,
        ufs_reached=9,
        countries_reached=3,
        uf_counts={"SP": 40, "RJ": 20},
        international_counts={"PT": 5, "US": 3},
    )
    return InMemoryHomeRepository(summary_meta=summary_meta, stats=stats, abracos_kpis=kpis)


def test_get_home_summary_combines_meta_docs_without_top_bases_or_content() -> None:
    repo = _seed_home_repo()
    client = TestClient(_build_test_app(repo))

    resp = client.get("/home/summary")

    assert resp.status_code == 200
    assert resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    body = resp.json()
    assert body["latest_bundle"]["id"] == "bun-latest"
    assert "article_content" not in body["latest_bundle"]
    assert len(body["latest_articles"]) == 5
    for article in body["latest_articles"]:
        assert "content" not in article
    assert len(body["latest_videos"]) == 7
    assert body["stats"]["total_bundles"] == 44
    assert body["stats"]["total_videos"] == 386
    assert body["abracos_kpis"]["total_hugs"] == 120
    assert "top_bases" not in body
    assert "top_bases" not in body["abracos_kpis"]


def test_home_summary_uses_single_flight_cache() -> None:
    class CountingHomeRepo(InMemoryHomeRepository):
        def __init__(self, base: InMemoryHomeRepository) -> None:
            super().__init__(
                summary_meta=base._summary_meta,
                stats=base._stats,
                abracos_kpis=base._abracos_kpis,
            )
            self.calls = 0

        async def get_home_summary_meta(self) -> HomeSummaryMeta:
            self.calls += 1
            return await super().get_home_summary_meta()

    repo = CountingHomeRepo(_seed_home_repo())
    client = TestClient(_build_test_app(repo))

    assert client.get("/home/summary").status_code == 200
    assert client.get("/home/summary").status_code == 200
    assert repo.calls == 1


def test_home_summary_degrades_gracefully_on_partial_failure() -> None:
    class PartialFailHomeRepo(InMemoryHomeRepository):
        async def get_abracos_kpis(self) -> AbracosKpis:
            raise RuntimeError("Firestore temporary error")

    base = _seed_home_repo()
    repo = PartialFailHomeRepo(
        summary_meta=base._summary_meta,
        stats=base._stats,
        abracos_kpis=base._abracos_kpis,
    )
    client = TestClient(_build_test_app(repo))

    resp = client.get("/home/summary")

    assert resp.status_code == 200
    body = resp.json()
    assert body["latest_bundle"]["id"] == "bun-latest"
    assert body["stats"]["total_bundles"] == 44
    assert body["abracos_kpis"]["total_hugs"] == 0
    assert body["abracos_kpis"]["total_bases"] == 0


def test_home_summary_degrades_when_summary_or_stats_fail_and_default_di() -> None:
    class SummaryAndStatsFailRepo(InMemoryHomeRepository):
        async def get_home_summary_meta(self) -> HomeSummaryMeta:
            raise RuntimeError("summary unavailable")

        async def get_stats(self) -> HomeStats:
            raise RuntimeError("stats unavailable")

    base = _seed_home_repo()
    repo = SummaryAndStatsFailRepo(
        summary_meta=base._summary_meta,
        stats=base._stats,
        abracos_kpis=base._abracos_kpis,
    )
    client = TestClient(_build_test_app(repo))

    resp = client.get("/home/summary")

    assert resp.status_code == 200
    body = resp.json()
    assert body["latest_bundle"] is None
    assert body["latest_articles"] == []
    assert body["stats"]["total_bundles"] == 0
    assert body["abracos_kpis"]["total_hugs"] == 120
    assert isinstance(get_home_repository(), InMemoryHomeRepository)
    assert isinstance(get_home_cache(), SingleFlightCache)


@pytest.mark.asyncio
async def test_firestore_home_abracos_fallback_matches_compute_abracos_kpis(monkeypatch) -> None:
    from app.modules.home.repository import FirestoreHomeRepository
    from app.modules.teen_bases.repository import compute_abracos_kpis
    from app.modules.teen_bases.schemas import TeenBasePublic

    bases = [
        TeenBasePublic(
            id="b1",
            normalized_key="br|none|sao-paulo|base-1",
            name="Base 1",
            city="São Paulo",
            state_code=None,
            country_code="BR",
            hugs_count=10,
            is_active=True,
        ),
        TeenBasePublic(
            id="b2",
            normalized_key="pt|none|lisboa|base-2",
            name="Base 2",
            city="Lisboa",
            state_code=None,
            country_code="PT",
            hugs_count=5,
            is_active=True,
        ),
    ]

    class FakeTeenRepo:
        def __init__(self, client=None) -> None:
            pass

        async def list_active_bases(self) -> list[TeenBasePublic]:
            return bases

    import app.modules.teen_bases.repository as tb_repo

    monkeypatch.setattr(tb_repo, "FirestoreTeenBasesRepository", FakeTeenRepo)
    repo = FirestoreHomeRepository(client=object())

    fallback = await repo._build_abracos_fallback()
    expected = compute_abracos_kpis(bases)
    assert fallback == expected
