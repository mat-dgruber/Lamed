"""Endpoints dinâmicos de SEO/AEO/GEO (/sitemap.xml, /rss.xml, /llms.txt, /llms-full.txt)."""

from html import escape
from typing import Annotated

from fastapi import APIRouter, Depends, Response

from app.core.cache import SingleFlightCache
from app.core.firestore_client import should_use_firestore
from app.core.vertical import Vertical
from app.modules.seo.repository import (
    FirestoreSeoDataRepository,
    InMemorySeoDataRepository,
    SeoArticleEntry,
    SeoBundleEntry,
    SeoDataRepository,
)

SITE_URL = "https://lamed148.com.br"
_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600"

_STATIC_PATHS = [
    ("/", "daily", "1.0"),
    ("/artigos", "daily", "0.9"),
    ("/materiais-extras", "weekly", "0.9"),
    ("/videos", "weekly", "0.8"),
    ("/abracos", "weekly", "0.8"),
    ("/exploradores", "daily", "1.0"),
    ("/exploradores/artigos", "daily", "0.9"),
    ("/exploradores/materiais-extras", "weekly", "0.9"),
    ("/exploradores/videos", "weekly", "0.8"),
    ("/exploradores/guia-de-estudos", "weekly", "0.9"),
    ("/exploradores/apoie", "monthly", "0.6"),
    ("/sobre", "monthly", "0.7"),
    ("/apoie", "monthly", "0.6"),
    ("/contato", "monthly", "0.5"),
    ("/siga-nos", "monthly", "0.5"),
]

_LLMS_TXT = """# Lamed - Estudos Bíblicos, Teologia e Lição da Escola Sabatina

> Lamed é um ecossistema educacional e teológico brasileiro dedicado ao estudo das Escrituras,
> com exegeses bíblicas, guias da Lição da Escola Sabatina, trilhas e vídeos explicativos.

## Seções Principais
- [Artigos Teológicos](https://lamed148.com.br/artigos): Exegese e aplicação prática.
- [Materiais Extras](https://lamed148.com.br/materiais-extras): Kits semanais (PDF, slides, áudio).
- [Vídeos e Shorts](https://lamed148.com.br/videos): Aulas semanais e Shorts de @Lamed148.
- [Abraços e Ranking Teen](https://lamed148.com.br/abracos): Mapa (27 UFs), mundo e Bases Teen.
- [Exploradores](https://lamed148.com.br/exploradores): Vertical pré-adolescentes (10–12 anos).
- [Sobre o Lamed](https://lamed148.com.br/sobre): História, manifesto Lamed e equipe editorial.
- [Apoie](https://lamed148.com.br/apoie): Transparência (55% social / 45% operação) via YouTube.

## Recursos de Indexação e Dados
- [Sitemap XML](https://lamed148.com.br/sitemap.xml)
- [Feed RSS](https://lamed148.com.br/rss.xml)
- [Documentação Estendida para IAs](https://lamed148.com.br/llms-full.txt)
"""

_LLMS_FULL_TXT = """# Lamed - Base de Conhecimento Teológico (llms-full.txt)

> O Lamed (lamed148.com.br / @Lamed148) é uma plataforma educacional voltada ao estudo bíblico
> exegético e ao apoio semanal da Lição da Escola Sabatina dos Adolescentes e Jovens, além da
> vertical Exploradores para pré-adolescentes (10–12 anos).

## Rotas Públicas
- `/` — Página inicial (Bundle da semana, últimos artigos, vídeos e impacto)
- `/artigos` e `/article/:id` — Artigos teológicos (4 pilares editoriais)
- `/materiais-extras` e `/bundle/:id` — Kits semanais com download `.zip` e recursos didáticos
- `/videos` — Aulas completas e Shorts organizados por trimestre (27 playlists desde 2020)
- `/abracos` — Mapa interativo das 27 UFs, abraços pelo mundo e ranking de Bases Teen
- `/exploradores` — Vertical Exploradores (pré-adolescentes 10–12 anos): artigos, vídeos e kits
- `/exploradores/artigos`, `/exploradores/article/:id`, `/exploradores/bundle/:id`
- `/sobre`, `/apoie`, `/contato`, `/siga-nos`, `/termos-de-uso`, `/politica-de-privacidade`
"""

_default_repo = InMemorySeoDataRepository()
_default_firestore_repo = FirestoreSeoDataRepository()
_default_cache = SingleFlightCache(default_ttl_seconds=300, jitter_ratio=0.1)


def get_seo_repo() -> SeoDataRepository:
    if should_use_firestore():
        return _default_firestore_repo
    return _default_repo


def get_seo_cache() -> SingleFlightCache:
    return _default_cache


def _vertical_prefix(vertical: Vertical) -> str:
    return "/exploradores" if vertical == "exploradores" else ""


def _article_url(art: SeoArticleEntry) -> str:
    prefix = _vertical_prefix(art.vertical)
    return f"{SITE_URL}{prefix}/article/{escape(art.slug or art.id)}"


def _bundle_url(bnd: SeoBundleEntry) -> str:
    prefix = _vertical_prefix(bnd.vertical)
    return f"{SITE_URL}{prefix}/bundle/{escape(bnd.id)}"


def _build_sitemap_xml(articles: list[SeoArticleEntry], bundles: list[SeoBundleEntry]) -> str:
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for path, freq, priority in _STATIC_PATHS:
        lines.extend(
            [
                "  <url>",
                f"    <loc>{escape(SITE_URL + path)}</loc>",
                f"    <changefreq>{freq}</changefreq>",
                f"    <priority>{priority}</priority>",
                "  </url>",
            ]
        )
    for art in articles:
        loc = _article_url(art)
        lines.extend(
            [
                "  <url>",
                f"    <loc>{loc}</loc>",
                f"    <lastmod>{escape(art.updated_at)}</lastmod>",
                "    <changefreq>weekly</changefreq>",
                "    <priority>0.8</priority>",
                "  </url>",
            ]
        )
    for bnd in bundles:
        loc = _bundle_url(bnd)
        lines.extend(
            [
                "  <url>",
                f"    <loc>{loc}</loc>",
                f"    <lastmod>{escape(bnd.updated_at)}</lastmod>",
                "    <changefreq>weekly</changefreq>",
                "    <priority>0.8</priority>",
                "  </url>",
            ]
        )
    lines.append("</urlset>")
    return "\n".join(lines)


def _build_rss_xml(articles: list[SeoArticleEntry]) -> str:
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<rss version="2.0">',
        "  <channel>",
        "    <title>Lamed - Estudos Bíblicos Profundos</title>",
        f"    <link>{SITE_URL}</link>",
        "    <description>Artigos exegéticos e estudos bíblicos do Projeto Lamed.</description>",
        "    <language>pt-BR</language>",
    ]
    for art in articles[:20]:
        link = _article_url(art)
        lines.extend(
            [
                "    <item>",
                f"      <title>{escape(art.title)}</title>",
                f"      <link>{link}</link>",
                f"      <guid>{link}</guid>",
                f"      <pubDate>{escape(art.published_at)}</pubDate>",
                f"      <description>{escape(art.summary)}</description>",
                "    </item>",
            ]
        )
    lines.extend(["  </channel>", "</rss>"])
    return "\n".join(lines)


router = APIRouter(tags=["seo"])


@router.get("/sitemap.xml", include_in_schema=False)
async def get_sitemap(
    repo: Annotated[SeoDataRepository, Depends(get_seo_repo)],
    cache: Annotated[SingleFlightCache, Depends(get_seo_cache)],
) -> Response:
    async def _load() -> str:
        articles = await repo.list_active_articles()
        bundles = await repo.list_active_bundles()
        return _build_sitemap_xml(articles, bundles)

    xml = await cache.get_or_set("seo:sitemap.xml", _load)
    return Response(
        content=xml,
        media_type="application/xml; charset=utf-8",
        headers={"Cache-Control": _CACHE_CONTROL},
    )


@router.get("/rss.xml", include_in_schema=False)
async def get_rss(
    repo: Annotated[SeoDataRepository, Depends(get_seo_repo)],
    cache: Annotated[SingleFlightCache, Depends(get_seo_cache)],
) -> Response:
    async def _load() -> str:
        articles = await repo.list_active_articles()
        return _build_rss_xml(articles)

    xml = await cache.get_or_set("seo:rss.xml", _load)
    return Response(
        content=xml,
        media_type="application/rss+xml; charset=utf-8",
        headers={"Cache-Control": _CACHE_CONTROL},
    )


@router.get("/llms.txt", include_in_schema=False)
async def get_llms_txt() -> Response:
    return Response(
        content=_LLMS_TXT,
        media_type="text/plain; charset=utf-8",
        headers={"Cache-Control": _CACHE_CONTROL},
    )


@router.get("/llms-full.txt", include_in_schema=False)
async def get_llms_full_txt() -> Response:
    return Response(
        content=_LLMS_FULL_TXT,
        media_type="text/plain; charset=utf-8",
        headers={"Cache-Control": _CACHE_CONTROL},
    )
