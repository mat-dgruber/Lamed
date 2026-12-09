import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../shared/ui';
import { GuiaDeEstudosComponent } from './guia-de-estudos.component';
import { GUIA_ROUTES } from './guia-de-estudos.routes';
import {
  extractRfc9457Error,
  formatPillarLabel,
  normalizeBibleBooks,
  normalizeChapterPassage,
  normalizeStudyTrails,
  normalizeVersePassage,
} from './guia-de-estudos.utils';

const SAMPLE_BOOKS = [
  { order: 1, name: 'Gênesis', abbr: 'Gn', chapters: 50, testament: 'AT' as const },
  { order: 19, name: 'Salmos', abbrev: 'Sl', chapter_count: 150, testament: 'AT' as const },
  { order: 43, name: 'João', abbr: 'Jo', chapters: 21, testament: 'NT' as const },
  { order: 66, name: 'Apocalipse', abbrev: 'Ap', chapter_count: 22, testament: 'NT' as const },
];

const GENESIS_1 = {
  book: 'Gênesis',
  abbrev: 'Gn',
  chapter: 1,
  version: 'blivre',
  reference: 'Gênesis 1',
  verses: [
    { number: 1, text: 'No princípio criou Deus os céus e a terra.' },
    { number: 2, text: 'E a terra era sem forma e vazia.' },
    { number: 3, text: 'E disse Deus: Haja luz; e houve luz.' },
  ],
};

const JOAO_3 = {
  book: 'João',
  chapter: 3,
  version: 'blivre',
  verses: [
    { verse: 15, text: 'Para que todo aquele que nele crê não pereça.' },
    { verse: 16, text: 'Porque Deus amou o mundo de tal maneira.' },
  ],
};

const STUDY_TRAILS_BACKEND_RESPONSE = {
  trails: [
    {
      id: 'serie-origens',
      series_id: 'serie-origens',
      title: 'Origens & Aliança',
      pillar: 'teologia',
      books: ['Gn'],
      lesson_keys: ['2026-Q4-L01'],
      article_count: 1,
      total_reading_minutes: 9,
      articles: [
        {
          id: 'lmd-art-gn1',
          title: 'No Princípio: A Teologia da Criação em Gênesis 1',
          slug: 'teologia-da-criacao-genesis-1',
          pillar: 'teologia',
          books: ['Gn'],
          lesson_key: '2026-Q4-L01',
          bundle_id: 'bnd-2026-q4-l01',
          reading_time_minutes: 9,
        },
      ],
    },
    {
      id: 'serie-profecias',
      series_id: 'serie-profecias',
      title: 'Profecias & Esperança',
      pillar: 'escola-sabatina',
      books: ['Dn', 'Ap'],
      lesson_keys: ['2026-Q3-L05'],
      article_count: 1,
      total_reading_minutes: 11,
      articles: [
        {
          id: 'lmd-art-dn6-ap12',
          title: 'Fidelidade no Tempo do Fim',
          slug: 'fidelidade-daniel-6-apocalipse-12',
          pillar: 'escola-sabatina',
          books: ['Dn', 'Ap'],
          lesson_key: '2026-Q3-L05',
          bundle_id: 'bnd-2026-q3-l05',
          reading_time_minutes: 11,
        },
      ],
    },
  ],
  total_trails: 2,
  available_pillars: ['teologia', 'escola-sabatina'],
  available_books: ['Gn', 'Dn', 'Ap'],
};

describe('GuiaDeEstudosComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.head
      .querySelectorAll('script[type="application/ld+json"]')
      .forEach((node) => node.remove());
  });

  const setup = async (queryParams: Record<string, string> = {}) => {
    await TestBed.configureTestingModule({
      imports: [GuiaDeEstudosComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParams } },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(GuiaDeEstudosComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    const doc = TestBed.inject(DOCUMENT);
    const toast = TestBed.inject(ToastService);
    fixture.detectChanges();

    return { fixture, httpMock, doc, toast };
  };

  it('exports GUIA_ROUTES mapping /guia-de-estudos', async () => {
    expect(GUIA_ROUTES).toHaveLength(1);
    expect(GUIA_ROUTES[0]?.path).toBe('guia-de-estudos');
    const loaded = GUIA_ROUTES[0]?.loadComponent
      ? await GUIA_ROUTES[0].loadComponent()
      : GUIA_ROUTES[0]?.component;
    expect(loaded).toBe(GuiaDeEstudosComponent);
  });

  it('loads 66-book catalog, initial chapter, study trails, and emits WebPage + ItemList + BreadcrumbList JSON-LD', async () => {
    const { fixture, httpMock, doc } = await setup();

    const booksReq = httpMock.expectOne((r) => r.url === '/api/bible/books');
    expect(booksReq.request.method).toBe('GET');
    booksReq.flush({ books: SAMPLE_BOOKS, total: SAMPLE_BOOKS.length });

    const trailsReq = httpMock.expectOne('/api/study-trails/');
    expect(trailsReq.request.method).toBe('GET');
    trailsReq.flush(STUDY_TRAILS_BACKEND_RESPONSE);

    fixture.detectChanges();

    const chapterReq = httpMock.expectOne((r) => r.url === '/api/bible/chapter');
    expect(chapterReq.request.params.get('book')).toBe('Gênesis');
    expect(chapterReq.request.params.get('chapter')).toBe('1');
    chapterReq.flush(GENESIS_1);

    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('lmd-sculpt-hero')).not.toBeNull();
    expect(el.querySelector('lmd-breadcrumbs')).not.toBeNull();

    // Bible prose measure & tabular-nums verse numbers
    const readerProse = el.querySelector('[data-testid="bible-reader-prose"]') as HTMLElement;
    expect(readerProse).not.toBeNull();
    expect(readerProse.textContent).toContain('No princípio criou Deus os céus e a terra.');
    const verseNums = Array.from(readerProse.querySelectorAll('[data-testid="bible-verse-number"]'));
    expect(verseNums).toHaveLength(3);
    expect(verseNums[0]?.className).toContain('tabular-nums');

    // Study trails notched cards with /article/:id and /bundle/:id links
    const cards = el.querySelectorAll('lmd-notched-card');
    expect(cards).toHaveLength(2);
    const articleLink = el.querySelector('a[href="/article/teologia-da-criacao-genesis-1"]');
    expect(articleLink).not.toBeNull();
    const bundleLink = el.querySelector('a[href="/bundle/bnd-2026-q4-l01"]');
    expect(bundleLink).not.toBeNull();

    // JSON-LD: WebPage + ItemList (SeoService) and BreadcrumbList (BreadcrumbsComponent)
    const seoScript = doc.head.querySelector(
      'script[type="application/ld+json"][data-lamed-seo="jsonld"]',
    );
    expect(seoScript).not.toBeNull();
    const seoJson = JSON.parse(seoScript?.textContent ?? '{}');
    expect(seoJson['@type']).toBe('WebPage');
    expect(seoJson.mainEntity['@type']).toBe('ItemList');
    expect(seoJson.mainEntity.numberOfItems).toBe(2);
    expect(seoJson.mainEntity.itemListElement[0].name).toBe('Origens & Aliança');

    const breadcrumbScript = doc.head.querySelector(
      'script[type="application/ld+json"][data-lmd-breadcrumbs="true"]',
    );
    expect(breadcrumbScript).not.toBeNull();
    const breadcrumbJson = JSON.parse(breadcrumbScript?.textContent ?? '{}');
    expect(breadcrumbJson['@type']).toBe('BreadcrumbList');

    httpMock.verify();
  });

  it('supports book filter, chapter change, and optional verse lookup (getVerse) then back to full chapter', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/bible/books').flush({ books: SAMPLE_BOOKS });
    httpMock.expectOne('/api/study-trails/').flush(STUDY_TRAILS_BACKEND_RESPONSE);
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/bible/chapter').flush(GENESIS_1);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const bookSearch = el.querySelector('#bible-book-search') as HTMLInputElement;
    bookSearch.value = 'Jo';
    bookSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const pickLmdOption = (selector: string, textMatch: string): void => {
      const trigger = el.querySelector(selector) as HTMLButtonElement;
      trigger.click();
      fixture.detectChanges();
      const opts = Array.from(
        trigger.closest('lmd-select')!.querySelectorAll('[role="option"]'),
      ) as HTMLButtonElement[];
      const match = opts.find((o) => o.textContent?.includes(textMatch));
      expect(match).toBeDefined();
      match!.click();
      fixture.detectChanges();
    };

    const bookTrigger = el.querySelector('#bible-book-select') as HTMLButtonElement;
    bookTrigger.click();
    fixture.detectChanges();
    const visibleOptions = Array.from(
      bookTrigger.closest('lmd-select')!.querySelectorAll('[role="option"]'),
    ).map((o) => o.textContent?.trim());
    expect(visibleOptions.some((t) => t?.includes('João'))).toBe(true);
    bookTrigger.click();
    fixture.detectChanges();

    // Change book to João -> fetches João 1
    pickLmdOption('#bible-book-select', 'João');

    const jo1Req = httpMock.expectOne((r) => r.url === '/api/bible/chapter');
    expect(jo1Req.request.params.get('book')).toBe('João');
    expect(jo1Req.request.params.get('chapter')).toBe('1');
    jo1Req.flush({ ...JOAO_3, chapter: 1 });
    fixture.detectChanges();

    // Change chapter to 3 -> fetches João 3
    pickLmdOption('#bible-chapter-select', 'Capítulo 3');

    const jo3Req = httpMock.expectOne((r) => r.url === '/api/bible/chapter');
    expect(jo3Req.request.params.get('book')).toBe('João');
    expect(jo3Req.request.params.get('chapter')).toBe('3');
    jo3Req.flush(JOAO_3);
    fixture.detectChanges();

    // Select optional verse 16 -> calls getVerse
    pickLmdOption('#bible-verse-select', 'Versículo 16');

    const verseReq = httpMock.expectOne((r) => r.url === '/api/bible/verse');
    expect(verseReq.request.params.get('book')).toBe('João');
    expect(verseReq.request.params.get('chapter')).toBe('3');
    expect(verseReq.request.params.get('verse')).toBe('16');
    verseReq.flush({
      book: 'João',
      chapter: 3,
      verse: 16,
      text: 'Porque Deus amou o mundo de tal maneira.',
      version: 'blivre',
    });
    fixture.detectChanges();

    expect(el.textContent).toContain('João 3:16');
    expect(el.querySelectorAll('[data-testid="bible-verse-number"]')).toHaveLength(1);

    // Clear verse selector -> reloads full chapter
    pickLmdOption('#bible-verse-select', 'Capítulo inteiro');

    const reloadChapterReq = httpMock.expectOne((r) => r.url === '/api/bible/chapter');
    expect(reloadChapterReq.request.params.get('chapter')).toBe('3');
    reloadChapterReq.flush(JOAO_3);
    fixture.detectChanges();
    expect(el.querySelectorAll('[data-testid="bible-verse-number"]')).toHaveLength(2);

    httpMock.verify();
  });

  it('copies formatted Bible reference to clipboard and triggers toast feedback', async () => {
    const { fixture, httpMock, toast } = await setup();

    httpMock.expectOne((r) => r.url === '/api/bible/books').flush({ books: SAMPLE_BOOKS });
    httpMock.expectOne('/api/study-trails/').flush(STUDY_TRAILS_BACKEND_RESPONSE);
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/bible/chapter').flush(GENESIS_1);
    fixture.detectChanges();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const successSpy = vi.spyOn(toast, 'success');
    const dangerSpy = vi.spyOn(toast, 'danger');

    const copyBtn = fixture.nativeElement.querySelector(
      '[data-testid="copy-bible-reference"]',
    ) as HTMLButtonElement;
    expect(copyBtn).not.toBeNull();
    copyBtn.click();
    await Promise.resolve();

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain('Gênesis 1');
    expect(writeText.mock.calls[0]?.[0]).toContain('No princípio criou Deus');
    expect(successSpy).toHaveBeenCalledTimes(1);

    writeText.mockRejectedValueOnce(new Error('Permission denied'));
    copyBtn.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(dangerSpy).toHaveBeenCalledTimes(1);
    httpMock.verify();
  });

  it('filters study trails by pillar and handles RFC 9457 error with retry', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/bible/books').flush({ books: SAMPLE_BOOKS });
    httpMock.expectOne('/api/study-trails/').flush(STUDY_TRAILS_BACKEND_RESPONSE);
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/bible/chapter').flush(GENESIS_1);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const pillarTrigger = el.querySelector('#trails-pillar-select') as HTMLButtonElement;
    pillarTrigger.click();
    fixture.detectChanges();
    const teologiaOpt = Array.from(
      pillarTrigger.closest('lmd-select')!.querySelectorAll('[role="option"]'),
    ).find((o) => o.textContent?.includes('Teologia')) as HTMLButtonElement;
    teologiaOpt.click();
    fixture.detectChanges();

    expect(el.querySelectorAll('lmd-notched-card')).toHaveLength(1);
    expect(el.textContent).toContain('Origens & Aliança');
    expect(el.textContent).not.toContain('Profecias & Esperança');

    // Simulate reader chapter error and retry
    const chapterTrigger = el.querySelector('#bible-chapter-select') as HTMLButtonElement;
    chapterTrigger.click();
    fixture.detectChanges();
    const ch2Opt = Array.from(
      chapterTrigger.closest('lmd-select')!.querySelectorAll('[role="option"]'),
    ).find((o) => o.textContent?.trim().startsWith('Capítulo 2')) as HTMLButtonElement;
    ch2Opt.click();
    fixture.detectChanges();

    const failedReq = httpMock.expectOne((r) => r.url === '/api/bible/chapter');
    failedReq.flush(
      {
        type: 'https://lamed148.com.br/problems/bible-chapter-not-found',
        title: 'Bible Chapter Not Loaded',
        status: 404,
        detail: 'Capítulo Gênesis 2 ainda não carregado no dataset.',
      },
      { status: 404, statusText: 'Not Found' },
    );
    fixture.detectChanges();

    expect(el.textContent).toContain('Capítulo Gênesis 2 ainda não carregado no dataset.');
    expect(el.textContent).toContain('404');

    const retryBtn = el.querySelector(
      '[data-testid="bible-reader-state"] button',
    ) as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();

    const retryReq = httpMock.expectOne((r) => r.url === '/api/bible/chapter');
    expect(retryReq.request.params.get('chapter')).toBe('2');
    retryReq.flush({ ...GENESIS_1, chapter: 2, reference: 'Gênesis 2' });
    fixture.detectChanges();

    expect(el.textContent).toContain('Gênesis 2');
    httpMock.verify();
  });

  it('handles StudyTrailsItem fallback shape and empty/error states', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/bible/books').flush({ books: SAMPLE_BOOKS });
    httpMock
      .expectOne('/api/study-trails/')
      .flush(
        { detail: 'Serviço de trilhas indisponível.', status: 503 },
        { status: 503, statusText: 'Service Unavailable' },
      );
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/bible/chapter').flush(GENESIS_1);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Serviço de trilhas indisponível.');

    const retryTrailsBtn = el.querySelector(
      '[data-testid="study-trails-state"] button',
    ) as HTMLButtonElement;
    retryTrailsBtn.click();
    fixture.detectChanges();

    httpMock.expectOne('/api/study-trails/').flush({
      items: [
        {
          id: 'trail-minimal',
          title: 'Trilha Minimal',
          description: 'Descrição da trilha.',
          pillar: 'vida-crista',
          books: ['Sl'],
          articles_count: 3,
          lesson_keys: ['2026-Q4-L03'],
        },
      ],
    });
    fixture.detectChanges();

    expect(el.querySelectorAll('lmd-notched-card')).toHaveLength(1);
    expect(el.textContent).toContain('Trilha Minimal');
    expect(el.textContent).toContain('3');
    httpMock.verify();

    // Ensure HttpErrorResponse import stays used if needed
    expect(HttpErrorResponse).toBeDefined();
  });

  it('supports next/previous chapter navigation, quick jump shortcuts, and trail book filter reset', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne((r) => r.url === '/api/bible/books').flush({ books: SAMPLE_BOOKS });
    httpMock.expectOne('/api/study-trails/').flush(STUDY_TRAILS_BACKEND_RESPONSE);
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/bible/chapter').flush(GENESIS_1);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const nextBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Próximo capítulo'),
    ) as HTMLButtonElement;
    const prevBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Capítulo anterior'),
    ) as HTMLButtonElement;

    expect(prevBtn.disabled).toBe(true);
    nextBtn.click();
    fixture.detectChanges();

    const cap2Req = httpMock.expectOne((r) => r.url === '/api/bible/chapter');
    expect(cap2Req.request.params.get('chapter')).toBe('2');
    cap2Req.flush({ ...GENESIS_1, chapter: 2, reference: 'Gênesis 2' });
    fixture.detectChanges();

    expect(prevBtn.disabled).toBe(false);
    prevBtn.click();
    fixture.detectChanges();

    const cap1Req = httpMock.expectOne((r) => r.url === '/api/bible/chapter');
    expect(cap1Req.request.params.get('chapter')).toBe('1');
    cap1Req.flush(GENESIS_1);
    fixture.detectChanges();

    // Quick passage shortcut: João 3:16
    const joaoShortcut = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('João 3:16'),
    ) as HTMLButtonElement;
    joaoShortcut.click();
    fixture.detectChanges();

    const shortcutVerseReq = httpMock.expectOne((r) => r.url === '/api/bible/verse');
    expect(shortcutVerseReq.request.params.get('book')).toBe('João');
    expect(shortcutVerseReq.request.params.get('chapter')).toBe('3');
    expect(shortcutVerseReq.request.params.get('verse')).toBe('16');
    shortcutVerseReq.flush({
      book: 'João',
      abbrev: 'Jo',
      chapter: 3,
      verse: '16',
      reference: 'João 3:16',
      version: 'blivre',
      verses: [{ number: 16, text: 'Porque Deus amou o mundo.' }],
    });
    fixture.detectChanges();
    expect(el.textContent).toContain('Porque Deus amou o mundo.');

    // Filter trails by book -> empty combination -> reset filters
    const trailBookTrigger = el.querySelector('#trails-book-select') as HTMLButtonElement;
    trailBookTrigger.click();
    fixture.detectChanges();
    const apOpt = Array.from(
      trailBookTrigger.closest('lmd-select')!.querySelectorAll('[role="option"]'),
    ).find((o) => o.textContent?.includes('Ap')) as HTMLButtonElement;
    apOpt.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('lmd-notched-card')).toHaveLength(1);

    const pillarTrigger = el.querySelector('#trails-pillar-select') as HTMLButtonElement;
    pillarTrigger.click();
    fixture.detectChanges();
    const teologiaOpt = Array.from(
      pillarTrigger.closest('lmd-select')!.querySelectorAll('[role="option"]'),
    ).find((o) => o.textContent?.includes('Teologia')) as HTMLButtonElement;
    teologiaOpt.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('lmd-notched-card')).toHaveLength(0);

    const clearFiltersBtn = el.querySelector(
      '[data-testid="study-trails-state"] button',
    ) as HTMLButtonElement;
    clearFiltersBtn.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('lmd-notched-card')).toHaveLength(2);

    httpMock.verify();
  });

  it('supports query param deep-linking, getBooks error retry, getVerse error, and missing clipboard', async () => {
    const { fixture, httpMock, toast } = await setup({
      book: 'Jo',
      chapter: '3',
      verse: '16',
    });

    // Fail getBooks initially, then retry
    httpMock
      .expectOne((r) => r.url === '/api/bible/books')
      .flush(null, { status: 0, statusText: 'Network Error' });
    httpMock.expectOne('/api/study-trails/').flush(STUDY_TRAILS_BACKEND_RESPONSE);
    fixture.detectChanges();

    const retryBooksBtn = fixture.nativeElement.querySelector(
      '[data-testid="bible-reader-state"] button',
    ) as HTMLButtonElement;
    expect(fixture.nativeElement.textContent).toContain('Falha de conexão');
    retryBooksBtn.click();
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url === '/api/bible/books').flush({ books: SAMPLE_BOOKS });
    fixture.detectChanges();

    // Fail getVerse with 422
    const verseReq = httpMock.expectOne((r) => r.url === '/api/bible/verse');
    expect(verseReq.request.params.get('book')).toBe('João');
    expect(verseReq.request.params.get('chapter')).toBe('3');
    expect(verseReq.request.params.get('verse')).toBe('16');
    verseReq.flush(
      { detail: 'Versículo inválido.', status: 422 },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Versículo inválido.');

    // Missing clipboard API shows danger toast
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    const dangerSpy = vi.spyOn(toast, 'danger');
    await fixture.componentInstance.copyCurrentReference({
      book: 'João',
      abbrev: 'Jo',
      chapter: 3,
      verseLabel: '16',
      reference: 'João 3:16',
      version: 'blivre',
      verses: [{ number: 16, text: 'Porque Deus amou.' }],
    });
    expect(dangerSpy).toHaveBeenCalledTimes(1);

    httpMock.verify();
  });

  it('normalizes edge cases in guia-de-estudos utils', () => {
    expect(formatPillarLabel('')).toBe('Trilha Bíblica');
    expect(formatPillarLabel('vida-crista')).toBe('Vida Cristã');
    expect(formatPillarLabel('historia-igreja')).toBe('Historia Igreja');

    expect(
      normalizeBibleBooks({
        books: [{ name: '' }, { name: 'Rute', order: 8, chapter_count: 4 }],
      }),
    ).toEqual([{ order: 8, name: 'Rute', abbr: 'Ru', chapters: 4, testament: 'AT' }]);

    expect(
      normalizeChapterPassage({
        verses: [{ text: '' }, { text: 'Texto sem número.' }],
      }).verses,
    ).toEqual([{ number: 2, text: 'Texto sem número.' }]);

    expect(
      normalizeVersePassage({
        book: 'Salmos',
        chapter: 23,
        verses: [{ number: 1, text: 'O Senhor é o meu pastor.' }],
      }),
    ).toMatchObject({
      reference: 'Salmos 23:1',
      verseLabel: '1',
    });

    expect(
      normalizeStudyTrails({
        trails: [
          { id: '', title: 'Inválida' },
          {
            id: 't1',
            title: 'Trilha 1',
            articles: [{ id: '', title: 'Sem ID' }, { id: 'a1', title: 'Artigo 1' }],
          },
        ],
      }).trails,
    ).toHaveLength(1);

    const err = new HttpErrorResponse({ status: 502, statusText: 'Bad Gateway' });
    expect(extractRfc9457Error(err, 'Fallback')).toEqual({ code: 502, detail: 'Fallback' });
    expect(extractRfc9457Error(new Error('boom'), 'Fallback')).toEqual({
      code: 500,
      detail: 'Fallback',
    });
  });
});
