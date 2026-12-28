import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BundleListResponse } from '../../core/services/bundle.service';
import type { VideoItem, VideoListResponse } from '../../core/services/video.service';
import { VideosPageComponent } from './videos-page.component';
import { VIDEOS_ROUTES } from './videos.routes';

interface VideosResponseWithQuarters extends VideoListResponse {
  available_quarters: string[];
}

const LONG_VIDEOS: VideoItem[] = [
  {
    id: 'vidLong1111',
    title: 'Lição 10 — O Tempo de Deus',
    is_short: false,
    is_active: true,
    published_at: '2026-10-10T12:00:00Z',
    quarter_key: '2026-Q4',
    playlist_title: '4º Trimestre 2026',
    lesson_key: '2026-Q4-L10',
  },
  {
    id: 'vidLong2222',
    title: 'Lição 09 — Esperança Viva',
    is_short: false,
    is_active: true,
    published_at: '2026-10-03T12:00:00Z',
    quarter_key: '2026-Q4',
    playlist_title: '4º Trimestre 2026',
    lesson_key: null,
  },
];

const SHORT_VIDEOS: VideoItem[] = [
  {
    id: 'vidShort111',
    title: 'Pílula 01 — Fé em 60 segundos',
    is_short: true,
    is_active: true,
    published_at: '2026-10-11T12:00:00Z',
    quarter_key: '2026-Q4',
    playlist_title: 'Shorts 2026',
    lesson_key: null,
  },
];

describe('VideosPageComponent', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    document.head
      .querySelectorAll('script[type="application/ld+json"]')
      .forEach((node) => node.remove());
  });

  const setup = async () => {
    await TestBed.configureTestingModule({
      imports: [VideosPageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(VideosPageComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    const doc = TestBed.inject(DOCUMENT);
    fixture.detectChanges();

    return { fixture, httpMock, doc };
  };

  it('exports VIDEOS_ROUTES with VideosPageComponent', async () => {
    expect(VIDEOS_ROUTES).toHaveLength(1);
    expect(VIDEOS_ROUTES[0]?.path).toBe('');
    expect(await VIDEOS_ROUTES[0]?.loadComponent?.()).toBe(VideosPageComponent);
  });

  it('loads Aulas Completas, populates available_quarters, renders 16:9 3-col grid and CollectionPage/ItemList JSON-LD', async () => {
    const { fixture, httpMock, doc } = await setup();

    const req = httpMock.expectOne((r) => r.url === '/api/videos/');
    expect(req.request.params.get('is_short')).toBe('false');
    expect(req.request.params.get('only_active')).toBe('true');

    const response: VideosResponseWithQuarters = {
      items: LONG_VIDEOS,
      next_cursor: 'vidLong2222',
      available_quarters: ['2026-Q4', '2026-Q3'],
      total: 48,
    };
    req.flush(response);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('@Lamed148');
    expect(el.textContent).toContain('48');

    const subscribeLink = el.querySelector(
      'a[href="https://www.youtube.com/@Lamed148?sub_confirmation=1"]',
    );
    expect(subscribeLink).not.toBeNull();

    // 3-column 16:9 grid in Aulas Completas
    const grid = el.querySelector('[data-testid="videos-grid-aulas"]') as HTMLElement;
    expect(grid).not.toBeNull();
    expect(grid.className).toContain('lg:grid-cols-3');
    expect(grid.querySelectorAll('.lmd-video-card')).toHaveLength(1);
    expect(el.querySelectorAll('[data-testid="videos-featured"]')).toHaveLength(1);
    expect(el.querySelector('.aspect-video')).not.toBeNull();

    // Quarter select populated with available_quarters
    const quarterTrigger = el.querySelector('#videos-quarter-select') as HTMLButtonElement;
    quarterTrigger.click();
    fixture.detectChanges();
    const optionTexts = Array.from(el.querySelectorAll('[role="option"]')).map((o) =>
      o.textContent?.trim(),
    );
    expect(optionTexts[0]).toContain('Todos os trimestres');
    expect(optionTexts.some((t) => t?.includes('2026-Q4'))).toBe(true);
    expect(optionTexts.some((t) => t?.includes('2026-Q3'))).toBe(true);
    quarterTrigger.click();
    fixture.detectChanges();

    // JSON-LD CollectionPage + ItemList of VideoObject
    const jsonLdScripts = Array.from(
      doc.head.querySelectorAll('script[type="application/ld+json"][data-lamed-seo="jsonld"]'),
    );
    expect(jsonLdScripts).toHaveLength(1);
    const jsonLd = JSON.parse(jsonLdScripts[0]?.textContent ?? '{}');
    expect(jsonLd['@type']).toBe('CollectionPage');
    expect(jsonLd.mainEntity['@type']).toBe('ItemList');
    expect(jsonLd.mainEntity.numberOfItems).toBe(2);
    expect(jsonLd.mainEntity.itemListElement[0].item['@type']).toBe('VideoObject');
    expect(jsonLd.mainEntity.itemListElement[0].item.embedUrl).toBe(
      'https://www.youtube-nocookie.com/embed/vidLong1111',
    );

    httpMock.verify();
  });

  it('switches tab to Shorts / Pílulas (is_short=true) and renders 4-col 9:16 grid', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const shortsTab = fixture.nativeElement.querySelector('#tab-shorts') as HTMLButtonElement;
    shortsTab.click();
    fixture.detectChanges();

    const req = httpMock.expectOne((r) => r.url === '/api/videos/');
    expect(req.request.params.get('is_short')).toBe('true');
    req.flush({
      items: SHORT_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 1,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(shortsTab.getAttribute('aria-selected')).toBe('true');
    const shortsGrid = el.querySelector('[data-testid="videos-grid-shorts"]') as HTMLElement;
    expect(shortsGrid).not.toBeNull();
    expect(shortsGrid.className).toContain('lg:grid-cols-4');
    expect(el.querySelector('.aspect-\\[9\\/16\\]')).not.toBeNull();
    expect(el.textContent).toContain('Pílula 01 — Fé em 60 segundos');

    httpMock.verify();
  });

  it('filters by quarter_key, searches by title and paginates with start_after_id cursor', async () => {
    vi.useFakeTimers();
    try {
      const { fixture, httpMock } = await setup();

      httpMock.expectOne((r) => r.url === '/api/videos/').flush({
        items: LONG_VIDEOS,
        next_cursor: 'vidLong2222',
        available_quarters: ['2026-Q4', '2026-Q3'],
        total: 24,
      });
      fixture.detectChanges();

      // Paginate next
      const nextBtn = fixture.nativeElement.querySelector(
        'lmd-pagination button[data-dir="next"]',
      ) as HTMLButtonElement;
      nextBtn.click();
      fixture.detectChanges();

      const page2Req = httpMock.expectOne((r) => r.url === '/api/videos/');
      expect(page2Req.request.params.get('start_after_id')).toBe('vidLong2222');
      page2Req.flush({
        items: [LONG_VIDEOS[1]],
        next_cursor: null,
        available_quarters: ['2026-Q4', '2026-Q3'],
        total: 24,
      });
      fixture.detectChanges();

      // Paginate back to page 1 via Previous button
      const prevBtn = fixture.nativeElement.querySelector(
        'lmd-pagination button[data-dir="prev"]',
      ) as HTMLButtonElement;
      expect(prevBtn.disabled).toBe(false);
      prevBtn.click();
      fixture.detectChanges();

      const page1AgainReq = httpMock.expectOne((r) => r.url === '/api/videos/');
      expect(page1AgainReq.request.params.get('start_after_id')).toBeNull();
      page1AgainReq.flush({
        items: LONG_VIDEOS,
        next_cursor: 'vidLong2222',
        available_quarters: ['2026-Q4', '2026-Q3'],
        total: 24,
      });
      fixture.detectChanges();

      // Change quarter_key -> resets cursor
      const quarterTrigger = fixture.nativeElement.querySelector(
        '#videos-quarter-select',
      ) as HTMLButtonElement;
      quarterTrigger.click();
      fixture.detectChanges();
      const q3Opt = Array.from(
        quarterTrigger.closest('lmd-select')!.querySelectorAll('[role="option"]'),
      ).find((o) => o.textContent?.includes('2026-Q3')) as HTMLButtonElement;
      q3Opt.click();
      fixture.detectChanges();

      const quarterReq = httpMock.expectOne((r) => r.url === '/api/videos/');
      expect(quarterReq.request.params.get('quarter_key')).toBe('2026-Q3');
      expect(quarterReq.request.params.get('start_after_id')).toBeNull();
      quarterReq.flush({
        items: [],
        next_cursor: null,
        available_quarters: ['2026-Q4', '2026-Q3'],
        total: 0,
      });
      fixture.detectChanges();

      // Empty state shows "Limpar filtros" button and resets filters
      const clearBtn = Array.from(
        fixture.nativeElement.querySelectorAll('lmd-state-view button'),
      ).find((b) => (b as HTMLButtonElement).textContent?.includes('Limpar filtros')) as HTMLButtonElement;
      expect(clearBtn).toBeDefined();
      clearBtn.click();
      fixture.detectChanges();

      const resetReq = httpMock.expectOne((r) => r.url === '/api/videos/');
      expect(resetReq.request.params.get('quarter_key')).toBeNull();
      resetReq.flush({
        items: LONG_VIDEOS,
        next_cursor: null,
        available_quarters: ['2026-Q4', '2026-Q3'],
        total: 2,
      });
      fixture.detectChanges();

      // Search input
      const searchInput = fixture.nativeElement.querySelector(
        'lmd-search-bar input[type="search"]',
      ) as HTMLInputElement;
      searchInput.value = 'tempo';
      searchInput.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(300);
      fixture.detectChanges();

      const searchReq = httpMock.expectOne((r) => r.url === '/api/videos/');
      expect(searchReq.request.params.get('q')).toBe('tempo');
      searchReq.flush({
        items: [LONG_VIDEOS[0]],
        next_cursor: null,
        available_quarters: ['2026-Q4', '2026-Q3'],
        total: 1,
      });
      fixture.detectChanges();

      httpMock.verify();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens video modal with facade, Watch on YouTube CTA, resolved bundle link and closes on Escape', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    // Open modal via the video card action button
    const playTrigger = fixture.nativeElement.querySelector(
      '.lmd-video-card-action',
    ) as HTMLButtonElement;
    playTrigger.click();
    fixture.detectChanges();

    const bundleReq = httpMock.expectOne((r) => r.url === '/api/bundles/');
    expect(bundleReq.request.params.get('lesson_key')).toBe('2026-Q4-L10');
    const bundleResponse: BundleListResponse = {
      items: [
        {
          id: 'bundle-2026-q4-l10',
          title: 'Kit Lição 10',
          description: 'Slides e PDFs',
          lesson_key: '2026-Q4-L10',
          resource_types: ['pdf', 'slides'],
          is_active: true,
          published_at: '2026-10-10T12:00:00Z',
        },
      ],
      next_cursor: null,
      total: 1,
    };
    bundleReq.flush(bundleResponse);
    fixture.detectChanges();

    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Lição 10 — O Tempo de Deus');

    const facade = dialog.querySelector('lmd-video-facade');
    expect(facade).not.toBeNull();
    const iframe = dialog.querySelector('iframe') as HTMLIFrameElement;
    expect(iframe).not.toBeNull();
    expect(iframe.src).toContain('https://www.youtube-nocookie.com/embed/vidLong1111');

    const watchYt = dialog.querySelector(
      'a[href="https://www.youtube.com/watch?v=vidLong1111"]',
    ) as HTMLAnchorElement;
    expect(watchYt).not.toBeNull();
    expect(watchYt.textContent).toContain('Assistir no YouTube');

    const bundleLink = dialog.querySelector(
      'a[href="/bundle/bundle-2026-q4-l10"]',
    ) as HTMLAnchorElement;
    expect(bundleLink).not.toBeNull();
    expect(bundleLink.textContent).toContain('Baixar Slides & PDFs desta Lição ↗');

    // Escape closes modal and removes iframe
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();

    // Opening second video (lesson_key: null) omits bundle button
    const triggers = fixture.nativeElement.querySelectorAll(
      '.lmd-video-card-action',
    ) as NodeListOf<HTMLButtonElement>;
    triggers[1]?.click();
    fixture.detectChanges();

    const secondDialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(secondDialog).not.toBeNull();
    expect(secondDialog.textContent).not.toContain('Baixar Slides & PDFs desta Lição ↗');

    httpMock.verify();
  });

  it('falls back to /materiais-extras when video has lesson_key but no matching bundle exists', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: [LONG_VIDEOS[0]],
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 1,
    });
    fixture.detectChanges();

    const playTrigger = fixture.nativeElement.querySelector(
      '.lmd-video-card-action',
    ) as HTMLButtonElement;
    playTrigger.click();
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url === '/api/bundles/').flush({
      items: [],
      next_cursor: null,
      total: 0,
    });
    fixture.detectChanges();

    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    const fallbackLink = dialog.querySelector('a[href="/materiais-extras"]') as HTMLAnchorElement;
    expect(fallbackLink).not.toBeNull();
    expect(fallbackLink.textContent).toContain('Baixar Slides & PDFs desta Lição ↗');

    httpMock.verify();
  });

  it('renders error state and retries on failure', async () => {
    const { fixture, httpMock } = await setup();

    httpMock
      .expectOne((r) => r.url === '/api/videos/')
      .flush({ message: 'Erro interno' }, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert).not.toBeNull();
    expect(alert.textContent).toContain('503');

    const retryBtn = alert.querySelector('button') as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="videos-featured"]')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="videos-grid-aulas"] .lmd-video-card'),
    ).toHaveLength(1);
    expect(fixture.nativeElement.querySelectorAll('[data-testid="videos-featured"]')).toHaveLength(1);

    httpMock.verify();
  });

  it('initializes from query params, falls back thumbnail to sddefault on error, and uses /shorts URL in modal', async () => {
    await TestBed.configureTestingModule({
      imports: [VideosPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParams: {
                tab: 'shorts',
                quarter_key: '2026-Q4',
                q: 'Fé',
              },
            },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(VideosPageComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const req = httpMock.expectOne((r) => r.url === '/api/videos/');
    expect(req.request.params.get('is_short')).toBe('true');
    expect(req.request.params.get('quarter_key')).toBe('2026-Q4');
    expect(req.request.params.get('q')).toBe('Fé');
    req.flush({
      items: SHORT_VIDEOS,
      next_cursor: null,
      total: 1,
    });
    fixture.detectChanges();

    const thumb = fixture.nativeElement.querySelector('.lmd-video-card img') as HTMLImageElement;
    expect(thumb.src).toContain('maxresdefault.jpg');
    thumb.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(thumb.src).toContain('sddefault.jpg');

    const playBtn = fixture.nativeElement.querySelector(
      '.lmd-video-card button[aria-label^="Reproduzir:"]',
    ) as HTMLButtonElement;
    playBtn.click();
    fixture.detectChanges();

    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(
      dialog.querySelector('a[href="https://www.youtube.com/shorts/vidShort111"]'),
    ).not.toBeNull();

    httpMock.verify();
  });

  it('highlights the most recent aula as featured only on the first unfiltered page', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: 'vidLong2222',
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const featured = el.querySelector('[data-testid="videos-featured"]');
    expect(featured).not.toBeNull();
    expect(featured?.textContent).toContain('Lição 10 — O Tempo de Deus');

    const toolbar = el.querySelector('[data-testid="videos-toolbar"]') as HTMLElement;
    expect(toolbar.previousElementSibling).toBe(featured?.parentElement);

    const grid = el.querySelector('[data-testid="videos-grid-aulas"]') as HTMLElement;
    expect(grid.querySelectorAll('.lmd-video-card')).toHaveLength(1);
    expect(grid.textContent).not.toContain('Lição 10 — O Tempo de Deus');

    httpMock.verify();
  });

  it('drops the featured block when a quarter filter is active', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const quarterTrigger = fixture.nativeElement.querySelector(
      '#videos-quarter-select',
    ) as HTMLButtonElement;
    quarterTrigger.click();
    fixture.detectChanges();
    const q4Opt = Array.from(
      quarterTrigger.closest('lmd-select')!.querySelectorAll('[role="option"]'),
    ).find((o) => o.textContent?.includes('2026-Q4')) as HTMLButtonElement;
    q4Opt.click();
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="videos-featured"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="videos-grid-aulas"] .lmd-video-card'),
    ).toHaveLength(2);

    httpMock.verify();
  });

  it('renders an editorial header (h1 + text metrics) without the red sculpt hero or side card', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4', '2026-Q3'],
      total: 48,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const h1 = el.querySelector('h1');
    expect(h1?.textContent).toContain('Vídeos & Shorts');
    expect(el.querySelector('lmd-sculpt-hero')).toBeNull();
    expect(el.querySelector('aside[aria-label="Resumo do acervo audiovisual"]')).toBeNull();
    expect(el.textContent).toContain('48 vídeo(s)');
    expect(el.textContent).toContain('2 trimestre(s)');

    httpMock.verify();
  });

  it('offers subscribe, Instagram and TikTok links in the header and the apoie card after the catalog', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const cta = el.querySelector('[data-testid="videos-social-cta"]') as HTMLElement;
    const hrefs = Array.from(cta.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual([
      'https://www.youtube.com/@Lamed148?sub_confirmation=1',
      'https://www.instagram.com/lamed148/',
      'https://www.tiktok.com/@lamed148',
    ]);
    expect(cta.textContent).toContain('Inscrever-se no canal');
    expect(el.textContent).not.toContain('Clube de Membros');

    const apoie = el.querySelector('lmd-apoie-card') as HTMLElement;
    expect(apoie).not.toBeNull();
    expect(
      el.querySelector('[data-testid="videos-toolbar"]')!.compareDocumentPosition(apoie) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    httpMock.verify();
  });

  it('keeps the search and quarter filter in a sticky toolbar', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const toolbar = fixture.nativeElement.querySelector(
      '[data-testid="videos-toolbar"]',
    ) as HTMLElement;
    expect(toolbar).not.toBeNull();
    expect(toolbar.className).toContain('sticky');
    expect(toolbar.querySelector('lmd-search-bar')).not.toBeNull();
    expect(toolbar.querySelector('#videos-quarter-select')).not.toBeNull();
    expect(toolbar.previousElementSibling?.querySelector('[data-testid="videos-featured"]')).not.toBeNull();
    expect(toolbar.querySelector('lmd-tabs')).not.toBeNull();

    httpMock.verify();
  });

  it('renders featured aula as an article card with editorial eyebrow and arrow action', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const featured = el.querySelector('[data-testid="videos-featured"]') as HTMLElement;
    expect(featured.classList).toContain('lmd-video-card');
    expect(featured.classList).toContain('lmd-featured');
    expect(featured.textContent).toContain('Aula · 2026-Q4');
    expect(featured.querySelector('.lmd-video-card-action')).not.toBeNull();
    expect(el.querySelectorAll('.lmd-video-card')).toHaveLength(2);
    expect(el.querySelectorAll('.lmd-video-card-action')).toHaveLength(2);
    expect(el.querySelector('lmd-notched-card')).toBeNull();

    httpMock.verify();
  });

  it('shows Shorts in a 2-col sm grid with the "Short" eyebrow and uniform 9:16 cards', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#tab-shorts') as HTMLButtonElement).click();
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: SHORT_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 1,
    });
    fixture.detectChanges();

    const grid = fixture.nativeElement.querySelector(
      '[data-testid="videos-grid-shorts"]',
    ) as HTMLElement;
    expect(grid.className).toContain('sm:grid-cols-2');
    expect(grid.className).toContain('lg:grid-cols-4');
    expect(grid.textContent).toContain('Short · 2026-Q4');
    expect(fixture.nativeElement.querySelector('[data-testid="videos-featured"]')).toBeNull();

    const thumb = grid.querySelector('.aspect-\\[9\\/16\\]') as HTMLElement;
    expect(thumb).not.toBeNull();
    expect(thumb.className).not.toContain('max-w-');

    httpMock.verify();
  });

  it('keeps the videos grid visible with lmd-refreshing while reloading filters', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();

    fixture.componentInstance.onQuarterChange('2026-Q4');
    fixture.detectChanges();

    const grid = fixture.nativeElement.querySelector('[data-videos-grid]') as HTMLElement;
    expect(grid).not.toBeNull();
    expect(grid.classList.contains('lmd-refreshing')).toBe(true);
    expect(grid.getAttribute('aria-busy')).toBe('true');
    expect(fixture.nativeElement.querySelectorAll('[data-skeleton]').length).toBe(0);

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: LONG_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 2,
    });
    fixture.detectChanges();
    httpMock.verify();
  });

  it('clears videos on tab change and resets videos/totalVideos on load error', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/videos/').flush({
      items: SHORT_VIDEOS,
      next_cursor: null,
      available_quarters: ['2026-Q4'],
      total: 5,
    });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('#tab-shorts') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.videos()).toEqual([]);
    expect(fixture.nativeElement.querySelector('[data-videos-grid]')).toBeNull();

    httpMock
      .expectOne((r) => r.url === '/api/videos/')
      .flush({ message: 'Erro' }, { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    expect(fixture.componentInstance.videos()).toEqual([]);
    expect(fixture.componentInstance.totalVideos()).toBe(0);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    httpMock.verify();
  });

  it('reacts to queryParamMap changes and forwards lesson_key to VideoService.list', async () => {
    const queryParamMap$ = new BehaviorSubject(
      convertToParamMap({ lesson_key: '2027-Q1-L01' }),
    );

    await TestBed.configureTestingModule({
      imports: [VideosPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { queryParams: { lesson_key: '2027-Q1-L01' } },
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(VideosPageComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const req1 = httpMock.expectOne(
      (r) => r.url === '/api/videos/' && r.params.get('lesson_key') === '2027-Q1-L01',
    );
    req1.flush({ items: [LONG_VIDEOS[0]], next_cursor: null, total: 1 });
    fixture.detectChanges();

    queryParamMap$.next(convertToParamMap({ lesson_key: '2027-Q1-L02' }));
    fixture.detectChanges();

    const req2 = httpMock.expectOne(
      (r) => r.url === '/api/videos/' && r.params.get('lesson_key') === '2027-Q1-L02',
    );
    req2.flush({ items: [], next_cursor: null, total: 0 });
    fixture.detectChanges();

    httpMock.verify();
  });
});
