"""Seed compartilhado para desenvolvimento local (``ENV=development`` sem Firestore)."""

from datetime import UTC, datetime, timedelta

from app.modules.articles.repository import InMemoryArticleRepository
from app.modules.articles.router import get_article_repository
from app.modules.articles.schemas import ArticleRecord, ArticleSummary
from app.modules.bundles.repository import InMemoryBundleRepository
from app.modules.bundles.router import get_bundle_repository
from app.modules.bundles.schemas import BundleRecord, BundleResource, BundleSummary
from app.modules.home.repository import InMemoryHomeRepository
from app.modules.home.router import get_home_repository
from app.modules.home.schemas import HomeStats, HomeSummaryMeta, HomeVideoSummary
from app.modules.seo.repository import (
    InMemorySeoDataRepository,
    SeoArticleEntry,
    SeoBundleEntry,
)
from app.modules.seo.router import get_seo_repo
from app.modules.teen_bases.repository import InMemoryTeenBasesRepository
from app.modules.teen_bases.router import get_teen_bases_repository
from app.modules.teen_bases.schemas import AbracosKpis, TeenBasePublic


def seed_dev_repositories() -> None:
    """Popula repositórios InMemory padrão em desenvolvimento quando vazios."""
    now = datetime(2026, 12, 8, 12, 0, tzinfo=UTC)

    articles_repo = get_article_repository()
    if isinstance(articles_repo, InMemoryArticleRepository) and not articles_repo._records:
        articles_repo._records.extend(
            [
                ArticleRecord(
                    id="art-daniel-7",
                    slug="filho-do-homem-daniel-7",
                    title="O Filho do Homem em Daniel 7 e o Juízo Investigativo",
                    subtitle="Exegese histórico-gramatical de Daniel 7:9-14",
                    summary=(
                        "Análise do contexto aramaico de Daniel 7, dos quatro reinos e da "
                        "entronização do Filho do Homem diante do Ancião de Dias."
                    ),
                    author="Maria Izabela",
                    published_at=now - timedelta(days=2),
                    reading_time_minutes=8,
                    pillar="exegese",
                    books=["Daniel", "Apocalipse"],
                    series_id="serie-profecias",
                    lesson_key="2026-Q4-L10",
                    highlights=[
                        "Daniel 7 é escrito em aramaico imperial",
                        "O Filho do Homem vem sobre as nuvens ao Ancião de Dias",
                    ],
                    content=(
                        "<p>Em Daniel 7, o profeta contempla uma cena de tribunal celestial "
                        "que responde às perseguições dos reinos terrenos.</p>"
                        "<p>O contraste entre as quatro feras que sobem do mar e o Filho do "
                        "Homem que recebe domínio eterno fundamenta a esperança bíblica.</p>"
                    ),
                    is_active=True,
                ),
                ArticleRecord(
                    id="art-joao-graca",
                    slug="graca-sobre-graca-joao-1",
                    title="Graça sobre Graça no Prólogo de João",
                    subtitle="Como o tabernáculo ilumina João 1:14-18",
                    summary=(
                        "Estudo teológico sobre o verbo habitar (eskēnōsen) e a plenitude "
                        "revelada em Cristo aos discípulos."
                    ),
                    author="Matheus Diniz",
                    published_at=now - timedelta(days=6),
                    reading_time_minutes=6,
                    pillar="teologia",
                    books=["João", "Êxodo"],
                    series_id="serie-evangelhos",
                    highlights=[
                        "Eskēnōsen evoca a tenda da congregação no deserto",
                        "Verdade e graça ecoam hesed e emet de Êxodo 34:6",
                    ],
                    content=(
                        "<p>Ao afirmar que o Verbo tabernaculou entre nós, João conecta a "
                        "encarnação à glória do santuário.</p>"
                    ),
                    is_active=True,
                ),
            ]
        )

    bundles_repo = get_bundle_repository()
    if isinstance(bundles_repo, InMemoryBundleRepository) and not bundles_repo._records:
        bundles_repo._records.extend(
            [
                BundleRecord(
                    id="2026-Q4-L10",
                    title="Lição 10 — O Santuário e a Esperança Viva",
                    description=(
                        "Kit semanal completo com slides editáveis, esboço para professores, "
                        "infográfico visual e roteiro para a classe de Adolescentes."
                    ),
                    week_number=10,
                    year=2026,
                    quarter=4,
                    lesson_key="2026-Q4-L10",
                    author="Neila Oliveira",
                    video_id="dQw4w9WgXcQ",
                    resource_types=["slides", "pdf", "infografico", "guia"],
                    resources_count=4,
                    published_at=now - timedelta(days=1),
                    article_content=(
                        "<p>Material de apoio da Lição 10 preparado para fortalecer o estudo "
                        "semanal da Escola Sabatina dos Adolescentes.</p>"
                    ),
                    resources=[
                        BundleResource(
                            title="Slides da Lição 10 (PowerPoint/PDF)",
                            type="slides",
                            url="https://lamed148.com.br/materiais-extras",
                        ),
                        BundleResource(
                            title="Esboço Histórico-Gramatical",
                            type="pdf",
                            url="https://lamed148.com.br/materiais-extras",
                        ),
                        BundleResource(
                            title="Infográfico do Santuário",
                            type="infografico",
                            url="https://lamed148.com.br/materiais-extras",
                        ),
                        BundleResource(
                            title="Guia do Professor",
                            type="guia",
                            url="https://lamed148.com.br/materiais-extras",
                        ),
                    ],
                    is_active=True,
                ),
                BundleRecord(
                    id="2026-Q4-L09",
                    title="Lição 9 — Aliança e Fidelidade nas Escrituras",
                    description="Slides, mapa mental e guia rápido da Lição 9.",
                    week_number=9,
                    year=2026,
                    quarter=4,
                    lesson_key="2026-Q4-L09",
                    author="Neila Oliveira",
                    resource_types=["slides", "pdf", "mapa-mental"],
                    resources_count=3,
                    published_at=now - timedelta(days=8),
                    article_content="<p>Resumo exegético da Lição 9.</p>",
                    is_active=True,
                ),
            ]
        )

    teen_repo = get_teen_bases_repository()
    if isinstance(teen_repo, InMemoryTeenBasesRepository) and not teen_repo._bases:
        teen_repo._bases.extend(
            [
                TeenBasePublic(
                    id="tb-sp-tatui",
                    normalized_key="base-central-tatui-sp",
                    name="Base Teen Central",
                    church_or_district="IASD Central de Tatuí",
                    city="Tatuí",
                    state_code="SP",
                    country_code="BR",
                    hugs_count=48,
                    last_hug_at=now - timedelta(days=1),
                    is_active=True,
                ),
                TeenBasePublic(
                    id="tb-rj-niteroi",
                    normalized_key="base-agape-niteroi-rj",
                    name="Base Ágape",
                    church_or_district="IASD Central de Niterói",
                    city="Niterói",
                    state_code="RJ",
                    country_code="BR",
                    hugs_count=35,
                    last_hug_at=now - timedelta(days=2),
                    is_active=True,
                ),
                TeenBasePublic(
                    id="tb-pt-lisboa",
                    normalized_key="base-luz-lisboa-pt",
                    name="Base Luz do Tejo",
                    church_or_district="IASD Lisboa Central",
                    city="Lisboa",
                    state_code=None,
                    country_code="PT",
                    hugs_count=19,
                    last_hug_at=now - timedelta(days=3),
                    is_active=True,
                ),
            ]
        )
        teen_repo._kpis = AbracosKpis(
            total_hugs=1420,
            total_bases=128,
            ufs_reached=24,
            countries_reached=7,
            uf_counts={"SP": 410, "RJ": 195, "MG": 160, "PR": 120, "BA": 98, "RS": 85},
            international_counts={"PT": 19, "CV": 12, "PY": 8, "US": 14},
            updated_at=now,
        )

    home_repo = get_home_repository()
    if (
        isinstance(home_repo, InMemoryHomeRepository)
        and home_repo._summary_meta.latest_bundle is None
        and isinstance(bundles_repo, InMemoryBundleRepository)
        and isinstance(articles_repo, InMemoryArticleRepository)
        and isinstance(teen_repo, InMemoryTeenBasesRepository)
    ):
        latest_bundle_rec = bundles_repo._records[0] if bundles_repo._records else None
        latest_articles = [
            ArticleSummary.model_validate(rec.model_dump())
            for rec in articles_repo._records[:4]
        ]
        kpis = teen_repo._kpis or AbracosKpis()
        home_repo._summary_meta = HomeSummaryMeta(
            latest_bundle=(
                BundleSummary.model_validate(latest_bundle_rec.model_dump())
                if latest_bundle_rec is not None
                else None
            ),
            latest_articles=latest_articles,
            latest_videos=[
                HomeVideoSummary(
                    id="vid-l10",
                    title="Lição 10 — O Santuário e a Esperança Viva (@Lamed148)",
                    video_id="dQw4w9WgXcQ",
                    thumbnail_url="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
                    is_short=False,
                    quarter_key="2026-Q4",
                    lesson_key="2026-Q4-L10",
                    published_at=now - timedelta(days=1),
                )
            ],
            updated_at=now,
        )
        home_repo._abracos_kpis = kpis
        home_repo._stats = HomeStats(
            total_articles=28,
            total_bundles=44,
            total_videos=386,
            total_shorts=120,
            updated_at=now,
        )

    seo_repo = get_seo_repo()
    if (
        isinstance(seo_repo, InMemorySeoDataRepository)
        and isinstance(articles_repo, InMemoryArticleRepository)
        and not seo_repo.articles
    ):
        seo_repo.articles.extend(
            [
                SeoArticleEntry(
                    id=rec.id,
                    slug=rec.slug,
                    title=rec.title,
                    summary=rec.summary,
                    published_at=(rec.published_at or now).isoformat(),
                    updated_at=(rec.published_at or now).isoformat(),
                )
                for rec in articles_repo._records
            ]
        )
    if (
        isinstance(seo_repo, InMemorySeoDataRepository)
        and isinstance(bundles_repo, InMemoryBundleRepository)
        and not seo_repo.bundles
    ):
        seo_repo.bundles.extend(
            [
                SeoBundleEntry(
                    id=rec.id,
                    updated_at=(rec.published_at or now).isoformat(),
                )
                for rec in bundles_repo._records
            ]
        )
