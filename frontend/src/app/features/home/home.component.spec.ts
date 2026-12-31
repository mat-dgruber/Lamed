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

  it('renders all 6 sections: unified header with icon theme switcher, slogan hero + weekly cover, 3 portals, weekly kit, magazine articles, wine videos, abracos KPIs and apoie + 5 team avatars', async () => {
    const getSummary = vi.fn().mockReturnValue(of(makeSummaryFixture()));
    const { fixture } = await setup({ getSummary });
    const el = fixture.nativeElement as HTMLElement;

    // Unified header with nav, iconOnly theme switcher, and Apoie pill
    expect(el.querySelector('header nav[aria-label="Navegação principal"]')).not.toBeNull();
    expect(el.querySelector('header lmd-theme-switcher button')).not.toBeNull();
    expect(el.querySelector('header a[href="/apoie"]')).not.toBeNull();

    // Single H1 with official Lamed slogan + Weekly cover card
    const h1s = el.querySelectorAll('h1');
    expect(h1s.length).toBe(1);
    expect(h1s[0]?.textContent).toContain('Onde você estuda a Bíblia de um jeito diferenciado');
    expect(el.textContent).toContain('Lição em Destaque da Semana');
    expect(el.querySelector('lmd-home-hero img[fetchpriority="high"]')).not.toBeNull();

    // 3 Portals in Peça 2 (Artigos, Vídeos, Abraços) with counts
    expect(el.textContent).toContain('62');
    expect(el.textContent).toContain('386');
    expect(el.textContent).toContain('1.420');

    // Weekly kit section with resources, zip link, and interactive VideoFacade
    const kit = el.querySelector('lmd-home-weekly-kit') as HTMLElement;
    expect(kit.textContent).toContain('A Graça que Transforma o Coração');
    expect(kit.textContent).toContain('Lição 10 · 4º Trim 2026');
    expect(kit.textContent).toContain('PDF');
    expect(kit.textContent).toContain('Slides');
    expect(
      kit.querySelector('a[href="https://storage.googleapis.com/lamed-bundles/2026-q4-w10.zip"]'),
    ).not.toBeNull();
    expect(kit.querySelector('lmd-video-facade')).not.toBeNull();

    // Articles linking to /article/:slugOrId
    expect(el.querySelector('a[href="/article/entendendo-roman-8"]')).not.toBeNull();
    expect(el.querySelector('a[href="/article/art-2"]')).not.toBeNull();
    expect(el.querySelector('a[href="/article/palavra-lamed-hebraico"]')).not.toBeNull();

    // Videos band with 3 VideoFacades
    const videoSection = el.querySelector('[data-home-videos]') as HTMLElement;
    expect(videoSection.querySelectorAll('lmd-video-facade').length).toBe(2);
    expect(videoSection.querySelectorAll('[data-home-shorts] a[href^="https://www.youtube.com/shorts/"]').length).toBe(1);
    expect(videoSection.textContent).toContain('Lição 10 — Vida no Espírito');

    // Mapa de Abraços KPIs
    expect(el.textContent).toContain('22 / 27');
    expect(el.textContent).toContain('89');
    expect(el.querySelector('a[href="/abracos"]')).not.toBeNull();

    // Apoie + 5 Team avatars + transparency
    const apoie = el.querySelector('[data-home-apoie]') as HTMLElement;
    expect(apoie.textContent).toContain('55%');
    expect(apoie.textContent).toContain('45%');
    expect(apoie.querySelectorAll('img[src^="/assets/team/"]').length).toBe(5);
    expect(apoie.querySelector('a[href="/apoie"]')).not.toBeNull();
    expect(apoie.querySelector('a[href="/sobre"]')).not.toBeNull();
  });

  it('handles partial fallback gracefully when bundle, articles and videos are missing', async () => {
    const partial = makeSummaryFixture({
      latest_bundle: null,
      latest_articles: [],
      latest_videos: [],
    });
    const getSummary = vi.fn().mockReturnValue(of(partial));
    const { fixture } = await setup({ getSummary });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('h1')).not.toBeNull();
    expect(el.querySelector('lmd-home-weekly-kit')?.textContent).toContain('Ver todos os bundles');
    expect(el.textContent).not.toContain('Baixar Tudo (.ZIP)');
    expect(el.querySelector('[data-home-articles-empty]')).not.toBeNull();
    expect(el.querySelector('[data-home-videos-empty]')).not.toBeNull();
  });

  it('hides zip link and renders thumbnail_url when bundle has no video_id or zip_url', async () => {
    const base = makeSummaryFixture();
    const withoutZip = makeSummaryFixture({
      latest_bundle: base.latest_bundle
        ? {
            ...base.latest_bundle,
            zip_url: null,
            video_id: null,
            thumbnail_url: 'https://lamed148.com.br/thumb.webp',
          }
        : null,
    });
    const getSummary = vi.fn().mockReturnValue(of(withoutZip));
    const { fixture } = await setup({ getSummary });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).not.toContain('Baixar Tudo (.ZIP)');
    expect(
      el.querySelector('lmd-home-weekly-kit img[src="https://lamed148.com.br/thumb.webp"]'),
    ).not.toBeNull();
    expect(
      el.querySelector('lmd-home-hero img[src="https://lamed148.com.br/thumb.webp"]'),
    ).not.toBeNull();
  });

  it('usa sempre o penúltimo vídeo no card Vídeos do hero, mesmo quando bundle tem outro video_id', async () => {
    const base = makeSummaryFixture();
    const withDifferentBundle = makeSummaryFixture({
      latest_bundle: base.latest_bundle
        ? { ...base.latest_bundle, video_id: 'older-bundle-video' }
        : null,
      latest_videos: [
        {
          id: 'vid-newest',
          video_id: 'vid-newest',
          title: 'Lição 1 — 1TRI27 (mais novo)',
          is_short: false,
          is_active: true,
          published_at: '2026-12-30T14:58:06Z',
        },
        {
          id: 'vid-penultimo',
          video_id: 'vid-penultimo',
          title: 'Lição 13 — 4TRI26 (penúltimo)',
          is_short: false,
          is_active: true,
          published_at: '2026-12-24T18:45:36Z',
        },
        {
          id: 'vid-antepenultimo',
          video_id: 'vid-antepenultimo',
          title: 'Lição 12 — 4TRI26 (antepenúltimo)',
          is_short: false,
          is_active: true,
          published_at: '2026-12-17T14:58:09Z',
        },
      ],
    });
    const getSummary = vi.fn().mockReturnValue(of(withDifferentBundle));
    const { fixture } = await setup({ getSummary });
    const el = fixture.nativeElement as HTMLElement;

    const videosPortalImg = el.querySelector('lmd-home-hero a[href="/videos"] img');
    expect(videosPortalImg?.getAttribute('src')).toBe(
      'https://i.ytimg.com/vi/vid-penultimo/hqdefault.jpg',
    );
  });

  it('usa o único vídeo disponível no card Vídeos quando houver apenas 1 vídeo', async () => {
    const onlyOne = makeSummaryFixture({
      latest_videos: [
        {
          id: 'vid-only',
          video_id: 'vid-only',
          title: 'Único vídeo',
          is_short: false,
          is_active: true,
          published_at: '2026-12-30T14:58:06Z',
        },
      ],
    });
    const getSummary = vi.fn().mockReturnValue(of(onlyOne));
    const { fixture } = await setup({ getSummary });
    const el = fixture.nativeElement as HTMLElement;

    const videosPortalImg = el.querySelector('lmd-home-hero a[href="/videos"] img');
    expect(videosPortalImg?.getAttribute('src')).toBe(
      'https://i.ytimg.com/vi/vid-only/hqdefault.jpg',
    );
  });

  it('aplica cantos assimétricos nas miniaturas, mapa decorativo e espaçamento de faixas (v4)', async () => {
    const getSummary = vi.fn().mockReturnValue(of(makeSummaryFixture()));
    const { fixture } = await setup({ getSummary });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-home-videos] .lmd-video-thumb-featured')).not.toBeNull();
    expect(el.querySelectorAll('[data-home-videos] .lmd-video-thumb-side').length).toBe(1);

    const abracosMap = el.querySelector('lmd-home-community-apoie section[aria-labelledby="home-abracos-title"] > svg');
    expect(abracosMap?.getAttribute('aria-hidden')).toBe('true');
    expect(abracosMap?.classList.contains('opacity-30')).toBe(true);

    const sections = el.querySelector('lmd-state-view .space-y-16');
    expect(sections?.classList.contains('lg:space-y-24')).toBe(true);
    expect(sections?.classList.contains('sm:space-y-20')).toBe(false);
  });

  it('handles edge fallbacks for lesson_key badge, unknown resource type, missing abracos_kpis and invalid date', async () => {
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
    expect(el.textContent).toContain('Indicadores em atualização');
  });

  it('shows loading skeleton while pending and error banner with retry on failure', async () => {
    const pending$ = new Subject<HomeSummary>();
    const getSummary = vi.fn().mockReturnValueOnce(pending$.asObservable());
    const { fixture } = await setup({ getSummary });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('lmd-state-view lmd-skeleton')).not.toBeNull();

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
    expect(errEl.querySelector('a[href="/article/entendendo-roman-8"]')).not.toBeNull();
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

  it('does not suppress focus outline on hero CTAs', async () => {
    // Arrange
    const { fixture } = await setup({ getSummary: vi.fn(() => of(makeSummaryFixture())) });

    // Act
    await fixture.whenStable();

    // Assert
    const ctas = fixture.nativeElement.querySelectorAll(
      'section[aria-labelledby="home-hero-title"] a, section[aria-labelledby="home-hero-title"] button',
    );
    expect(ctas.length).toBeGreaterThan(0);
    for (const el of ctas) {
      expect(el.className).not.toMatch(/(^|\s)(focus(-visible)?:)?outline-none(\s|$)/);
    }
  });
});
