"""Testes unitários do módulo bundles (Onda 1A — TDD)."""

from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient

import app.modules.bundles as bundles_pkg
from app.core.cache import SingleFlightCache
from app.modules.bundles.repository import InMemoryBundleRepository
from app.modules.bundles.router import get_bundle_cache, get_bundle_repository, router
from app.modules.bundles.schemas import BundleRecord, BundleResource

EXPECTED_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"


def _build_test_app(
    repo: InMemoryBundleRepository,
    cache: SingleFlightCache | None = None,
) -> FastAPI:
    app = FastAPI()
    resolved_cache = cache or SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)
    app.dependency_overrides[get_bundle_repository] = lambda: repo
    app.dependency_overrides[get_bundle_cache] = lambda: resolved_cache
    app.include_router(router)
    return app


def _seed_bundles() -> list[BundleRecord]:
    return [
        BundleRecord(
            id="bun-1",
            title="Lição 01 — Aliança Eterna",
            description="Kit completo sobre a aliança bíblica.",
            week_number=1,
            year=2026,
            quarter=3,
            lesson_key="2026-Q3-L01",
            author="Lamed",
            video_id="vid-01",
            thumbnail_url="https://cdn.lamed148.com.br/covers/2026-Q3-L01.webp",
            zip_url="https://cdn.lamed148.com.br/bundles-zips/2026-Q3-L01.zip",
            resource_types=["pdf", "slides"],
            resources=[
                BundleResource(title="Slides Aula 01", type="slides", url="https://drive/slides1"),
                BundleResource(title="Guia PDF", type="pdf", url="https://drive/pdf1"),
            ],
            resources_count=2,
            article_content="<p>Conteúdo longo da lição 1</p>",
            article_url="/article/alianca-eterna",
            related_video_urls=["https://youtube.com/watch?v=vid-01"],
            published_at=datetime(2026, 7, 4, 12, 0, tzinfo=UTC),
            is_active=True,
        ),
        BundleRecord(
            id="bun-2",
            title="Lição 10 — Santuário e Esperança",
            description="Infográfico e áudio de estudo da lição 10.",
            week_number=10,
            year=2026,
            quarter=4,
            lesson_key="2026-Q4-L10",
            author="Maria Izabela",
            video_id="vid-10",
            thumbnail_url="https://cdn.lamed148.com.br/covers/2026-Q4-L10.webp",
            zip_url="https://cdn.lamed148.com.br/bundles-zips/2026-Q4-L10.zip",
            resource_types=["pdf", "infografico", "audio"],
            resources=[
                BundleResource(
                    title="Mapa do Santuário",
                    type="infografico",
                    url="https://drive/info10",
                    preview_url="https://cdn.lamed148.com.br/covers/info10.webp",
                ),
                BundleResource(title="Podcast", type="audio", url="https://drive/audio10"),
                BundleResource(title="Resumo", type="pdf", url="https://drive/pdf10"),
            ],
            resources_count=3,
            article_content="<p>Conteúdo completo da lição 10</p>",
            article_url="/article/santuario-esperanca",
            related_video_urls=["https://youtube.com/watch?v=vid-10"],
            published_at=datetime(2026, 12, 5, 12, 0, tzinfo=UTC),
            is_active=True,
        ),
        BundleRecord(
            id="bun-inactive",
            title="Lição 11 — Rascunho",
            description="Ainda em edição.",
            week_number=11,
            year=2026,
            quarter=4,
            lesson_key="2026-Q4-L11",
            resource_types=["pdf"],
            article_content="<p>Não deve vazar</p>",
            published_at=datetime(2026, 12, 12, 12, 0, tzinfo=UTC),
            is_active=False,
        ),
    ]


def test_list_bundles_returns_summary_without_article_content_and_sets_cache() -> None:
    repo = InMemoryBundleRepository(_seed_bundles())
    client = TestClient(_build_test_app(repo))

    resp = client.get("/bundles/?limit=12")

    assert resp.status_code == 200
    assert resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    items = resp.json()["items"]
    assert [item["id"] for item in items] == ["bun-2", "bun-1"]
    for item in items:
        assert "article_content" not in item
        assert "is_active" not in item


def test_list_bundles_combined_filters_and_single_flight_cache() -> None:
    class CountingBundleRepo(InMemoryBundleRepository):
        def __init__(self, records: list[BundleRecord]) -> None:
            super().__init__(records)
            self.list_calls = 0

        async def list_active_summaries(self):  # type: ignore[override]
            self.list_calls += 1
            return await super().list_active_summaries()

    repo = CountingBundleRepo(_seed_bundles())
    client = TestClient(_build_test_app(repo))

    resp = client.get("/bundles/?year=2026&quarter=4&resource_type=infografico&q=santuario")
    assert resp.status_code == 200
    assert [item["id"] for item in resp.json()["items"]] == ["bun-2"]

    resp_q3 = client.get("/bundles/?year=2026&quarter=3&resource_type=slides")
    assert resp_q3.status_code == 200
    assert [item["id"] for item in resp_q3.json()["items"]] == ["bun-1"]

    assert repo.list_calls == 1


def test_get_latest_bundle_returns_most_recent_active_detail() -> None:
    repo = InMemoryBundleRepository(_seed_bundles())
    client = TestClient(_build_test_app(repo))

    resp = client.get("/bundles/latest")

    assert resp.status_code == 200
    assert resp.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    body = resp.json()
    assert body["id"] == "bun-2"
    assert body["article_content"] == "<p>Conteúdo completo da lição 10</p>"
    assert body["zip_url"] == "https://cdn.lamed148.com.br/bundles-zips/2026-Q4-L10.zip"
    assert len(body["resources"]) == 3


def test_get_latest_bundle_returns_404_rfc9457_when_empty() -> None:
    repo = InMemoryBundleRepository([])
    client = TestClient(_build_test_app(repo))

    resp = client.get("/bundles/latest")

    assert resp.status_code == 404
    assert resp.headers["content-type"].startswith("application/problem+json")
    assert resp.json()["status"] == 404


def test_get_bundle_by_id_returns_detail_and_404_rfc9457_when_missing_or_inactive() -> None:
    repo = InMemoryBundleRepository(_seed_bundles())
    client = TestClient(_build_test_app(repo))

    ok = client.get("/bundles/bun-1")
    assert ok.status_code == 200
    assert ok.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    assert ok.json()["article_content"] == "<p>Conteúdo longo da lição 1</p>"

    for missing_id in ("nao-existe", "bun-inactive"):
        resp = client.get(f"/bundles/{missing_id}")
        assert resp.status_code == 404
        assert resp.headers["content-type"].startswith("application/problem+json")
        assert resp.json()["status"] == 404


def test_no_download_zip_endpoint_or_stream_bundle_zip() -> None:
    repo = InMemoryBundleRepository(_seed_bundles())
    client = TestClient(_build_test_app(repo))

    resp = client.get("/bundles/bun-1/download-zip")
    assert resp.status_code == 404
    assert not hasattr(bundles_pkg, "StreamBundleZip")


def test_list_bundles_edge_cases_and_default_di() -> None:
    record_without_count = BundleRecord(
        id="bun-auto",
        title="Lição 02",
        year=2025,
        quarter=1,
        week_number=2,
        resource_types=["pdf"],
        resources=[BundleResource(title="PDF", type="pdf", url="https://drive/p")],
        is_active=True,
    )
    repo = InMemoryBundleRepository([record_without_count])
    client = TestClient(_build_test_app(repo))

    items = client.get("/bundles/").json()["items"]
    assert len(items) == 1
    assert items[0]["resources_count"] == 1
    assert client.get("/bundles/?year=2024").json()["items"] == []
    assert client.get("/bundles/?quarter=2").json()["items"] == []
    assert client.get("/bundles/?resource_type=audio").json()["items"] == []
    assert client.get("/bundles/?q=inexistente").json()["items"] == []
    assert isinstance(get_bundle_repository(), InMemoryBundleRepository)
    assert isinstance(get_bundle_cache(), SingleFlightCache)


def test_legacy_bundle_without_year_quarter_is_ordered_by_created_at_fallback() -> None:
    # Arrange
    legacy = BundleRecord(
        id="bun-legacy",
        title="Lição 12 — Sem período",
        created_at=datetime(2026, 12, 7, 9, 0, tzinfo=UTC),
        resource_types=["pdf"],
        is_active=True,
    )
    repo = InMemoryBundleRepository([*_seed_bundles()[:2], legacy])
    client = TestClient(_build_test_app(repo))

    # Act
    items = client.get("/bundles/").json()["items"]

    # Assert: legado criado em 2026-12-07 é mais recente que bun-2 (publicado em 2026-12-05)
    assert [item["id"] for item in items] == ["bun-legacy", "bun-2", "bun-1"]


def test_bundle_with_year_but_without_quarter_derives_quarter_from_published_at() -> None:
    # Arrange
    year_only = BundleRecord(
        id="bun-year-only",
        title="Lição 12 — Ano sem trimestre",
        year=2026,
        published_at=datetime(2026, 12, 7, 9, 0, tzinfo=UTC),
        resource_types=["pdf"],
        is_active=True,
    )
    repo = InMemoryBundleRepository([*_seed_bundles()[:2], year_only])
    client = TestClient(_build_test_app(repo))

    # Act
    items = client.get("/bundles/").json()["items"]

    # Assert: 2026 + T4 derivado de 2026-12-07 supera bun-2 (2026 T4, 2026-12-05)
    assert [item["id"] for item in items] == ["bun-year-only", "bun-2", "bun-1"]
