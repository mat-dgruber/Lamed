"""Testes unitários do módulo SEO/AEO/GEO (Onda 5A — TDD)."""

import xml.etree.ElementTree as ET

from fastapi.testclient import TestClient

from app.core.cache import SingleFlightCache
from app.core.config import Settings
from app.main import create_app
from app.modules.seo.repository import InMemorySeoDataRepository, SeoArticleEntry, SeoBundleEntry
from app.modules.seo.router import get_seo_cache, get_seo_repo


def test_sitemap_and_rss_are_valid_xml_with_proper_escaping() -> None:
    repo = InMemorySeoDataRepository(
        articles=[
            SeoArticleEntry(
                id="a1",
                title="Fé & Coragem <Teste>",
                summary="Resumo com & e > símbolos",
                published_at="2026-12-08T10:00:00Z",
                updated_at="2026-12-08T10:00:00Z",
            )
        ],
        bundles=[SeoBundleEntry(id="b1", updated_at="2026-12-08T12:00:00Z")],
    )
    app = create_app(Settings(env="development"))
    app.dependency_overrides[get_seo_repo] = lambda: repo
    app.dependency_overrides[get_seo_cache] = lambda: SingleFlightCache(default_ttl_seconds=60)
    client = TestClient(app)

    sitemap = client.get("/sitemap.xml")
    assert sitemap.status_code == 200
    assert "max-age=60" in sitemap.headers["cache-control"]
    root_sm = ET.fromstring(sitemap.text)  # noqa: S314
    locs = [el.text for el in root_sm.iter() if el.tag.endswith("loc")]
    assert "https://lamed148.com.br/abracos" in locs
    assert "https://lamed148.com.br/guia-de-estudos" not in locs
    assert "https://lamed148.com.br/article/a1" in locs
    assert "https://lamed148.com.br/bundle/b1" in locs

    rss = client.get("/rss.xml")
    assert rss.status_code == 200
    root_rss = ET.fromstring(rss.text)  # noqa: S314
    titles = [el.text for el in root_rss.iter("title")]
    assert "Fé & Coragem <Teste>" in titles


def test_llms_txt_and_llms_full_txt_include_v2_routes() -> None:
    client = TestClient(create_app(Settings(env="production")))

    r1 = client.get("/llms.txt")
    assert r1.status_code == 200
    assert "https://lamed148.com.br/abracos" in r1.text
    assert "https://lamed148.com.br/guia-de-estudos" not in r1.text

    r2 = client.get("/llms-full.txt")
    assert r2.status_code == 200
    assert "/abracos" in r2.text
    assert "/guia-de-estudos" not in r2.text
