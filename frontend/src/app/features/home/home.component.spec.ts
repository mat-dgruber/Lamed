import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeoService } from '../../core/seo/seo.service';
import { HomeService, HomeSummary } from '../../core/services/home.service';
import { HomeComponent } from './home.component';
import { HOME_ROUTES } from './home.routes';

function makeSummaryFixture(overrides: Partial<HomeSummary> = {}): HomeSummary {
  return {
    latest_bundle: {
      id: 'bundle-2026-q4-w10',
      title: 'A Graça que Transforma o Coração',
      description: 'Estudo exegético completo sobre Romanos 8 para adolescentes e professores.',
      week_number: 10,
      year: 2026,
      quarter: 4,
      lesson_key: '2026-Q4-L10',
      author: 'Matheus Diniz',
      video_id: 'dQw4w9WgXcQ',
      thumbnail_url: null,
      zip_url: 'https://storage.googleapis.com/lamed-bundles/2026-q4-w10.zip',
      resource_types: ['pdf', 'slides', 'infografico', 'audio'],
      is_active: true,
      published_at: '2026-12-05T10:00:00Z',
    },
    latest_articles: [
      {
        id: 'art-1',
        slug: 'entendendo-roman-8',
        title: 'Entendendo Romanos 8 no Contexto Histórico',
        summary: 'Uma análise lexical de carne e espírito nas cartas paulinas.',
        tags: ['Exegese', 'Romanos'],
        author: 'Maria Izabela',
        is_active: true,
        published_at: '2026-12-04T12:00:00Z',
      },
      {
        id: 'art-2',
        title: 'Dinâmicas para Classe Teen',
        summary: 'Como conduzir debates participativos na Escola Sabatina.',
        tags: ['Escola Sabatina'],
        author: 'Neila Oliveira',
        is_active: true,
        published_at: '2026-12-02T12:00:00Z',
      },
      {
        id: 'art-3',
        slug: 'palavra-lamed-hebraico',
        title: 'O Significado de Lamed no Salmo 119',
        summary: 'A letra que simboliza aprender e ensinar com propósito.',
        tags: ['Teologia'],
        author: 'Matheus Diniz',
        is_active: true,
        published_at: '2026-11-30T12:00:00Z',
      },
    ],
    latest_videos: [
      {
        id: 'vid123456',
        title: 'Lição 10 — Vida no Espírito',
        is_short: false,
        is_active: true,
        published_at: '2026-12-05T09:00:00Z',
      },
      {
        id: 'sht654321',
        title: 'Pílula: O que significa Abba?',
        is_short: true,
        is_active: true,
        published_at: '2026-12-04T09:00:00Z',
      },
      {
        id: 'vid789012',
        title: 'Panorama de Romanos em 8 minutos',
        is_short: false,
        is_active: true,
        published_at: '2026-12-01T09:00:00Z',
      },
    ],
    stats: {
      total_articles: 62,
      total_bundles: 44,
      total_videos: 386,
      total_playlists: 12,
    },
    abracos_kpis: {
      total_hugs: 1420,
      total_bases: 89,
      ufs_reached: 22,
      countries_reached: 5,
      uf_counts: { SP: 300, MG: 180 },
      international_counts: { PT: 12 },
      updated_at: '2026-12-05T12:00:00Z',
    },
    ...overrides,
  };
}

describe('HomeComponent & HOME_ROUTES', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"], link[rel="canonical"]')
      .forEach((el) => el.remove());
  });

  const setup = async (homeServiceMock: { getSummary: ReturnType<typeof vi.fn> }) => {
    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        { provide: HomeService, useValue: homeServiceMock },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(HomeComponent);
    const doc = TestBed.inject(DOCUMENT);
    const seo = TestBed.inject(SeoService);
    fixture.detectChanges();
    return { fixture, doc, seo };
  };

  it('exports HOME_ROUTES pointing to HomeComponent on empty path', async () => {
    expect(HOME_ROUTES.length).toBe(1);
    expect(HOME_ROUTES[0]?.path).toBe('');
    expect(await HOME_ROUTES[0]?.loadComponent?.()).toBe(HomeComponent);
  });

  it('renders Bento Hub sections, KPIs, SculptHero, 3 NotchedCards, 3 VideoFacades, Abracos KPIs and Apoie + 5 Team avatars', async () => {
    const getSummary = vi.fn().mockReturnValue(of(makeSummaryFixture()));
    const { fixture } = await setup({ getSummary });

    const el = fixture.nativeElement as HTMLElement;

    // Topo Bento: single H1 + CTA + 2 dark KPI tiles
    const h1s = el.querySelectorAll('h1');
    expect(h1s.length).toBe(1);
    expect(el.textContent).toContain('Explorar Lição Atual');

    const kpiLinks = el.querySelectorAll('a[href="/materiais-extras"], a[href="/videos"]');
    expect(kpiLinks.length).toBeGreaterThanOrEqual(2);
    expect(el.textContent).toContain('Bundles & Recursos');
    expect(el.textContent).toContain('44');
    expect(el.textContent).toContain('Vídeos @Lamed148');
    expect(el.textContent).toContain('386');

    // SculptHero: bundle ativo + resource types + Abrir Kit da Semana + Baixar Tudo (.ZIP)
    const hero = el.querySelector('lmd-sculpt-hero');
    expect(hero).not.toBeNull();
    expect(hero?.textContent).toContain('A Graça que Transforma o Coração');
    expect(hero?.textContent).toContain('PDF');
    expect(hero?.textContent).toContain('Slides');
    expect(hero?.textContent).toContain('Abrir Kit da Semana');
    const zipLink = hero?.querySelector(
      'a[href="https://storage.googleapis.com/lamed-bundles/2026-q4-w10.zip"]',
    );
    expect(zipLink).not.toBeNull();
    expect(zipLink?.textContent).toContain('Baixar Tudo (.ZIP)');

    // Vitrine de Artigos: 3 NotchedCards linking to /article/:id
    const cards = el.querySelectorAll('lmd-notched-card');
    expect(cards.length).toBe(3);
    expect(el.querySelector('a[href="/article/entendendo-roman-8"]')).not.toBeNull();
    expect(el.querySelector('a[href="/article/art-2"]')).not.toBeNull();
    expect(el.querySelector('a[href="/article/palavra-lamed-hebraico"]')).not.toBeNull();

    // Vídeos em destaque: 3 VideoFacades (plus 1 inside sculpt-hero = 4 total)
    const videoSection = el.querySelector('[data-home-videos]');
    expect(videoSection?.querySelectorAll('lmd-video-facade').length).toBe(3);
    expect(videoSection?.textContent).toContain('Lição 10 — Vida no Espírito');

    // KPI Abracos
    const abracos = el.querySelector('lmd-kpi-abracos');
    expect(abracos).not.toBeNull();
    expect(abracos?.textContent).toContain('1420');
    expect(abracos?.textContent).toContain('22 / 27');
    expect(el.querySelector('a[href="/abracos"]')).not.toBeNull();

    // Banner Apoie + 5 Team Avatars + 55%/45% + Zero PIX
    const apoieBanner = el.querySelector('[data-home-apoie]');
    expect(apoieBanner).not.toBeNull();
    expect(apoieBanner?.textContent).toContain('55%');
    expect(apoieBanner?.textContent).toContain('45%');
    expect(apoieBanner?.textContent?.toLowerCase()).toContain('pix');
    const avatars = apoieBanner?.querySelectorAll('img[src^="/assets/team/"]');
    expect(avatars?.length).toBe(5);
    expect(apoieBanner?.querySelector('a[href="/apoie"]')).not.toBeNull();
    expect(apoieBanner?.querySelector('a[href="/abracos"]')).not.toBeNull();
  });

  it('handles partial fallback gracefully when bundle, articles, videos or zip_url are missing', async () => {
    const partial = makeSummaryFixture({
      latest_bundle: null,
      latest_articles: [],
      latest_videos: [],
    });
    const getSummary = vi.fn().mockReturnValue(of(partial));
    const { fixture } = await setup({ getSummary });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')).not.toBeNull();
    expect(el.querySelector('lmd-sculpt-hero')?.textContent).toContain('Ver todos os bundles');
    expect(el.textContent).not.toContain('Baixar Tudo (.ZIP)');
    expect(el.querySelectorAll('lmd-notched-card').length).toBe(0);
    expect(el.querySelector('[data-home-articles-empty]')).not.toBeNull();
    expect(el.querySelector('[data-home-videos-empty]')).not.toBeNull();
    expect(el.querySelector('lmd-kpi-abracos')).not.toBeNull();
  });

  it('hides zip download button when bundle has no zip_url', async () => {
    const base = makeSummaryFixture();
    const withoutZip = makeSummaryFixture({
      latest_bundle: base.latest_bundle
        ? { ...base.latest_bundle, zip_url: null, video_id: null, thumbnail_url: 'https://lamed148.com.br/thumb.webp' }
        : null,
    });
    const getSummary = vi.fn().mockReturnValue(of(withoutZip));
    const { fixture } = await setup({ getSummary });

    const hero = fixture.nativeElement.querySelector('lmd-sculpt-hero') as HTMLElement;
    expect(hero.textContent).not.toContain('Baixar Tudo (.ZIP)');
    expect(hero.querySelector('img[src="https://lamed148.com.br/thumb.webp"]')).not.toBeNull();
  });

  it('handles edge fallbacks for lesson_key badge, missing media, unknown resource type, missing abracos_kpis and invalid date', async () => {
    const base = makeSummaryFixture();
    const edgeSummary = {
      ...base,
      latest_bundle: {
        id: 'bundle-edge',
        title: 'Kit Especial',
        description: 'Resumo',
        week_number: null,
        year: null,
        quarter: null,
        lesson_key: 'L12',
        author: null,
        video_id: null,
        thumbnail_url: null,
        zip_url: null,
        resource_types: ['ebook'],
        is_active: true,
        published_at: 'data-invalida',
      },
      latest_articles: [
        {
          id: 'art-edge',
          title: 'Artigo Sem Tag',
          summary: 'Resumo',
          tags: [],
          author: 'Lamed',
          is_active: true,
          published_at: 'data-invalida',
        },
      ],
      abracos_kpis: undefined as unknown as HomeSummary['abracos_kpis'],
    } satisfies HomeSummary;

    const getSummary = vi.fn().mockReturnValue(of(edgeSummary));
    const { fixture } = await setup({ getSummary });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Lição L12');
    expect(el.textContent).toContain('EBOOK');
    expect(el.textContent).toContain('Equipe Lamed');
    expect(el.textContent).toContain('data-invalida');
    expect(el.querySelector('lmd-notched-card')?.textContent).toContain('Artigo');
    expect(el.querySelector('lmd-kpi-abracos')).toBeNull();
    expect(el.textContent).toContain('Indicadores em atualização');
  });

  it('shows loading skeleton while pending and discreet error banner with retry on failure', async () => {
    const pending$ = new Subject<HomeSummary>();
    const getSummary = vi.fn().mockReturnValueOnce(pending$.asObservable());
    const { fixture } = await setup({ getSummary });

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('lmd-state-view lmd-skeleton')).not.toBeNull();

    // Now fail and test retry
    const failGet = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })))
      .mockReturnValueOnce(of(makeSummaryFixture()));

    TestBed.resetTestingModule();
    const { fixture: errFixture } = await setup({ getSummary: failGet });
    const errEl = errFixture.nativeElement as HTMLElement;

    const alert = errEl.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain('503');

    const retryBtn = alert?.querySelector('button') as HTMLButtonElement;
    retryBtn.click();
    errFixture.detectChanges();

    expect(failGet).toHaveBeenCalledTimes(2);
    expect(errEl.querySelectorAll('lmd-notched-card').length).toBe(3);
  });

  it('configures SEO meta tags and JSON-LD Organization (@Lamed148) + WebSite (SearchAction)', async () => {
    const getSummary = vi.fn().mockReturnValue(of(makeSummaryFixture()));
    const { doc, seo } = await setup({ getSummary });

    const config = seo.currentConfig();
    expect(config?.path).toBe('/');
    expect(config?.type).toBe('website');

    const canonical = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    expect(canonical?.getAttribute('href')).toBe('https://lamed148.com.br/');

    const jsonLdScripts = doc.head.querySelectorAll('script[type="application/ld+json"]');
    expect(jsonLdScripts.length).toBe(1);

    const parsed = JSON.parse(jsonLdScripts[0]?.textContent ?? '[]') as Record<string, unknown>[];
    expect(Array.isArray(parsed)).toBe(true);

    const org = parsed.find((item) => item['@type'] === 'Organization');
    const website = parsed.find((item) => item['@type'] === 'WebSite');

    expect(org).toBeDefined();
    expect(JSON.stringify(org?.['sameAs'])).toContain('https://www.youtube.com/@Lamed148');
    expect(JSON.stringify(org?.['sameAs'])).toContain('https://www.instagram.com/lamed148/');
    expect(JSON.stringify(org?.['sameAs'])).toContain('https://www.tiktok.com/@lamed148');

    expect(website).toBeDefined();
    const action = website?.['potentialAction'] as Record<string, unknown>;
    expect(action?.['@type']).toBe('SearchAction');
    const target = action?.['target'] as Record<string, unknown>;
    expect(target?.['urlTemplate']).toBe('https://lamed148.com.br/artigos?q={search_term_string}');
  });
});
