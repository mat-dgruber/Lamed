"""Testes unitários TDD para `?vertical=` e particionamento de cache nos endpoints públicos."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.core.vertical import DEFAULT_VERTICAL
from app.main import create_app
from app.modules.articles.repository import FirestoreArticleRepository, InMemoryArticleRepository
from app.modules.articles.router import get_article_cache, get_article_repository
from app.modules.articles.router import router as articles_router
from app.modules.articles.schemas import ArticleRecord, ArticleSummary
from app.modules.bible.repositories import (
    FirestoreStudyTrailsRepository,
    InMemoryStudyTrailsRepository,
)
from app.modules.bible.router import create_bible_router, create_study_trails_router
from app.modules.bible.schemas import StudySourceArticle
from app.modules.bundles.repository import FirestoreBundleRepository, InMemoryBundleRepository
from app.modules.bundles.router import get_bundle_cache, get_bundle_repository
from app.modules.bundles.router import router as bundles_router
from app.modules.bundles.schemas import BundleRecord, BundleSummary
from app.modules.home.repository import FirestoreHomeRepository, InMemoryHomeRepository
from app.modules.home.router import get_home_cache, get_home_repository
from app.modules.home.router import router as home_router
from app.modules.home.schemas import HomeStats, HomeSummaryMeta, HomeVideoSummary
from app.modules.teen_bases.schemas import AbracosKpis
from app.modules.videos.repositories import FirestoreVideoRepository, InMemoryVideoRepository
from app.modules.videos.router import create_videos_router
from app.modules.videos.schemas import VideoItem


class _FakeSnap:
    def __init__(self, doc_id: str, data: dict[str, Any] | None) -> None:
        self.id = doc_id
        self._data = data
        self.exists = data is not None

    def to_dict(self) -> dict[str, Any] | None:
        return dict(self._data) if self._data is not None else None


class _FakeCollection:
    def __init__(self, name: str, docs: dict[str, dict[str, Any]]) -> None:
        self._name = name
        self._docs = docs
        self._filters: list[tuple[str, str, Any]] = []

    def where(self, field: str, op: str, value: Any) -> _FakeCollection:
        clone = _FakeCollection(self._name, self._docs)
        clone._filters = [*self._filters, (field, op, value)]
        return clone

    def limit(self, _n: int) -> _FakeCollection:
        return self

    def stream(self) -> list[_FakeSnap]:
        snaps: list[_FakeSnap] = []
        for doc_id, data in self._docs.items():
            matched = True
            for field, op, value in self._filters:
                if op == "==" and data.get(field) != value:
                    matched = False
                    break
            if matched:
                snaps.append(_FakeSnap(doc_id, data))
        return snaps

    def document(self, doc_id: str) -> Any:
        docs = self._docs

        class _Ref:
            def get(self_ref) -> _FakeSnap:
                return _FakeSnap(doc_id, docs.get(doc_id))

        return _Ref()


class _FakeFirestoreClient:
    def __init__(self, collections: dict[str, dict[str, dict[str, Any]]]) -> None:
        self._collections = collections

    def collection(self, name: str) -> _FakeCollection:
        return _FakeCollection(name, self._collections.get(name, {}))


def _seed_articles_mixed() -> list[ArticleRecord]:
    return [
        ArticleRecord(
            id="art-ado",
            title="Artigo Adolescentes",
            slug="artigo-adolescentes",
            pillar="exegese",
            published_at=datetime(2026, 10, 10, tzinfo=UTC),
            content="<p>Ado</p>",
            is_active=True,
        ),
        ArticleRecord(
            id="art-exp",
            title="Artigo Exploradores",
            slug="artigo-exploradores",
            pillar="teologia",
            vertical="exploradores",
            published_at=datetime(2026, 10, 15, tzinfo=UTC),
            content="<p>Exp</p>",
            is_active=True,
        ),
    ]


def _seed_bundles_mixed() -> list[BundleRecord]:
    return [
        BundleRecord(
            id="bun-ado",
            title="Bundle Adolescentes",
            year=2026,
            quarter=4,
            week_number=1,
            published_at=datetime(2026, 10, 1, tzinfo=UTC),
            is_active=True,
        ),
        BundleRecord(
            id="bun-exp",
            title="Bundle Exploradores",
            year=2026,
            quarter=4,
            week_number=2,
            vertical="exploradores",
            published_at=datetime(2026, 10, 8, tzinfo=UTC),
            is_active=True,
        ),
    ]


def _seed_videos_mixed() -> list[VideoItem]:
    return [
        VideoItem(
            id="vid-ado",
            title="Vídeo Adolescentes",
            is_short=False,
            is_active=True,
            published_at=datetime(2026, 10, 1, tzinfo=UTC),
            quarter_key="2026-Q4",
        ),
        VideoItem(
            id="vid-exp",
            title="Vídeo Exploradores",
            is_short=True,
            is_active=True,
            published_at=datetime(2026, 10, 5, tzinfo=UTC),
            quarter_key="2026-Q3",
            vertical="exploradores",
        ),
    ]


def _seed_study_articles_mixed() -> list[StudySourceArticle]:
    return [
        StudySourceArticle(
            id="st-ado",
            title="Trilha Adolescentes",
            slug="trilha-adolescentes",
            pillar="exegese",
            series_id="serie-ado",
            series_title="Série Adolescentes",
            books=["Gn"],
            published_at=datetime(2026, 10, 1, tzinfo=UTC),
            is_active=True,
        ),
        StudySourceArticle(
            id="st-exp",
            title="Trilha Exploradores",
            slug="trilha-exploradores",
            pillar="devocional",
            series_id="serie-exp",
            series_title="Série Exploradores",
            books=["Sl"],
            vertical="exploradores",
            published_at=datetime(2026, 10, 5, tzinfo=UTC),
            is_active=True,
        ),
    ]


@pytest.mark.parametrize(
    "endpoint",
    [
        "/articles/?vertical=invalido",
        "/bundles/?vertical=invalido",
        "/bundles/latest?vertical=invalido",
        "/videos/?vertical=invalido",
        "/study-trails/?vertical=invalido",
        "/home/summary?vertical=invalido",
    ],
)
def test_invalid_vertical_returns_422_rfc9457_on_public_endpoints(endpoint: str) -> None:
    app = create_app(Settings(env="development"))
    client = TestClient(app)

    resp = client.get(endpoint)

    assert resp.status_code == 422
    assert resp.headers["content-type"].startswith("application/problem+json")
    assert resp.json()["status"] == 422


async def test_legacy_firestore_docs_without_vertical_default_to_adolescentes() -> None:
    client = _FakeFirestoreClient(
        {
            "articles": {
                "art-legacy": {
                    "title": "Artigo Legado",
                    "slug": "artigo-legado",
                    "pillar": "exegese",
                    "published_at": "2026-10-01T10:00:00Z",
                    "content": "<p>Legado</p>",
                    "is_active": True,
                },
                "art-exp": {
                    "title": "Artigo Exploradores",
                    "slug": "artigo-exp",
                    "pillar": "teologia",
                    "vertical": "exploradores",
                    "published_at": "2026-10-02T10:00:00Z",
                    "content": "<p>Exp</p>",
                    "is_active": True,
                },
            },
            "bundles": {
                "bun-legacy": {
                    "title": "Bundle Legado",
                    "year": 2026,
                    "quarter": 4,
                    "is_active": True,
                },
                "bun-exp": {
                    "title": "Bundle Exploradores",
                    "year": 2026,
                    "quarter": 4,
                    "vertical": "exploradores",
                    "is_active": True,
                },
            },
            "videos": {
                "vid-legacy": {
                    "title": "Vídeo Legado",
                    "published_at": "2026-10-01T10:00:00Z",
                    "is_active": True,
                },
                "vid-exp": {
                    "title": "Vídeo Exploradores",
                    "vertical": "exploradores",
                    "published_at": "2026-10-02T10:00:00Z",
                    "is_active": True,
                },
            },
        }
    )

    articles = await FirestoreArticleRepository(client=client).list_published_index()
    bundles = await FirestoreBundleRepository(client=client).list_active_summaries()
    videos = await FirestoreVideoRepository(client=client).list_all()
    trails = await FirestoreStudyTrailsRepository(client=client).list_study_articles()

    assert {a.id: a.vertical for a in articles} == {
        "art-legacy": DEFAULT_VERTICAL,
        "art-exp": "exploradores",
    }
    assert {b.id: b.vertical for b in bundles} == {
        "bun-legacy": DEFAULT_VERTICAL,
        "bun-exp": "exploradores",
    }
    assert {v.id: v.vertical for v in videos} == {
        "vid-legacy": DEFAULT_VERTICAL,
        "vid-exp": "exploradores",
    }
    assert {t.id: t.vertical for t in trails} == {
        "art-legacy": DEFAULT_VERTICAL,
        "art-exp": "exploradores",
    }


def test_articles_vertical_filter_cache_partition_and_detail_payload() -> None:
    class CountingRepo(InMemoryArticleRepository):
        def __init__(self, records: list[ArticleRecord]) -> None:
            super().__init__(records)
            self.calls = 0

        async def list_published_index(self) -> list[ArticleSummary]:
            self.calls += 1
            return await super().list_published_index()

    repo = CountingRepo(_seed_articles_mixed())
    cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)
    app = FastAPI()
    app.dependency_overrides[get_article_repository] = lambda: repo
    app.dependency_overrides[get_article_cache] = lambda: cache
    app.include_router(articles_router)
    client = TestClient(app)

    ado_resp = client.get("/articles/")
    exp_resp = client.get("/articles/?vertical=exploradores")
    ado_cached = client.get("/articles/?vertical=adolescentes")

    assert [i["id"] for i in ado_resp.json()["items"]] == ["art-ado"]
    assert ado_resp.json()["items"][0]["vertical"] == "adolescentes"
    assert [i["id"] for i in exp_resp.json()["items"]] == ["art-exp"]
    assert exp_resp.json()["items"][0]["vertical"] == "exploradores"
    assert [i["id"] for i in ado_cached.json()["items"]] == ["art-ado"]
    assert repo.calls == 2
    assert "articles:index:adolescentes" in cache._entries
    assert "articles:index:exploradores" in cache._entries

    # GET /articles/{id_or_slug} não exige ?vertical= e retorna vertical no payload
    detail = client.get("/articles/artigo-exploradores")
    assert detail.status_code == 200
    assert detail.json()["id"] == "art-exp"
    assert detail.json()["vertical"] == "exploradores"


def test_bundles_vertical_filter_latest_and_cache_partition() -> None:
    class CountingBundleRepo(InMemoryBundleRepository):
        def __init__(self, records: list[BundleRecord]) -> None:
            super().__init__(records)
            self.list_calls = 0

        async def list_active_summaries(self) -> list[BundleSummary]:
            self.list_calls += 1
            return await super().list_active_summaries()

    repo = CountingBundleRepo(_seed_bundles_mixed())
    cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)
    app = FastAPI()
    app.dependency_overrides[get_bundle_repository] = lambda: repo
    app.dependency_overrides[get_bundle_cache] = lambda: cache
    app.include_router(bundles_router)
    client = TestClient(app)

    ado_list = client.get("/bundles/?vertical=adolescentes")
    exp_list = client.get("/bundles/?vertical=exploradores")
    ado_latest = client.get("/bundles/latest?vertical=adolescentes")
    exp_latest = client.get("/bundles/latest?vertical=exploradores")

    assert [i["id"] for i in ado_list.json()["items"]] == ["bun-ado"]
    assert [i["id"] for i in exp_list.json()["items"]] == ["bun-exp"]
    assert ado_latest.status_code == 200
    assert ado_latest.json()["id"] == "bun-ado"
    assert ado_latest.json()["vertical"] == "adolescentes"
    assert exp_latest.status_code == 200
    assert exp_latest.json()["id"] == "bun-exp"
    assert exp_latest.json()["vertical"] == "exploradores"
    assert repo.list_calls == 2
    assert "bundles:index:adolescentes" in cache._entries
    assert "bundles:index:exploradores" in cache._entries
    assert "bundles:latest:adolescentes" in cache._entries
    assert "bundles:latest:exploradores" in cache._entries

    # GET /bundles/{bundle_id} não exige ?vertical= e retorna vertical no payload
    detail_exp = client.get("/bundles/bun-exp")
    assert detail_exp.status_code == 200
    assert detail_exp.json()["vertical"] == "exploradores"


def test_videos_vertical_filter_and_cache_partition() -> None:
    repo = InMemoryVideoRepository(_seed_videos_mixed())
    cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)
    app = FastAPI()
    app.include_router(create_videos_router(repository=repo, cache=cache))
    client = TestClient(app)

    ado_resp = client.get("/videos/?vertical=adolescentes")
    exp_resp = client.get("/videos/?vertical=exploradores")

    assert [i["id"] for i in ado_resp.json()["items"]] == ["vid-ado"]
    assert ado_resp.json()["available_quarters"] == ["2026-Q4"]
    assert [i["id"] for i in exp_resp.json()["items"]] == ["vid-exp"]
    assert exp_resp.json()["available_quarters"] == ["2026-Q3"]
    assert any(k.endswith(":adolescentes") for k in cache._entries)
    assert any(k.endswith(":exploradores") for k in cache._entries)

    # GET /videos/{video_id} não exige ?vertical= e retorna vertical no payload
    detail_exp = client.get("/videos/vid-exp")
    assert detail_exp.status_code == 200
    assert detail_exp.json()["vertical"] == "exploradores"


def test_study_trails_filters_by_vertical_and_bible_remains_static() -> None:
    repo = InMemoryStudyTrailsRepository(articles=_seed_study_articles_mixed())
    cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)
    app = FastAPI()
    app.include_router(create_bible_router())
    app.include_router(create_study_trails_router(repository=repo, cache=cache))
    client = TestClient(app)

    ado_trails = client.get("/study-trails/?vertical=adolescentes")
    exp_trails = client.get("/study-trails/?vertical=exploradores")
    bible_books = client.get("/bible/books")

    assert ado_trails.status_code == 200
    assert [t["id"] for t in ado_trails.json()["trails"]] == ["serie-ado"]
    assert ado_trails.json()["available_books"] == ["Gn"]
    assert ado_trails.json()["available_pillars"] == ["exegese"]

    assert exp_trails.status_code == 200
    assert [t["id"] for t in exp_trails.json()["trails"]] == ["serie-exp"]
    assert exp_trails.json()["available_books"] == ["Sl"]
    assert exp_trails.json()["available_pillars"] == ["devocional"]

    assert any(k.endswith(":adolescentes") for k in cache._entries)
    assert any(k.endswith(":exploradores") for k in cache._entries)
    assert bible_books.status_code == 200
    assert bible_books.json()["total"] == 66


def test_home_summary_isolated_per_vertical_and_cache_partitioned() -> None:
    repo = InMemoryHomeRepository(
        summary_by_vertical={
            "adolescentes": HomeSummaryMeta(
                latest_articles=[ArticleSummary(id="a-ado", title="Ado", vertical="adolescentes")],
                latest_videos=[HomeVideoSummary(id="v-ado", title="Vid Ado")],
            ),
            "exploradores": HomeSummaryMeta(
                latest_articles=[ArticleSummary(id="a-exp", title="Exp", vertical="exploradores")],
                latest_videos=[HomeVideoSummary(id="v-exp", title="Vid Exp")],
            ),
        },
        stats_by_vertical={
            "adolescentes": HomeStats(total_articles=10, total_bundles=4, total_videos=20),
            "exploradores": HomeStats(total_articles=3, total_bundles=1, total_videos=5),
        },
        abracos_kpis=AbracosKpis(total_hugs=99, total_bases=12),
    )
    cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)
    app = FastAPI()
    app.dependency_overrides[get_home_repository] = lambda: repo
    app.dependency_overrides[get_home_cache] = lambda: cache
    app.include_router(home_router)
    client = TestClient(app)

    ado = client.get("/home/summary?vertical=adolescentes")
    exp = client.get("/home/summary?vertical=exploradores")

    assert ado.status_code == 200
    assert [a["id"] for a in ado.json()["latest_articles"]] == ["a-ado"]
    assert ado.json()["stats"]["total_articles"] == 10

    assert exp.status_code == 200
    assert [a["id"] for a in exp.json()["latest_articles"]] == ["a-exp"]
    assert exp.json()["stats"]["total_articles"] == 3

    assert "home:summary:adolescentes" in cache._entries
    assert "home:summary:exploradores" in cache._entries


async def test_firestore_home_repository_meta_docs_and_fallback_filtered_by_vertical() -> None:
    meta_client = _FakeFirestoreClient(
        {
            "meta": {
                "home_summary": {
                    "latest_articles": [{"id": "meta-ado", "title": "Meta Ado"}],
                },
                "stats": {"total_articles": 11},
                "home_summary_exploradores": {
                    "latest_articles": [
                        {"id": "meta-exp", "title": "Meta Exp", "vertical": "exploradores"}
                    ],
                },
                "stats_exploradores": {"total_articles": 4},
            }
        }
    )
    repo_meta = FirestoreHomeRepository(client=meta_client)
    ado_meta = await repo_meta.get_home_summary_meta("adolescentes")
    exp_meta = await repo_meta.get_home_summary_meta("exploradores")
    ado_stats = await repo_meta.get_stats("adolescentes")
    exp_stats = await repo_meta.get_stats("exploradores")

    assert [a.id for a in ado_meta.latest_articles] == ["meta-ado"]
    assert [a.id for a in exp_meta.latest_articles] == ["meta-exp"]
    assert ado_stats.total_articles == 11
    assert exp_stats.total_articles == 4

    fallback_client = _FakeFirestoreClient(
        {
            "articles": {
                "a-legacy": {
                    "title": "Legado Ado",
                    "published_at": "2026-10-01T10:00:00Z",
                    "content": "<p>x</p>",
                    "is_active": True,
                },
                "a-exp": {
                    "title": "Exp",
                    "vertical": "exploradores",
                    "published_at": "2026-10-02T10:00:00Z",
                    "content": "<p>y</p>",
                    "is_active": True,
                },
            },
            "bundles": {
                "b-legacy": {"title": "Bundle Ado", "year": 2026, "quarter": 4, "is_active": True},
                "b-exp": {
                    "title": "Bundle Exp",
                    "year": 2026,
                    "quarter": 4,
                    "vertical": "exploradores",
                    "is_active": True,
                },
            },
            "videos": {
                "v-legacy": {
                    "title": "Video Ado",
                    "is_short": False,
                    "is_active": True,
                    "published_at": "2026-10-01T10:00:00Z",
                },
                "v-exp": {
                    "title": "Short Exp",
                    "is_short": True,
                    "is_active": True,
                    "vertical": "exploradores",
                    "published_at": "2026-10-02T10:00:00Z",
                },
            },
        }
    )
    repo_fb = FirestoreHomeRepository(client=fallback_client)
    fb_ado_meta = await repo_fb.get_home_summary_meta("adolescentes")
    fb_exp_meta = await repo_fb.get_home_summary_meta("exploradores")
    fb_ado_stats = await repo_fb.get_stats("adolescentes")
    fb_exp_stats = await repo_fb.get_stats("exploradores")

    assert fb_ado_meta.latest_bundle is not None
    assert fb_ado_meta.latest_bundle.id == "b-legacy"
    assert [a.id for a in fb_ado_meta.latest_articles] == ["a-legacy"]
    assert [v.id for v in fb_ado_meta.latest_videos] == ["v-legacy"]
    assert fb_ado_stats.total_articles == 1
    assert fb_ado_stats.total_bundles == 1
    assert fb_ado_stats.total_videos == 1
    assert fb_ado_stats.total_shorts == 0

    assert fb_exp_meta.latest_bundle is not None
    assert fb_exp_meta.latest_bundle.id == "b-exp"
    assert [a.id for a in fb_exp_meta.latest_articles] == ["a-exp"]
    assert [v.id for v in fb_exp_meta.latest_videos] == ["v-exp"]
    assert fb_exp_stats.total_articles == 1
    assert fb_exp_stats.total_bundles == 1
    assert fb_exp_stats.total_videos == 0
    assert fb_exp_stats.total_shorts == 1


async def test_use_cases_reject_invalid_vertical_before_caching() -> None:
    from app.modules.articles.use_cases import ArticleQuery, ListPublishedArticles
    from app.modules.bible.use_cases import ListStudyTrails
    from app.modules.bundles.use_cases import BundleQuery, GetLatestBundle, ListBundles
    from app.modules.home.use_cases import GetHomeSummary
    from app.modules.videos.use_cases import ListVideos

    cache = SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)

    with pytest.raises(ValueError):
        await ListPublishedArticles(InMemoryArticleRepository(), cache).execute(
            ArticleQuery(vertical="invalido")  # type: ignore[arg-type]
        )
    with pytest.raises(ValueError):
        await ListBundles(InMemoryBundleRepository(), cache).execute(
            BundleQuery(vertical="invalido")  # type: ignore[arg-type]
        )
    with pytest.raises(ValueError):
        await GetLatestBundle(InMemoryBundleRepository(), cache).execute(
            vertical="invalido"  # type: ignore[arg-type]
        )
    with pytest.raises(ValueError):
        await ListVideos(InMemoryVideoRepository(), cache).execute(
            vertical="invalido"  # type: ignore[arg-type]
        )
    with pytest.raises(ValueError):
        await ListStudyTrails(InMemoryStudyTrailsRepository(), cache).execute(
            vertical="invalido"  # type: ignore[arg-type]
        )
    with pytest.raises(ValueError):
        await GetHomeSummary(InMemoryHomeRepository(), cache).execute(
            vertical="invalido"  # type: ignore[arg-type]
        )

    assert cache._entries == {}
