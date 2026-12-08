import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RESPONSE_INIT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArticleDetailComponent } from './article-detail.component';
import { ARTICLES_ROUTES } from './articles.routes';

describe('ArticleDetailComponent', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  const setup = async (articleId = 'art-1', responseInit?: ResponseInit | null) => {
    const paramMap$ = new BehaviorSubject(convertToParamMap({ id: articleId }));

    await TestBed.configureTestingModule({
      imports: [ArticleDetailComponent],
      providers: [
        provideRouter(ARTICLES_ROUTES),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: convertToParamMap({ id: articleId }), queryParams: {} },
          },
        },
        ...(responseInit !== undefined
          ? [{ provide: RESPONSE_INIT, useValue: responseInit }]
          : []),
      ],
    }).compileComponents();

    const httpMock = TestBed.inject(HttpTestingController);
    const doc = TestBed.inject(DOCUMENT);
    const fixture = TestBed.createComponent(ArticleDetailComponent);
    fixture.detectChanges();

    return { fixture, httpMock, doc, paramMap$ };
  };

  it('renders article detail, sanitized rich text, highlights, lesson_key cross-link, share bar, related articles and Article JSON-LD', async () => {
    const { fixture, httpMock, doc } = await setup('alianca-eterna');

    const articleReq = httpMock.expectOne('/api/articles/alianca-eterna');
    articleReq.flush({
      id: 'art-1',
      slug: 'alianca-eterna',
      title: 'A Aliança Eterna',
      subtitle: 'Do Sinai à Nova Aliança',
      summary: 'Estudo teológico completo sobre a aliança.',
      cover_image: 'https://drive.google.com/file/d/cover123/view',
      content:
        '<p onclick="alert(1)">Examine Marcos 5:19 e Daniel 6:10-12.</p><blockquote>O pacto permanece.</blockquote><script>alert(1)</script>',
      highlights: ['A graça precede a lei', 'Cristo é o mediador da aliança'],
      tags: ['Aliança', 'Exegese'],
      author: 'Maria Izabela',
      is_active: true,
      published_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-02T12:00:00Z',
      reading_time_minutes: 8,
      pillar: 'exegese',
      books: ['Êxodo', 'Hebreus'],
      series_id: 'aliancas',
      lesson_key: '2026-Q4-L10',
    });
    fixture.detectChanges();

    // Cross-link & related requests
    httpMock
      .expectOne((r) => r.url === '/api/bundles/' && r.params.get('lesson_key') === '2026-Q4-L10')
      .flush({
        items: [
          {
            id: 'bun-10',
            title: 'Kit Lição 10',
            description: 'Slides e PDF',
            resource_types: ['pdf', 'slides'],
            is_active: true,
            published_at: '2026-12-01T10:00:00Z',
          },
        ],
      });

    httpMock
      .expectOne((r) => r.url === '/api/videos/' && r.params.get('lesson_key') === '2026-Q4-L10')
      .flush({
        items: [
          {
            id: 'vid-10',
            title: 'Aula Lição 10',
            is_short: false,
            is_active: true,
            published_at: '2026-12-01T10:00:00Z',
          },
        ],
      });

    httpMock
      .expectOne((r) => r.url === '/api/articles/' && r.params.get('pillar') === 'exegese')
      .flush({
        items: [
          {
            id: 'art-1',
            title: 'A Aliança Eterna',
            summary: 'Self',
            tags: [],
            author: 'Maria Izabela',
            is_active: true,
            published_at: '2026-12-01T10:00:00Z',
          },
          {
            id: 'art-2',
            title: 'Relacionado 1',
            summary: 'Resumo 1',
            tags: [],
            author: 'Lamed',
            is_active: true,
            published_at: '2026-11-29T10:00:00Z',
            pillar: 'exegese',
          },
        ],
      });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('A Aliança Eterna');
    expect(el.textContent).toContain('Do Sinai à Nova Aliança');
    expect(el.textContent).toContain('8 min de leitura');
    expect(el.textContent).toContain('A graça precede a lei');
    expect(el.textContent).not.toContain('alert(1)');

    const coverImg = el.querySelector('img[data-cover-image]') as HTMLImageElement;
    expect(coverImg?.getAttribute('src')).toBe('https://lh3.googleusercontent.com/d/cover123');

    const progressbar = el.querySelector('[role="progressbar"]') as HTMLElement;
    expect(progressbar).not.toBeNull();
    expect(progressbar.style.transform).toContain('scaleX');

    // Cross-link card points to bundle & video
    const crossLink = el.querySelector('[data-lesson-cross-link]') as HTMLElement;
    expect(crossLink).not.toBeNull();
    expect(crossLink.textContent).toContain('2026-Q4-L10');
    expect(crossLink.innerHTML).toContain('/bundle/bun-10');

    expect(el.querySelector('lmd-share-bar')).not.toBeNull();
    expect(el.querySelectorAll('[data-related-articles] lmd-notched-card').length).toBe(1);

    // JSON-LD Article
    const seoScript = doc.head.querySelector(
      'script[type="application/ld+json"][data-lamed-seo="jsonld"]',
    );
    const jsonLd = JSON.parse(seoScript?.textContent ?? '{}') as Record<string, unknown>;
    expect(jsonLd['@type']).toBe('Article');
    expect(jsonLd['headline']).toBe('A Aliança Eterna');

    httpMock.verify();
  });

  it('toggles Modo Leitura and adjusts A- / A+ font size', async () => {
    const { fixture, httpMock } = await setup('art-2');

    httpMock.expectOne('/api/articles/art-2').flush({
      id: 'art-2',
      title: 'Modo Leitura Teste',
      summary: 'Resumo',
      content: '<p>Parágrafo de teste.</p>',
      tags: [],
      author: 'Lamed',
      is_active: true,
      published_at: '2026-12-01T10:00:00Z',
    });
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url === '/api/articles/').flush({ items: [] });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const readingBtn = el.querySelector('button[data-reading-mode-toggle]') as HTMLButtonElement;
    expect(readingBtn.getAttribute('aria-pressed')).toBe('false');

    readingBtn.click();
    fixture.detectChanges();
    expect(readingBtn.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('[data-reading-mode="true"]')).not.toBeNull();

    const increaseBtn = el.querySelector('button[data-font-increase]') as HTMLButtonElement;
    const decreaseBtn = el.querySelector('button[data-font-decrease]') as HTMLButtonElement;
    const initialSize = fixture.componentInstance.fontSizeRem();

    increaseBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.fontSizeRem()).toBeGreaterThan(initialSize);

    decreaseBtn.click();
    decreaseBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.fontSizeRem()).toBeLessThan(initialSize);

    httpMock.verify();
  });

  it('opens BibleDrawer when clicking a Bible reference in article content and supports chapter ranges', async () => {
    const { fixture, httpMock } = await setup('art-bible');

    httpMock.expectOne('/api/articles/art-bible').flush({
      id: 'art-bible',
      title: 'Estudo Bíblico',
      summary: 'Resumo',
      content: '<p>Veja Marcos 5:19 e também Daniel 6:10-12.</p>',
      tags: [],
      author: 'Lamed',
      is_active: true,
      published_at: '2026-12-01T10:00:00Z',
    });
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/articles/').flush({ items: [] });
    fixture.detectChanges();

    const refButtons = Array.from(
      fixture.nativeElement.querySelectorAll('button.lmd-bible-ref-btn'),
    ) as HTMLButtonElement[];
    expect(refButtons.length).toBe(2);

    // Click single verse: Marcos 5:19
    refButtons[0]!.click();
    fixture.detectChanges();

    const verseReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/bible/verse' &&
        r.params.get('book') === 'Marcos' &&
        r.params.get('chapter') === '5' &&
        r.params.get('verse') === '19',
    );
    verseReq.flush({
      book: 'Marcos',
      chapter: 5,
      verse: 19,
      version: 'BLIVRE',
      text: 'Jesus, porém, não lho permitiu...',
    });
    fixture.detectChanges();

    const drawer = document.body.querySelector('[data-lmd-drawer-panel]') as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain('Marcos 5:19');
    expect(drawer.textContent).toContain('Jesus, porém, não lho permitiu...');

    // Click verse range: Daniel 6:10-12
    refButtons[1]!.click();
    fixture.detectChanges();

    const chapterReq = httpMock.expectOne(
      (r) =>
        r.url === '/api/bible/chapter' &&
        r.params.get('book') === 'Daniel' &&
        r.params.get('chapter') === '6',
    );
    chapterReq.flush({
      book: 'Daniel',
      chapter: 6,
      version: 'BLIVRE',
      verses: [
        { verse: 9, text: 'Assinou o rei.' },
        { verse: 10, text: 'Daniel, pois, quando soube...' },
        { verse: 11, text: 'Então aqueles homens...' },
        { verse: 12, text: 'E chegaram-se ao rei...' },
      ],
    });
    fixture.detectChanges();

    expect(drawer.textContent).toContain('Daniel 6:10-12');
    expect(drawer.textContent).toContain('Daniel, pois, quando soube...');
    expect(drawer.textContent).not.toContain('Assinou o rei.');

    httpMock.verify();
  });

  it('distinguishes 404 (not found) from 5xx/network error and updates SSR RESPONSE_INIT status', async () => {
    const responseInit404: ResponseInit = { status: 200 };
    const { fixture, httpMock } = await setup('inexistente', responseInit404);

    httpMock
      .expectOne('/api/articles/inexistente')
      .flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(responseInit404.status).toBe(404);
    expect(fixture.nativeElement.textContent).toContain('Artigo não encontrado');
    expect(fixture.nativeElement.textContent).toContain('404');
    expect(fixture.nativeElement.querySelector('a[href="/artigos"]')).not.toBeNull();

    httpMock.verify();
  });

  it('handles 5xx error with 503 SSR status and retry recovery', async () => {
    const responseInit503: ResponseInit = { status: 200 };
    const { fixture, httpMock } = await setup('instavel', responseInit503);

    httpMock
      .expectOne('/api/articles/instavel')
      .flush({ detail: 'Gateway timeout' }, { status: 504, statusText: 'Gateway Timeout' });
    fixture.detectChanges();

    expect(responseInit503.status).toBe(503);
    const alertEl = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alertEl).not.toBeNull();
    expect(alertEl.textContent).toContain('504');

    const retryBtn = alertEl.querySelector('button') as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();

    httpMock.expectOne('/api/articles/instavel').flush({
      id: 'instavel',
      title: 'Recuperado',
      summary: 'Resumo',
      content: '<p>Conteúdo recuperado.</p>',
      tags: [],
      author: 'Lamed',
      is_active: true,
      published_at: '2026-12-01T10:00:00Z',
    });
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/articles/').flush({ items: [] });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Recuperado');
    httpMock.verify();
  });

  it('retries failed Bible passage requests inside BibleDrawer and updates scroll progress', async () => {
    const { fixture, httpMock } = await setup('art-scroll');

    httpMock.expectOne('/api/articles/art-scroll').flush({
      id: 'art-scroll',
      title: 'Progresso e Gaveta',
      summary: 'Resumo',
      content: '<p>Leia João 3:16 hoje.</p>',
      tags: [],
      author: 'Lamed',
      is_active: true,
      published_at: '2026-12-01T10:00:00Z',
    });
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/articles/').flush({ items: [] });
    fixture.detectChanges();

    window.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(fixture.componentInstance.readProgress()).toBeGreaterThanOrEqual(0);

    const refBtn = fixture.nativeElement.querySelector('button.lmd-bible-ref-btn') as HTMLButtonElement;
    refBtn.click();
    fixture.detectChanges();

    httpMock
      .expectOne((r) => r.url === '/api/bible/verse')
      .flush({ detail: 'Erro' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    const drawer = document.body.querySelector('[data-lmd-drawer-panel]') as HTMLElement;
    const retryBtn = drawer.querySelector('[role="alert"] button') as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url === '/api/bible/verse').flush({
      book: 'João',
      chapter: 3,
      verse: 16,
      version: 'BLIVRE',
      text: 'Porque Deus amou o mundo...',
    });
    fixture.detectChanges();
    expect(drawer.textContent).toContain('Porque Deus amou o mundo...');

    // Verify lazy routes export
    expect(ARTICLES_ROUTES.map((r) => r.path)).toEqual(['artigos', 'article/:id']);
    const listModule = await ARTICLES_ROUTES[0]?.loadComponent?.();
    const detailModule = await ARTICLES_ROUTES[1]?.loadComponent?.();
    expect(listModule).toBeDefined();
    expect(detailModule).toBeDefined();

    httpMock.verify();
  });
});
