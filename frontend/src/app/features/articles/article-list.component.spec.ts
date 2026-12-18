import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArticleListComponent } from './article-list.component';
import { ARTICLES_ROUTES } from './articles.routes';

describe('ArticleListComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const setup = async (initialUrl = '/artigos') => {
    await TestBed.configureTestingModule({
      imports: [ArticleListComponent],
      providers: [
        provideRouter(ARTICLES_ROUTES),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl(initialUrl);

    const httpMock = TestBed.inject(HttpTestingController);
    const doc = TestBed.inject(DOCUMENT);
    const fixture = TestBed.createComponent(ArticleListComponent);
    fixture.detectChanges();

    return { fixture, httpMock, router, doc };
  };

  it('loads articles, renders sculpt hero, 3-column notched cards, and emits CollectionPage + ItemList JSON-LD', async () => {
    const { fixture, httpMock, doc } = await setup();

    const req = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(req.request.params.get('limit')).toBe('12');

    req.flush({
      items: [
        {
          id: 'art-1',
          slug: 'alianca-no-sinai',
          title: 'A Aliança no Sinai',
          summary: 'Estudo exegético sobre Êxodo 19.',
          tags: ['Êxodo'],
          author: 'Maria Izabela',
          is_active: true,
          published_at: '2026-12-01T10:00:00Z',
          reading_time_minutes: 6,
          pillar: 'exegese',
          books: ['Êxodo'],
          series_id: 'pentateuco',
        },
        {
          id: 'art-2',
          title: 'Esperança em Daniel',
          summary: 'Lição semanal da Escola Sabatina.',
          tags: ['Profecia'],
          author: 'Lamed',
          is_active: true,
          published_at: '2026-11-28T10:00:00Z',
          reading_time_minutes: 4,
          pillar: 'escola-sabatina',
          books: ['Daniel'],
        },
      ],
      next_cursor: 'art-2',
      total: 14,
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Artigos Teológicos');
    expect(el.textContent).toContain('Último artigo em destaque');
    expect(el.querySelectorAll('[data-articles-grid] > article.lmd-article-card').length).toBe(1);
    expect(el.textContent).toContain('A Aliança no Sinai');
    expect(el.textContent).toContain('Exegese & Hermenêutica');
    expect(el.textContent).toContain('6 min de leitura');
    expect(el.querySelector('img[src="/assets/team/maria-izabela.jpg"]')).not.toBeNull();

    // Advanced filters collapsed by default, open on button click
    const filtersPanel = el.querySelector('#advanced-article-filters') as HTMLElement;
    expect(filtersPanel.getAttribute('data-open')).toBe('false');
    const toggleBtn = el.querySelector('button[data-toggle-filters]') as HTMLButtonElement;
    expect(toggleBtn).not.toBeNull();
    toggleBtn.click();
    fixture.detectChanges();
    expect(filtersPanel.getAttribute('data-open')).toBe('true');

    const jsonLdScripts = Array.from(
      doc.head.querySelectorAll('script[type="application/ld+json"][data-lamed-seo="jsonld"]'),
    );
    expect(jsonLdScripts.length).toBe(1);
    const parsedJsonLd = JSON.parse(jsonLdScripts[0]?.textContent ?? '[]') as Array<
      Record<string, unknown>
    >;
    expect(parsedJsonLd.some((entry) => entry['@type'] === 'CollectionPage')).toBe(true);
    const itemList = parsedJsonLd.find((entry) => entry['@type'] === 'ItemList');
    expect(itemList).toBeDefined();
    expect((itemList?.['itemListElement'] as unknown[]).length).toBe(2);

    httpMock.verify();
  });

  it('filters by search query (?q=), 4 pillars, author/book/series and supports cursor pagination', async () => {
    const { fixture, httpMock, router } = await setup();
    const navigateSpy = vi.spyOn(router, 'navigate');

    httpMock.expectOne((r) => r.url === '/api/articles/').flush({
      items: [
        {
          id: 'art-1',
          title: 'Artigo Inicial',
          summary: 'Resumo',
          tags: [],
          author: 'Maria Izabela',
          is_active: true,
          published_at: '2026-12-01T10:00:00Z',
          pillar: 'teologia',
          books: ['Romanos'],
          series_id: 'justificacao',
        },
      ],
      next_cursor: 'cursor-2',
      total: 2,
    });
    fixture.detectChanges();

    // Filter by pillar
    const pillarBtn = fixture.nativeElement.querySelector(
      'button[data-pillar="exegese"]',
    ) as HTMLButtonElement;
    pillarBtn.click();
    fixture.detectChanges();

    const pillarReq = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(pillarReq.request.params.get('pillar')).toBe('exegese');
    pillarReq.flush({ items: [], next_cursor: null, total: 0 });
    fixture.detectChanges();

    expect(navigateSpy).toHaveBeenCalled();

    // Search via search bar
    const searchInput = fixture.nativeElement.querySelector(
      'lmd-search-bar input[type="search"]',
    ) as HTMLInputElement;
    searchInput.value = 'aliança';
    searchInput.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(260);
    fixture.detectChanges();

    const searchReq = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(searchReq.request.params.get('q')).toBe('aliança');
    expect(searchReq.request.params.get('pillar')).toBe('exegese');
    searchReq.flush({
      items: [
        {
          id: 'art-3',
          title: 'Aliança Eterna',
          summary: 'Resumo',
          tags: [],
          author: 'Lamed',
          is_active: true,
          published_at: '2026-12-02T10:00:00Z',
          pillar: 'exegese',
        },
      ],
      next_cursor: 'cursor-next',
      total: 3,
    });
    fixture.detectChanges();

    // Next page via lmd-pagination
    const nextBtn = fixture.nativeElement.querySelector(
      'lmd-pagination button[data-dir="next"]',
    ) as HTMLButtonElement;
    expect(nextBtn.disabled).toBe(false);
    nextBtn.click();
    fixture.detectChanges();

    const page2Req = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(page2Req.request.params.get('start_after_id')).toBe('cursor-next');
    page2Req.flush({
      items: [
        {
          id: 'art-4',
          title: 'Página 2',
          summary: 'Resumo 2',
          tags: [],
          author: 'Lamed',
          is_active: true,
          published_at: '2026-12-03T10:00:00Z',
        },
      ],
      next_cursor: null,
      total: 3,
    });
    fixture.detectChanges();

    // Previous page via lmd-pagination
    const prevBtn = fixture.nativeElement.querySelector(
      'lmd-pagination button[data-dir="prev"]',
    ) as HTMLButtonElement;
    expect(prevBtn.disabled).toBe(false);
    prevBtn.click();
    fixture.detectChanges();

    const backToPage1Req = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(backToPage1Req.request.params.get('start_after_id')).toBeNull();
    backToPage1Req.flush({ items: [], next_cursor: null, total: 0 });

    httpMock.verify();
  });

  it('handles API error in state-view and recovers on retry', async () => {
    const { fixture, httpMock } = await setup();

    httpMock
      .expectOne((r) => r.url === '/api/articles/')
      .flush({ detail: 'Server Error' }, { status: 500, statusText: 'Internal Server Error' });
    fixture.detectChanges();

    const alertEl = fixture.nativeElement.querySelector('lmd-state-view [role="alert"]');
    expect(alertEl).not.toBeNull();
    expect(alertEl?.textContent).toContain('500');

    const retryBtn = alertEl?.querySelector('button') as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url === '/api/articles/').flush({ items: [], next_cursor: null });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Nenhum artigo encontrado');
    httpMock.verify();
  });

  it('hydrates filters from queryParams, filters by author/book/series, and clears all filters', async () => {
    const { fixture, httpMock } = await setup(
      '/artigos?q=Sinai&pillar=exegese&author=Maria+Izabela&book=%C3%8Axodo&series_id=pentateuco',
    );

    const initialReq = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(initialReq.request.params.get('q')).toBe('Sinai');
    expect(initialReq.request.params.get('pillar')).toBe('exegese');
    expect(initialReq.request.params.get('author')).toBe('Maria Izabela');
    expect(initialReq.request.params.get('book')).toBe('Êxodo');
    expect(initialReq.request.params.get('series_id')).toBe('pentateuco');
    initialReq.flush({ items: [], next_cursor: null, total: 0 });
    fixture.detectChanges();

    const pickFilter = (filter: string, label: string): void => {
      const host = fixture.nativeElement.querySelector(`lmd-select[data-filter="${filter}"]`) as HTMLElement;
      (host.querySelector('button[role="combobox"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      const opt = Array.from(host.querySelectorAll('[role="option"]')).find((o) =>
        o.textContent?.includes(label),
      ) as HTMLButtonElement;
      opt.click();
      fixture.detectChanges();
    };

    pickFilter('author', 'Lamed');

    const authorReq = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(authorReq.request.params.get('author')).toBe('Lamed');
    authorReq.flush({ items: [], next_cursor: null });
    fixture.detectChanges();

    pickFilter('book', 'Daniel');

    const bookReq = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(bookReq.request.params.get('book')).toBe('Daniel');
    bookReq.flush({ items: [], next_cursor: null });
    fixture.detectChanges();

    pickFilter('series', 'pentateuco');

    const seriesReq = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(seriesReq.request.params.get('series_id')).toBe('pentateuco');
    seriesReq.flush({ items: [], next_cursor: null });
    fixture.detectChanges();

    const clearBtn = fixture.nativeElement.querySelector(
      'button[data-clear-filters]',
    ) as HTMLButtonElement;
    expect(clearBtn).not.toBeNull();
    clearBtn.click();
    fixture.detectChanges();

    const clearedReq = httpMock.expectOne((r) => r.url === '/api/articles/');
    expect(clearedReq.request.params.get('q')).toBeNull();
    expect(clearedReq.request.params.get('pillar')).toBeNull();
    expect(clearedReq.request.params.get('author')).toBeNull();
    expect(clearedReq.request.params.get('book')).toBeNull();
    expect(clearedReq.request.params.get('series_id')).toBeNull();
    clearedReq.flush({ items: [], next_cursor: null });

    httpMock.verify();
  });
});
