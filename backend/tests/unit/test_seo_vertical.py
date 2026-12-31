"""Testes unitários de SEO multi-vertical (sitemap.xml, rss.xml, llms.txt, llms-full.txt)."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.core.vertical import DEFAULT_VERTICAL
from app.main import create_app
from app.modules.seo.repository import (
    FirestoreSeoDataRepository,
    InMemorySeoDataRepository,
    SeoArticleEntry,
    SeoBundleEntry,
)
from app.modules.seo.router import get_seo_cache, get_seo_repo


class _FakeDoc:
    def __init__(self, doc_id: str, data: dict[str, Any]) -> None:
        self.id = doc_id
        self._data = data

    def to_dict(self) -> dict[str, Any]:
        return dict(self._data)


class _FakeQuery:
    def __init__(self, docs: list[_FakeDoc]) -> None:
        self._docs = docs

    def where(self, field: str, op: str, value: Any) -> _FakeQuery:  # noqa: ARG002
        return self

    def stream(self) -> list[_FakeDoc]:
        return list(self._docs)


class _FakeFirestore:
    def __init__(self, collections: dict[str, list[_FakeDoc]]) -> None:
        self._collections = collections

    def collection(self, name: str) -> _FakeQuery:
        return _FakeQuery(self._collections.get(name, []))


def _make_client(repo: InMemorySeoDataRepository) -> TestClient:
    app = create_app(Settings(env="development"))
    app.dependency_overrides[get_seo_repo] = lambda: repo
    app.dependency_overrides[get_seo_cache] = lambda: SingleFlightCache(default_ttl_seconds=60)
    return TestClient(app)


def test_seo_entries_default_to_adolescentes() -> None:
    article = SeoArticleEntry(
        id="a1",
        title="Artigo",
        summary="Resumo",
        published_at="2026-12-08T10:00:00Z",
        updated_at="2026-12-08T10:00:00Z",
    )
    bundle = SeoBundleEntry(id="b1", updated_at="2026-12-08T12:00:00Z")

    assert article.vertical == DEFAULT_VERTICAL == "adolescentes"
    assert bundle.vertical == DEFAULT_VERTICAL == "adolescentes"


@pytest.mark.asyncio
async def test_firestore_seo_repository_populates_vertical_with_default() -> None:
    fake_db = _FakeFirestore(
        {
            "articles": [
                _FakeDoc(
                    "art-exp",
                    {
                        "title": "Exploradores",
                        "summary": "Resumo exp",
                        "published_at": "2026-12-01T10:00:00Z",
                        "updated_at": "2026-12-02T10:00:00Z",
                        "slug": "art-exp-slug",
                        "vertical": "exploradores",
                    },
                ),
                _FakeDoc(
                    "art-legacy",
                    {
                        "title": "Legado",
                        "summary": "Sem vertical",
                        "published_at": "2026-12-01T10:00:00Z",
                    },
                ),
                _FakeDoc(
                    "art-empty",
                    {
                        "title": "Vazio",
                        "summary": "Vertical vazia",
                        "published_at": "2026-12-01T10:00:00Z",
                        "vertical": "",
                    },
                ),
            ],
            "bundles": [
                _FakeDoc(
                    "bnd-exp",
                    {"updated_at": "2026-12-03T10:00:00Z", "vertical": "exploradores"},
                ),
                _FakeDoc(
                    "bnd-legacy",
                    {"published_at": "2026-12-04T10:00:00Z", "vertical": None},
                ),
            ],
        }
    )
    repo = FirestoreSeoDataRepository(client=fake_db)

    articles = await repo.list_active_articles()
    bundles = await repo.list_active_bundles()

    assert [a.vertical for a in articles] == ["exploradores", "adolescentes", "adolescentes"]
    assert [b.vertical for b in bundles] == ["exploradores", "adolescentes"]


@pytest.mark.asyncio
async def test_firestore_seo_repository_normalizes_case_whitespace_and_skips_invalid(
    caplog: pytest.LogCaptureFixture,
) -> None:
    fake_db = _FakeFirestore(
        {
            "articles": [
                _FakeDoc(
                    "art-spaces",
                    {
                        "title": "Espaços",
                        "summary": "S",
                        "published_at": "2026-12-01T10:00:00Z",
                        "vertical": "   ",
                    },
                ),
                _FakeDoc(
                    "art-upper",
                    {
                        "title": "Upper",
                        "summary": "S",
                        "published_at": "2026-12-02T10:00:00Z",
                        "vertical": "EXPLORADORES",
                    },
                ),
                _FakeDoc(
                    "art-kids",
                    {
                        "title": "Kids Inválido",
                        "summary": "S",
                        "published_at": "2026-12-03T10:00:00Z",
                        "vertical": "kids",
                    },
                ),
            ],
            "bundles": [
                _FakeDoc(
                    "bnd-spaces",
                    {"updated_at": "2026-12-01T10:00:00Z", "vertical": "   "},
                ),
                _FakeDoc(
                    "bnd-upper",
                    {"updated_at": "2026-12-02T10:00:00Z", "vertical": "EXPLORADORES"},
                ),
                _FakeDoc(
                    "bnd-kids",
                    {"updated_at": "2026-12-03T10:00:00Z", "vertical": "kids"},
                ),
            ],
        }
    )
    repo = FirestoreSeoDataRepository(client=fake_db)

    with caplog.at_level("WARNING"):
        articles = await repo.list_active_articles()
        bundles = await repo.list_active_bundles()

    assert [(a.id, a.vertical) for a in articles] == [
        ("art-spaces", "adolescentes"),
        ("art-upper", "exploradores"),
    ]
    assert [(b.id, b.vertical) for b in bundles] == [
        ("bnd-spaces", "adolescentes"),
        ("bnd-upper", "exploradores"),
    ]
    assert any("art-kids" in rec.message for rec in caplog.records)
    assert any("bnd-kids" in rec.message for rec in caplog.records)


def test_sitemap_includes_exploradores_static_routes_and_canonical_urls() -> None:
    repo = InMemorySeoDataRepository(
        articles=[
            SeoArticleEntry(
                id="a-teen",
                title="Artigo Teen",
                summary="Resumo Teen",
                published_at="2026-12-08T10:00:00Z",
                updated_at="2026-12-08T10:00:00Z",
                slug="artigo-teen",
                vertical="adolescentes",
            ),
            SeoArticleEntry(
                id="a-exp",
                title="Artigo Exploradores",
                summary="Resumo Exp",
                published_at="2026-12-09T10:00:00Z",
                updated_at="2026-12-09T10:00:00Z",
                slug="artigo-exploradores",
                vertical="exploradores",
            ),
        ],
        bundles=[
            SeoBundleEntry(
                id="b-teen",
                updated_at="2026-12-08T12:00:00Z",
                vertical="adolescentes",
            ),
            SeoBundleEntry(
                id="b-exp",
                updated_at="2026-12-09T12:00:00Z",
                vertical="exploradores",
            ),
        ],
    )
    client = _make_client(repo)

    resp = client.get("/sitemap.xml")
    assert resp.status_code == 200
    root = ET.fromstring(resp.text)  # noqa: S314
    locs = {el.text for el in root.iter() if el.tag.endswith("loc")}

    expected_static = {
        "https://lamed148.com.br/exploradores",
        "https://lamed148.com.br/exploradores/videos",
        "https://lamed148.com.br/exploradores/guia-de-estudos",
        "https://lamed148.com.br/exploradores/materiais-extras",
        "https://lamed148.com.br/exploradores/artigos",
    }
    assert expected_static.issubset(locs)

    assert "https://lamed148.com.br/article/artigo-teen" in locs
    assert "https://lamed148.com.br/exploradores/article/artigo-teen" not in locs

    assert "https://lamed148.com.br/exploradores/article/artigo-exploradores" in locs
    assert "https://lamed148.com.br/article/artigo-exploradores" not in locs

    assert "https://lamed148.com.br/bundle/b-teen" in locs
    assert "https://lamed148.com.br/exploradores/bundle/b-teen" not in locs

    assert "https://lamed148.com.br/exploradores/bundle/b-exp" in locs
    assert "https://lamed148.com.br/bundle/b-exp" not in locs


def test_rss_emits_canonical_vertical_urls() -> None:
    repo = InMemorySeoDataRepository(
        articles=[
            SeoArticleEntry(
                id="a-teen",
                title="Artigo Teen",
                summary="Resumo Teen",
                published_at="2026-12-08T10:00:00Z",
                updated_at="2026-12-08T10:00:00Z",
                slug="artigo-teen",
                vertical="adolescentes",
            ),
            SeoArticleEntry(
                id="a-exp",
                title="Artigo Exploradores",
                summary="Resumo Exp",
                published_at="2026-12-09T10:00:00Z",
                updated_at="2026-12-09T10:00:00Z",
                slug="artigo-exploradores",
                vertical="exploradores",
            ),
        ],
    )
    client = _make_client(repo)

    resp = client.get("/rss.xml")
    assert resp.status_code == 200
    root = ET.fromstring(resp.text)  # noqa: S314

    items = list(root.iter("item"))
    assert len(items) == 2

    links = [item.findtext("link") for item in items]
    guids = [item.findtext("guid") for item in items]

    assert "https://lamed148.com.br/article/artigo-teen" in links
    assert "https://lamed148.com.br/exploradores/article/artigo-exploradores" in links
    assert "https://lamed148.com.br/article/artigo-exploradores" not in links
    assert links == guids


def test_llms_txt_and_llms_full_txt_mention_exploradores_vertical() -> None:
    client = TestClient(create_app(Settings(env="production")))

    r1 = client.get("/llms.txt")
    assert r1.status_code == 200
    assert "/exploradores" in r1.text
    assert "10–12 anos" in r1.text or "10-12 anos" in r1.text

    r2 = client.get("/llms-full.txt")
    assert r2.status_code == 200
    assert "/exploradores" in r2.text
    assert "10–12 anos" in r2.text or "10-12 anos" in r2.text
