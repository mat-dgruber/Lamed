"""Testes unitários do módulo home (Onda 1A — TDD)."""

from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.modules.articles.schemas import ArticleSummary
from app.modules.bundles.schemas import BundleSummary
from app.modules.home.repository import InMemoryHomeRepository
from app.modules.home.router import get_home_cache, get_home_repository, router
from app.modules.home.schemas import HomeStats, HomeSummaryMeta, HomeVideoSummary
from app.modules.teen_bases.schemas import AbracosKpis

EXPECTED_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"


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
            for i in range(1, 5)  # 4 no mock para garantir corte [:3]
        ],
        latest_videos=[
            HomeVideoSummary(id=f"vid-{i}", title=f"Vídeo {i}", video_id=f"yt-{i}")
            for i in range(1, 5)  # 4 no mock para garantir corte [:3]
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
    assert len(body["latest_articles"]) == 3
    for article in body["latest_articles"]:
        assert "content" not in article
    assert len(body["latest_videos"]) == 3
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
