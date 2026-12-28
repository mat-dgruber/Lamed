import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RESPONSE_INIT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeoService } from '../../core/seo/seo.service';
import { ArticleDetailComponent } from './article-detail.component';
import { ARTICLES_ROUTES } from './articles.routes';

describe('ArticleDetailComponent', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  const setup = async (
    articleId = 'art-1',
    responseInit?: ResponseInit | null,
    routeData: Record<string, unknown> = {},
  ) => {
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
            snapshot: {
              paramMap: convertToParamMap({ id: articleId }),
              queryParams: {},
              data: routeData,
            },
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

  it('navigates to a section fragment without leaving the current article route', async () => {
    const { fixture, httpMock } = await setup('art-toc');

    httpMock.expectOne('/api/articles/art-toc').flush({
      id: 'art-toc',
      slug: 'art-toc',
      title: 'Artigo com sumário',
      summary: 'Resumo',
      content: '<h2>Primeira seção</h2><p>Conteúdo.</p><h3>Subseção</h3><p>Mais conteúdo.</p>',
      tags: [],
      author: 'Maria Izabela',
      is_active: true,
      published_at: '2026-12-01T10:00:00Z',
    });
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/articles/').flush({ items: [] });
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector(
      'nav[aria-label="Tópicos do artigo"] a[href$="#primeira-secao"]',
    ) as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toContain('/article/art-toc#primeira-secao');

    httpMock.verify();
  });

  it('opens the author profile modal from the article byline', async () => {
    const { fixture, httpMock } = await setup('art-author');

    httpMock.expectOne('/api/articles/art-author').flush({
      id: 'art-author',
      title: 'Artigo sobre autora',
      summary: 'Resumo',
      content: '<p>Conteúdo.</p>',
      tags: [],
      author: 'Maria Izabela',
      is_active: true,
      published_at: '2026-12-01T10:00:00Z',
    });
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/articles/').flush({ items: [] });
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('[data-author-profile-open]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const profile = document.body.querySelector('[data-author-profile]') as HTMLElement;
    expect(profile.textContent).toContain('Maria Izabela');
    expect(profile.textContent).toContain('Escritora e Pesquisadora');
    expect(profile.textContent).toContain('Teologia');

    httpMock.verify();
  });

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
      .expectOne(
        (r) =>
          r.url === '/api/videos/' &&
          r.params.get('lesson_key') === '2026-Q4-L10' &&
          r.params.get('is_short') === 'false' &&
          r.params.get('only_active') === 'true',
      )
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
    expect(el.querySelectorAll('[data-related-articles] .lmd-related-card').length).toBe(1);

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

  it('handles 5xx error with 503 SSR status (preserving existing headers) and retry recovery', async () => {
    const responseInit503: ResponseInit = {
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/html', 'Content-Language': 'pt-BR' }),
    };
    const { fixture, httpMock } = await setup('instavel', responseInit503);

    httpMock
      .expectOne('/api/articles/instavel')
      .flush({ detail: 'Gateway timeout' }, { status: 504, statusText: 'Gateway Timeout' });
    fixture.detectChanges();

    expect(responseInit503.status).toBe(503);
    const headers503 = new Headers(responseInit503.headers);
    expect(headers503.get('Cache-Control')).toBe('no-store');
    expect(headers503.get('Content-Type')).toBe('text/html');
    expect(headers503.get('Content-Language')).toBe('pt-BR');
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

  it('highlights Bible references inline, updates scroll progress, and exports lazy routes', async () => {
    const { fixture, httpMock } = await setup('art-scroll');

    httpMock.expectOne('/api/articles/art-scroll').flush({
      id: 'art-scroll',
      title: 'Progresso e Referência',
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

    const refSpan = fixture.nativeElement.querySelector('span.lmd-bible-ref') as HTMLElement;
    expect(refSpan).not.toBeNull();
    expect(refSpan.textContent?.trim()).toBe('João 3:16');

    // Verify lazy routes export
    expect(ARTICLES_ROUTES.map((r) => r.path)).toEqual(['artigos', 'article/:id']);
    const listModule = await ARTICLES_ROUTES[0]?.loadComponent?.();
    const detailModule = await ARTICLES_ROUTES[1]?.loadComponent?.();
    expect(listModule).toBeDefined();
    expect(detailModule).toBeDefined();

    httpMock.verify();
  });

  it('redirects with SSR 301 preserving Headers and skips updateSeo on vertical mismatch', async () => {
    const responseInit301: ResponseInit = {
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/html', 'Content-Language': 'pt-BR' }),
    };
    const { fixture, httpMock } = await setup('exp-art', responseInit301);
    const seo = TestBed.inject(SeoService);
    const seoSpy = vi.spyOn(seo, 'update');

    httpMock.expectOne('/api/articles/exp-art').flush({
      id: 'exp-art',
      slug: 'exp-art',
      title: 'Artigo Exploradores',
      summary: 'Resumo',
      content: '<p>Texto</p>',
      tags: [],
      author: 'Lamed',
      vertical: 'exploradores',
      is_active: true,
      published_at: '2026-12-01T10:00:00Z',
    });
    fixture.detectChanges();

    expect(responseInit301.status).toBe(301);
    const headers = new Headers(responseInit301.headers);
    expect(headers.get('Location')).toBe('/exploradores/article/exp-art');
    expect(headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(headers.get('Content-Type')).toBe('text/html');
    expect(headers.get('Content-Language')).toBe('pt-BR');
    expect(seoSpy).not.toHaveBeenCalled();

    httpMock.verify();
  });

  it('navigates with replaceUrl=true and skips updateSeo in browser on vertical mismatch', async () => {
    const { fixture, httpMock } = await setup('ado-art', undefined, { vertical: 'exploradores' });
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const seo = TestBed.inject(SeoService);
    const seoSpy = vi.spyOn(seo, 'update');

    httpMock.expectOne('/api/articles/ado-art').flush({
      id: 'ado-art',
      slug: 'ado-art',
      title: 'Artigo Adolescentes',
      summary: 'Resumo',
      content: '<p>Texto</p>',
      tags: [],
      author: 'Lamed',
      vertical: 'adolescentes',
      is_active: true,
      published_at: '2026-12-01T10:00:00Z',
    });
    fixture.detectChanges();

    expect(navSpy).toHaveBeenCalledWith('/article/ado-art', { replaceUrl: true });
    expect(seoSpy).not.toHaveBeenCalled();

    httpMock.verify();
  });

  it('prefixes canonical 404/503 SEO paths with /exploradores when in exploradores route', async () => {
    const { fixture, httpMock } = await setup('nao-existe', undefined, { vertical: 'exploradores' });
    const seo = TestBed.inject(SeoService);
    const seoSpy = vi.spyOn(seo, 'update');

    httpMock
      .expectOne('/api/articles/nao-existe')
      .flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(seoSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        path: '/exploradores/article/nao-existe',
        noindex: true,
      }),
    );

    httpMock.verify();
  });
});
