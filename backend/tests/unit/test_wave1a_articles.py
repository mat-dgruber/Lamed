"""Testes unitários do módulo articles (Onda 1A — TDD)."""

from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.modules.articles.repository import InMemoryArticleRepository
from app.modules.articles.router import get_article_cache, get_article_repository, router
from app.modules.articles.schemas import ArticleRecord

EXPECTED_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"


def _build_test_app(
    repo: InMemoryArticleRepository,
    cache: SingleFlightCache | None = None,
) -> FastAPI:
    app = FastAPI()
    resolved_cache = cache or SingleFlightCache(default_ttl_seconds=60.0, jitter_ratio=0.0)
    app.dependency_overrides[get_article_repository] = lambda: repo
    app.dependency_overrides[get_article_cache] = lambda: resolved_cache
    app.include_router(router)
    return app


def _seed_articles() -> list[ArticleRecord]:
    return [
        ArticleRecord(
            id="art-1",
            title="Exegese de Daniel 7",
            subtitle="Visões proféticas",
            summary="Estudo exegético sobre o capítulo 7.",
            cover_image="https://cdn.lamed148.com.br/covers/art-1.webp",
            tags=["profecia", "daniel"],
            author="Maria Izabela",
            published_at=datetime(2026, 10, 10, 12, 0, tzinfo=UTC),
            slug="exegese-daniel-7",
            reading_time_minutes=6,
            pillar="exegese",
            books=["Daniel"],
            series_id="serie-profecias",
            lesson_key="2026-Q4-L02",
            content="<p>Conteúdo completo muito longo</p>",
            highlights=["O Filho do Homem recebe o reino"],
            is_active=True,
        ),
        ArticleRecord(
            id="art-2",
            title="A Graça em João e o Filho Pródigo",
            subtitle="O amor do Pai",
            summary="Reflexão sobre João 3:16 e Lucas 15.",
            cover_image="https://cdn.lamed148.com.br/covers/art-2.webp",
            tags=["graca", "evangelho"],
            author="Lamed",
            published_at=datetime(2026, 10, 15, 12, 0, tzinfo=UTC),
            slug="graca-em-joao",
            reading_time_minutes=4,
            pillar="teologia",
            books=["João", "Lucas"],
            series_id="serie-evangelhos",
            lesson_key="2026-Q4-L03",
            content="<p>Texto teológico completo</p>",
            highlights=["Porque Deus amou o mundo"],
            is_active=True,
        ),
        ArticleRecord(
            id="art-3",
            title="Guia Prático da Escola Sabatina",
            subtitle="Como preparar a lição",
            summary="Dicas práticas para professores teens.",
            tags=["escola-sabatina"],
            author="Maria Izabela",
            published_at=datetime(2026, 10, 20, 12, 0, tzinfo=UTC),
            slug="guia-escola-sabatina",
            reading_time_minutes=5,
            pillar="escola-sabatina",
            books=["Marcos"],
            series_id="serie-professores",
            lesson_key="2026-Q4-L04",
            content="<p>Conteúdo exclusivo da lição</p>",
            highlights=["Prepare com oração"],
            is_active=True,
        ),
        ArticleRecord(
            id="art-inactive",
            title="Rascunho Oculto",
            summary="Não deve aparecer publicamente.",
            author="Lamed",
            published_at=datetime(2026, 10, 25, 12, 0, tzinfo=UTC),
            slug="rascunho-oculto",
            pillar="vida-crista",
            content="<p>Rascunho secreto</p>",
            highlights=[],
            is_active=False,
        ),
    ]


def test_list_articles_returns_summary_without_content_and_sets_cache_headers() -> None:
    repo = InMemoryArticleRepository(_seed_articles())
    client = TestClient(_build_test_app(repo))

    response = client.get("/articles/?limit=12")

    assert response.status_code == 200
    assert response.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    items = response.json()["items"]
    assert [item["id"] for item in items] == ["art-3", "art-2", "art-1"]
    for item in items:
        assert "content" not in item
        assert "highlights" not in item
        assert "is_active" not in item


def test_list_articles_filters_by_pillar_author_book_and_series_id() -> None:
    repo = InMemoryArticleRepository(_seed_articles())
    client = TestClient(_build_test_app(repo))

    by_pillar = client.get("/articles/?pillar=exegese").json()["items"]
    assert [a["id"] for a in by_pillar] == ["art-1"]

    by_author = client.get("/articles/?author=Maria%20Izabela").json()["items"]
    assert [a["id"] for a in by_author] == ["art-3", "art-1"]

    by_book = client.get("/articles/?book=joao").json()["items"]
    assert [a["id"] for a in by_book] == ["art-2"]

    by_series = client.get("/articles/?series_id=serie-professores").json()["items"]
    assert [a["id"] for a in by_series] == ["art-3"]


def test_list_articles_cursor_pagination_start_after_id() -> None:
    repo = InMemoryArticleRepository(_seed_articles())
    client = TestClient(_build_test_app(repo))

    page_1 = client.get("/articles/?limit=2").json()["items"]
    assert [a["id"] for a in page_1] == ["art-3", "art-2"]

    page_2 = client.get("/articles/?limit=2&start_after_id=art-2").json()["items"]
    assert [a["id"] for a in page_2] == ["art-1"]


def test_search_articles_q_casefold_nfkc_accent_insensitive_and_cached() -> None:
    class CountingArticleRepo(InMemoryArticleRepository):
        def __init__(self, records: list[ArticleRecord]) -> None:
            super().__init__(records)
            self.index_calls = 0

        async def list_published_index(self):  # type: ignore[override]
            self.index_calls += 1
            return await super().list_published_index()

    repo = CountingArticleRepo(_seed_articles())
    client = TestClient(_build_test_app(repo))

    resp_accent = client.get("/articles/?q=exegético")
    assert resp_accent.status_code == 200
    assert [a["id"] for a in resp_accent.json()["items"]] == ["art-1"]

    # NFKC ligature ﬁ (\ufb01) -> fi, case-fold + sem acento: "Joao" / "ﬁlho"
    resp_nfkc = client.get("/articles/?q=%EF%AC%81lho%20joao")
    assert resp_nfkc.status_code == 200
    assert [a["id"] for a in resp_nfkc.json()["items"]] == ["art-2"]

    # Índice leve servido do cache Single-Flight sem nova ida ao repositório
    assert repo.index_calls == 1


def test_get_article_by_id_or_slug_returns_detail_with_content() -> None:
    repo = InMemoryArticleRepository(_seed_articles())
    client = TestClient(_build_test_app(repo))

    by_id = client.get("/articles/art-1")
    assert by_id.status_code == 200
    assert by_id.headers["cache-control"] == EXPECTED_CACHE_CONTROL
    assert by_id.json()["content"] == "<p>Conteúdo completo muito longo</p>"
    assert by_id.json()["highlights"] == ["O Filho do Homem recebe o reino"]

    by_slug = client.get("/articles/graca-em-joao")
    assert by_slug.status_code == 200
    assert by_slug.json()["id"] == "art-2"
    assert by_slug.json()["content"] == "<p>Texto teológico completo</p>"


def test_get_article_returns_404_rfc9457_when_missing_or_inactive() -> None:
    repo = InMemoryArticleRepository(_seed_articles())
    client = TestClient(_build_test_app(repo))

    for target in ("inexistente", "art-inactive", "rascunho-oculto"):
        resp = client.get(f"/articles/{target}")
        assert resp.status_code == 404
        assert resp.headers["content-type"].startswith("application/problem+json")
        body = resp.json()
        assert body["status"] == 404
        assert body["title"] == "Not Found"
        assert "detail" in body
        assert "type" in body


def test_list_articles_edge_cases_unknown_cursor_and_no_published_at() -> None:
    records = [
        *_seed_articles(),
        ArticleRecord(id="art-undated", title="Sem Data", summary="Sem data", is_active=True),
    ]
    repo = InMemoryArticleRepository(records)
    client = TestClient(_build_test_app(repo))

    unknown_cursor = client.get("/articles/?start_after_id=desconhecido").json()["items"]
    assert [a["id"] for a in unknown_cursor] == ["art-3", "art-2", "art-1", "art-undated"]

    no_match = client.get("/articles/?q=inexistente-xyz&pillar=exegese").json()["items"]
    assert no_match == []

    assert isinstance(get_article_repository(), InMemoryArticleRepository)
    assert isinstance(get_article_cache(), SingleFlightCache)
