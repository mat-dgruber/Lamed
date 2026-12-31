import { HttpErrorResponse } from '@angular/common/http';
import { RESPONSE_INIT } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeoService } from '../../core/seo/seo.service';
import { BibleService } from '../../core/services/bible.service';
import { BundleDetail, BundleService } from '../../core/services/bundle.service';
import { BundleDetailComponent } from './bundle-detail.component';

const MOCK_BUNDLE_FULL: BundleDetail = {
  id: 'bundle-2026-q4-l10',
  title: 'Lição 10 — Esperança na Tempestade',
  description: 'Kit completo de estudo sobre confiança em Cristo em meio às provações.',
  week_number: 10,
  year: 2026,
  quarter: 4,
  lesson_key: '2026-Q4-L10',
  author: 'Matheus Diniz',
  video_id: 'dQw4w9WgXcQ',
  thumbnail_url: 'https://storage.googleapis.com/lamed-thumbs/2026-Q4-L10.webp',
  zip_url: 'https://storage.googleapis.com/lamed-bundles/2026-Q4-L10.zip',
  resource_types: ['pdf', 'slides', 'infografico', 'audio', 'mapa_mental', 'guia'],
  is_active: true,
  published_at: '2026-12-05T10:00:00Z',
  updated_at: '2026-12-06T12:00:00Z',
  article_content:
    'Ao meditarmos em Salmos 23:1 e João 16:32-33, percebemos que a paz em Cristo não depende da ausência de lutas.',
  article_url: '/article/esperanca-na-tempestade',
  related_video_urls: ['https://www.youtube.com/watch?v=abc123XYZ00'],
  resources: [
    {
      title: 'Podcast Resumo NotebookLM',
      type: 'audio',
      url: 'https://storage.googleapis.com/lamed-audio/l10.mp3',
    },
    {
      title: 'Infográfico Panorama do Capítulo',
      type: 'infografico',
      url: 'https://drive.google.com/file/d/1InfoDriveId/view',
      preview_url: 'https://storage.googleapis.com/lamed-previews/l10-info.webp',
    },
    {
      title: 'Mapa Mental da Lição (Legado Drive)',
      type: 'mapa_mental',
      url: 'https://drive.google.com/file/d/1MapaDriveId123/view',
      preview_url: null,
    },
    {
      title: 'Slides da Escola Sabatina',
      type: 'slides',
      url: 'https://drive.google.com/file/d/1SlidesId/view',
    },
    {
      title: 'Esboço em PDF',
      type: 'pdf',
      url: 'https://drive.google.com/file/d/1PdfId/view',
    },
    {
      title: 'Guia de Dinâmicas',
      type: 'guia',
      url: 'https://drive.google.com/file/d/1GuiaId/view',
    },
  ],
};

const MOCK_BUNDLE_LEGACY_NO_ZIP: BundleDetail = {
  ...MOCK_BUNDLE_FULL,
  id: 'bundle-legacy-01',
  title: 'Lição Legada 01',
  video_id: null,
  zip_url: null,
  resources: [
    {
      title: 'Apostila PDF Legada',
      type: 'pdf',
      url: 'https://drive.google.com/file/d/1LegacyPdf/view',
    },
  ],
};

describe('BundleDetailComponent', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    document.head
      .querySelectorAll('script[type="application/ld+json"]')
      .forEach((node) => node.remove());
    vi.restoreAllMocks();
  });

  function setup(options?: {
    id?: string;
    bundle$?: ReturnType<typeof of<BundleDetail>>;
    responseInit?: ResponseInit;
    routeData?: Record<string, unknown>;
  }) {
    const paramMap$ = new BehaviorSubject(
      convertToParamMap({ id: options?.id ?? MOCK_BUNDLE_FULL.id }),
    );
    const bundleServiceMock = {
      getById: vi.fn().mockReturnValue(options?.bundle$ ?? of(MOCK_BUNDLE_FULL)),
    };
    const bibleServiceMock = {
      getVerse: vi.fn().mockReturnValue(
        of({
          book: 'Salmos',
          chapter: 23,
          verse: 1,
          text: 'O Senhor é o meu pastor; nada me faltará.',
          version: 'BLIVRE',
        }),
      ),
      getChapter: vi.fn().mockReturnValue(
        of({
          book: 'João',
          chapter: 16,
          version: 'BLIVRE',
          verses: [
            { verse: 32, text: 'Eis que chega a hora...' },
            { verse: 33, text: 'Tenho-vos dito estas coisas, para que em mim tenhais paz.' },
          ],
        }),
      ),
    };

    const providers: unknown[] = [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: paramMap$.asObservable(),
          snapshot: { data: options?.routeData ?? {} },
        },
      },
      { provide: BundleService, useValue: bundleServiceMock },
      { provide: BibleService, useValue: bibleServiceMock },
    ];
    if (options?.responseInit) {
      providers.push({ provide: RESPONSE_INIT, useValue: options.responseInit });
    }

    TestBed.configureTestingModule({
      imports: [BundleDetailComponent],
      providers: providers as never[],
    });

    const fixture: ComponentFixture<BundleDetailComponent> =
      TestBed.createComponent(BundleDetailComponent);
    const seo = TestBed.inject(SeoService);
    fixture.detectChanges();

    return { fixture, bundleServiceMock, bibleServiceMock, seo };
  }

  it('renders video facade, primary ZIP button, audio player, gallery with fallback, documents, and SEO JSON-LD', () => {
    const { fixture, seo } = setup();
    const el: HTMLElement = fixture.nativeElement;

    // Video facade
    const video = el.querySelector('lmd-video-facade');
    expect(video).not.toBeNull();

    // Primary ZIP button
    const zipLink = el.querySelector(
      'a[href="https://storage.googleapis.com/lamed-bundles/2026-Q4-L10.zip"]',
    ) as HTMLAnchorElement;
    expect(zipLink).not.toBeNull();
    expect(zipLink.textContent).toContain('Baixar Tudo (.ZIP)');

    // Embedded audio player
    const audio = el.querySelector('audio') as HTMLAudioElement;
    expect(audio).not.toBeNull();
    expect(audio.hasAttribute('controls')).toBe(true);
    expect(audio.getAttribute('preload')).toBe('none');
    expect(audio.getAttribute('src')).toBe(
      'https://storage.googleapis.com/lamed-audio/l10.mp3',
    );

    // Gallery previews: Storage WebP preferred, GoogleDriveImagePipe fallback when preview_url is null
    const galleryImgs = Array.from(
      el.querySelectorAll('[data-gallery-item] img'),
    ) as HTMLImageElement[];
    expect(galleryImgs).toHaveLength(2);
    expect(galleryImgs[0].getAttribute('src')).toBe(
      'https://storage.googleapis.com/lamed-previews/l10-info.webp',
    );
    expect(galleryImgs[1].getAttribute('src')).toBe(
      'https://lh3.googleusercontent.com/d/1MapaDriveId123',
    );

    // Structured documents list (slides, pdf, guia)
    const docListText = el.querySelector('[data-documents-list]')?.textContent ?? '';
    expect(docListText).toContain('Slides da Escola Sabatina');
    expect(docListText).toContain('Esboço em PDF');
    expect(docListText).toContain('Guia de Dinâmicas');

    // SEO JSON-LD: LearningResource + VideoObject
    const schemas = seo.currentConfig()?.jsonLd as Array<Record<string, unknown>>;
    expect(Array.isArray(schemas)).toBe(true);
    expect(schemas.map((s) => s['@type'])).toEqual(['LearningResource', 'VideoObject']);
  });

  it('shows clear fallback for legacy bundles without zip_url and omits video facade when video_id is null', () => {
    const { fixture, seo } = setup({
      id: MOCK_BUNDLE_LEGACY_NO_ZIP.id,
      bundle$: of(MOCK_BUNDLE_LEGACY_NO_ZIP),
    });
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('lmd-video-facade')).toBeNull();
    expect(el.querySelector('[data-bundle-zip]')).toBeNull();

    const fallback = el.querySelector('[data-zip-fallback]') as HTMLElement;
    expect(fallback).not.toBeNull();
    expect(fallback.textContent).toContain('downloads individuais');
    expect(fallback.querySelector('a[href$="#recursos-individuais"]')).not.toBeNull();
    expect(fallback.className).not.toContain('bg-[var(--bg-surface-warm)]');
    expect(fallback.className).not.toContain('border-[var(--border-strong)]');
    expect(el.textContent).toContain('Apostila PDF Legada');

    // Without video_id, only LearningResource JSON-LD is emitted
    const schemas = seo.currentConfig()?.jsonLd as Array<Record<string, unknown>>;
    expect(schemas.map((s) => s['@type'])).toEqual(['LearningResource']);
  });

  it('opens lightbox modal when clicking a gallery image and supports zoom toggle', () => {
    const { fixture } = setup();
    const galleryTrigger = fixture.nativeElement.querySelector(
      '[data-gallery-item] button',
    ) as HTMLButtonElement;
    expect(galleryTrigger).not.toBeNull();

    galleryTrigger.click();
    fixture.detectChanges();

    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Infográfico Panorama do Capítulo');

    const modalImg = dialog.querySelector('img') as HTMLImageElement;
    expect(modalImg.getAttribute('src')).toBe(
      'https://storage.googleapis.com/lamed-previews/l10-info.webp',
    );

    const zoomBtn = dialog.querySelector('button[data-lightbox-zoom]') as HTMLButtonElement;
    expect(zoomBtn).not.toBeNull();
    zoomBtn.click();
    fixture.detectChanges();
    expect(zoomBtn.getAttribute('aria-pressed')).toBe('true');

    const closeBtn = dialog.querySelector('button[aria-label="Fechar janela"]') as HTMLButtonElement;
    closeBtn.click();
    fixture.detectChanges();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders bible references as plain highlighted text, without opening a drawer', () => {
    const { fixture, bibleServiceMock } = setup();
    const refEl = fixture.nativeElement.querySelector(
      '[data-bible-ref="Salmos 23:1"]',
    ) as HTMLElement;
    expect(refEl).not.toBeNull();
    expect(refEl.tagName).toBe('SPAN');

    refEl.click();
    fixture.detectChanges();

    expect(bibleServiceMock.getVerse).not.toHaveBeenCalled();
    expect(document.body.querySelector('[data-lmd-drawer-panel]')).toBeNull();
  });

  it('supports external article_url, empty id error, and reloadCurrent retry', () => {
    const { fixture, bundleServiceMock } = setup({ id: '' });
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(
      'Identificador do kit não informado',
    );
    TestBed.resetTestingModule();

    const extBundle: BundleDetail = {
      ...MOCK_BUNDLE_LEGACY_NO_ZIP,
      article_url: 'https://lamed148.com.br/artigo-externo',
      article_content: 'Veja mais detalhes.',
    };
    const setupRes = setup({
      id: extBundle.id,
      bundle$: throwError(() => new Error('Boom')),
    });
    const alertBtn = setupRes.fixture.nativeElement.querySelector(
      '[role="alert"] button',
    ) as HTMLButtonElement;
    setupRes.bundleServiceMock.getById.mockReturnValueOnce(of(extBundle));
    alertBtn.click();
    setupRes.fixture.detectChanges();

    const extLink = setupRes.fixture.nativeElement.querySelector(
      'a[href="https://lamed148.com.br/artigo-externo"]',
    ) as HTMLAnchorElement;
    expect(extLink).not.toBeNull();
    expect(extLink.getAttribute('target')).toBe('_blank');
    expect(bundleServiceMock.getById).not.toHaveBeenCalled();
  });

  it('sets SSR RESPONSE_INIT status 404 on not found and 503 on server errors preserving headers', () => {
    const responseInit404: ResponseInit = {};
    const { fixture } = setup({
      id: 'inexistente',
      bundle$: throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found' })),
      responseInit: responseInit404,
    });
    expect(responseInit404.status).toBe(404);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();

    TestBed.resetTestingModule();

    const responseInit503: ResponseInit = {
      headers: new Headers({ 'Content-Type': 'text/html', 'Content-Language': 'pt-BR' }),
    };
    setup({
      id: 'erro-api',
      bundle$: throwError(
        () => new HttpErrorResponse({ status: 500, statusText: 'Server Error' }),
      ),
      responseInit: responseInit503,
    });
    expect(responseInit503.status).toBe(503);
    const headers503 = new Headers(responseInit503.headers);
    expect(headers503.get('Cache-Control')).toBe('no-store');
    expect(headers503.get('Content-Type')).toBe('text/html');
    expect(headers503.get('Content-Language')).toBe('pt-BR');
  });

  it('shows week and date in a single meta line without the duplicated week chip', () => {
    const { fixture } = setup();
    const el: HTMLElement = fixture.nativeElement;

    const meta = el.querySelector('header [data-bundle-meta]') as HTMLElement;
    expect(meta).not.toBeNull();
    expect(meta.textContent).toContain('Semana 10');
    expect(meta.textContent).toContain('·');
    expect(meta.textContent).toContain('2026');

    const weekSpans = Array.from(el.querySelectorAll('header span')).filter((span) =>
      span.textContent?.includes('Semana 10'),
    );
    expect(weekSpans).toHaveLength(0);
  });

  it('shows only the date in the meta line when week_number is missing', () => {
    const { fixture } = setup({
      bundle$: of({ ...MOCK_BUNDLE_FULL, week_number: null }),
    });
    const meta = fixture.nativeElement.querySelector('[data-bundle-meta]') as HTMLElement;
    expect(meta).not.toBeNull();
    expect(meta.textContent).not.toContain('Semana');
    expect(meta.textContent).toContain('2026');
  });

  it('omits the meta line when there is neither week nor date', () => {
    const { fixture } = setup({
      bundle$: of({ ...MOCK_BUNDLE_FULL, week_number: null, published_at: '' }),
    });
    expect(fixture.nativeElement.querySelector('[data-bundle-meta]')).toBeNull();
  });

  it('places the ZIP button first and the compact share bar after it in the actions row', () => {
    const { fixture } = setup();
    const el: HTMLElement = fixture.nativeElement;

    const zip = el.querySelector('[data-bundle-zip]') as HTMLElement;
    const share = el.querySelector('lmd-share-bar') as HTMLElement;
    expect(zip).not.toBeNull();
    expect(share).not.toBeNull();
    expect(zip.compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const copy = share.querySelector('button[data-share="copy"]') as HTMLButtonElement;
    expect(copy.getAttribute('aria-label')).toBe('Copiar link');
  });

  it('places related videos inside the resources section and before the apoie card', () => {
    // Arrange
    const { fixture } = setup();
    const el: HTMLElement = fixture.nativeElement;

    // Act
    const list = el.querySelector('[data-related-videos]') as HTMLElement;

    // Assert
    expect(list).not.toBeNull();
    expect(list.querySelectorAll('li')).toHaveLength(1);
    expect(list.querySelector('a[href="https://www.youtube.com/watch?v=abc123XYZ00"]')).not.toBeNull();
    expect(list.closest('#recursos-individuais')).not.toBeNull();

    const apoie = el.querySelector('lmd-apoie-card') as HTMLElement;
    expect(list.compareDocumentPosition(apoie) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders http(s) URLs in the kit text as safe external links and keeps other schemes as text', () => {
    const bundleWithLinks: BundleDetail = {
      ...MOCK_BUNDLE_FULL,
      article_content:
        'Leia https://lamed148.com.br/a. Não clique javascript:alert(1) em Jo 3:16.',
    };
    const { fixture } = setup({ bundle$: of(bundleWithLinks) });

    const links: HTMLAnchorElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('.reading-measure a'),
    );

    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('https://lamed148.com.br/a');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
    expect(links[0].getAttribute('target')).toBe('_blank');
    expect(fixture.nativeElement.querySelector('.reading-measure').textContent).toContain(
      'javascript:alert(1)',
    );
    expect(fixture.nativeElement.querySelector('[data-bible-ref]')).not.toBeNull();
  });

  it('treats protocol-relative article_url (//evil.com) as external instead of internal route', () => {
    const { fixture } = setup({
      bundle$: of({
        ...MOCK_BUNDLE_FULL,
        article_url: '//evil.com/phishing',
      }),
    });

    const link = fixture.nativeElement.querySelector(
      'a[href="//evil.com/phishing"]',
    ) as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('redirects with SSR 301 preserving Headers and skips updateSeo on vertical mismatch', () => {
    const responseInit301: ResponseInit = {
      status: 200,
      headers: new Headers({ 'Content-Type': 'text/html', 'Content-Language': 'pt-BR' }),
    };
    const seoUpdateMock = vi.fn();

    TestBed.configureTestingModule({
      imports: [BundleDetailComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap({ id: 'bundle-exp-1' })).asObservable(),
            snapshot: { data: {} },
          },
        },
        {
          provide: BundleService,
          useValue: {
            getById: vi.fn().mockReturnValue(
              of({ ...MOCK_BUNDLE_FULL, id: 'bundle-exp-1', vertical: 'exploradores' }),
            ),
          },
        },
        { provide: SeoService, useValue: { update: seoUpdateMock } },
        { provide: RESPONSE_INIT, useValue: responseInit301 },
      ],
    });

    const fixture = TestBed.createComponent(BundleDetailComponent);
    fixture.detectChanges();

    expect(responseInit301.status).toBe(301);
    const headers = new Headers(responseInit301.headers);
    expect(headers.get('Location')).toBe('/exploradores/bundle/bundle-exp-1');
    expect(headers.get('Cache-Control')).toBe('public, max-age=300');
    expect(headers.get('Content-Type')).toBe('text/html');
    expect(headers.get('Content-Language')).toBe('pt-BR');
    expect(seoUpdateMock).not.toHaveBeenCalled();
  });

  it('navigates with replaceUrl=true and skips updateSeo in browser on vertical mismatch', () => {
    const seoUpdateMock = vi.fn();

    TestBed.configureTestingModule({
      imports: [BundleDetailComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap({ id: 'bundle-ado-1' })).asObservable(),
            snapshot: { data: { vertical: 'exploradores' } },
          },
        },
        {
          provide: BundleService,
          useValue: {
            getById: vi.fn().mockReturnValue(
              of({ ...MOCK_BUNDLE_FULL, id: 'bundle-ado-1', vertical: 'adolescentes' }),
            ),
          },
        },
        { provide: SeoService, useValue: { update: seoUpdateMock } },
      ],
    });

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(BundleDetailComponent);
    fixture.detectChanges();

    expect(navSpy).toHaveBeenCalledWith('/bundle/bundle-ado-1', { replaceUrl: true });
    expect(seoUpdateMock).not.toHaveBeenCalled();
  });
});
