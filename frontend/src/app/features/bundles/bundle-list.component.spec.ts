import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeoService } from '../../core/seo/seo.service';
import {
  BundleDetail,
  BundleListResponse,
  BundleService,
  BundleSummary,
} from '../../core/services/bundle.service';
import { BundleListComponent } from './bundle-list.component';

const MOCK_LATEST: BundleDetail = {
  id: 'bundle-2026-q4-l10',
  title: 'Lição 10 — Esperança na Tempestade',
  description: 'Kit completo da semana com slides, guia do professor, infográfico e podcast.',
  week_number: 10,
  year: 2026,
  quarter: 4,
  lesson_key: '2026-Q4-L10',
  author: 'Equipe Lamed',
  video_id: 'dQw4w9WgXcQ',
  thumbnail_url: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view',
  zip_url: 'https://storage.googleapis.com/lamed-bundles/2026-Q4-L10.zip',
  resource_types: ['pdf', 'slides', 'infografico', 'audio', 'video'],
  is_active: true,
  published_at: '2026-12-05T10:00:00Z',
  resources: [
    { title: 'Slides', type: 'slides', url: 'https://drive.google.com/s1' },
    { title: 'Guia', type: 'pdf', url: 'https://drive.google.com/p1' },
    { title: 'Podcast', type: 'audio', url: 'https://drive.google.com/a1' },
  ],
};

const MOCK_ITEMS: BundleSummary[] = [
  MOCK_LATEST,
  {
    id: 'bundle-2026-q3-l05',
    title: 'Lição 05 — Aliança Eterna',
    description: 'Materiais extras do 3º trimestre com mapas mentais.',
    week_number: 5,
    year: 2026,
    quarter: 3,
    lesson_key: '2026-Q3-L05',
    author: 'Matheus Diniz',
    video_id: null,
    thumbnail_url: 'https://storage.googleapis.com/lamed-thumbs/l05.webp',
    zip_url: null,
    resource_types: ['pdf', 'mapa_mental', 'guia'],
    is_active: true,
    published_at: '2026-08-01T10:00:00Z',
  },
];

describe('BundleListComponent', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"]')
      .forEach((node) => node.remove());
    vi.restoreAllMocks();
  });

  function setup(options?: {
    latest$?: ReturnType<typeof of<BundleDetail>>;
    listFn?: (params?: Record<string, unknown>) => ReturnType<typeof of<BundleListResponse>>;
  }) {
    const bundleServiceMock = {
      getLatest: vi.fn().mockReturnValue(options?.latest$ ?? of(MOCK_LATEST)),
      list: vi.fn().mockImplementation(
        options?.listFn ??
          (() =>
            of({
              items: MOCK_ITEMS,
              next_cursor: 'bundle-2026-q3-l05',
              total: 44,
            })),
      ),
    };

    TestBed.configureTestingModule({
      imports: [BundleListComponent],
      providers: [
        provideRouter([]),
        { provide: BundleService, useValue: bundleServiceMock },
      ],
    });

    const fixture: ComponentFixture<BundleListComponent> =
      TestBed.createComponent(BundleListComponent);
    const seo = TestBed.inject(SeoService);
    fixture.detectChanges();

    return { fixture, bundleServiceMock, seo };
  }

  function findAnchorByText(root: HTMLElement, text: string): HTMLAnchorElement | undefined {
    return Array.from(root.querySelectorAll('a')).find((a) =>
      a.textContent?.includes(text),
    ) as HTMLAnchorElement | undefined;
  }

  it('highlights the latest bundle in a split featured block with Abrir Kit da Aula and Baixar Tudo (.ZIP) CTAs', () => {
    const { fixture, bundleServiceMock } = setup();

    expect(bundleServiceMock.getLatest).toHaveBeenCalledTimes(1);
    const featured = fixture.nativeElement.querySelector('[data-featured-bundle]') as HTMLElement;
    expect(featured).not.toBeNull();
    expect(featured.textContent).toContain('Lição 10 — Esperança na Tempestade');

    const openCta = findAnchorByText(featured, 'Abrir Kit da Aula');
    expect(openCta).toBeDefined();
    expect(openCta?.getAttribute('href')).toBe('/bundle/bundle-2026-q4-l10');

    const zipCta = findAnchorByText(featured, 'Baixar Tudo (.ZIP)');
    expect(zipCta).toBeDefined();
    expect(zipCta?.getAttribute('href')).toBe(
      'https://storage.googleapis.com/lamed-bundles/2026-Q4-L10.zip',
    );
  });

  it('shows the featured video only as a small corner pill on the cover, not inside the content block', () => {
    const { fixture } = setup();

    const featured = fixture.nativeElement.querySelector('[data-featured-bundle]') as HTMLElement;
    expect(featured.textContent?.match(/Vídeo da lição/g)).toHaveLength(1);
    expect(featured.textContent).not.toContain('Vídeo Principal');

    const pill = Array.from(featured.querySelectorAll('span')).find((el) =>
      el.textContent?.includes('Vídeo da lição'),
    ) as HTMLElement;
    expect(pill.classList.contains('top-3')).toBe(true);
    expect(pill.classList.contains('left-3')).toBe(true);
  });

  it('renders the featured block on neutral surface, without the wine background', () => {
    const { fixture } = setup();

    const featured = fixture.nativeElement.querySelector('[data-featured-bundle]') as HTMLElement;
    expect(featured.classList.contains('bg-[var(--bg-sculpt)]')).toBe(false);
    expect(featured.classList.contains('bg-[var(--bg-surface)]')).toBe(true);
  });

  it('draws each content chip with a thin outline instead of a filled background', () => {
    const { fixture } = setup();

    const section = fixture.nativeElement.querySelector(
      '[aria-labelledby="featured-bundle-content-heading"]',
    ) as HTMLElement;
    const chips = Array.from(section.querySelectorAll('li')) as HTMLElement[];
    expect(chips.length).toBeGreaterThan(0);
    for (const chip of chips) {
      expect(chip.classList.contains('border')).toBe(true);
      expect(chip.classList.contains('bg-[var(--bg-surface-warm)]')).toBe(false);
    }
  });

  it('shows the content block with one chip per material type and its count', () => {
    const { fixture } = setup();

    const featured = fixture.nativeElement.querySelector('[data-featured-bundle]') as HTMLElement;
    expect(featured.textContent).toContain('Conteúdo Deste Estudo');
    expect(featured.textContent).toContain('PDF ×1');
    expect(featured.textContent).toContain('Slides ×1');
    expect(featured.textContent).toContain('Áudio ×1');
    expect(featured.textContent).not.toContain('Materiais para Download');
    expect(featured.textContent).not.toContain('Arquivos:');
  });

  it('groups repeated material types into a single chip with the total count', () => {
    const { fixture } = setup({
      latest$: of({
        ...MOCK_LATEST,
        resources: [
          { title: 'Guia 1', type: 'pdf', url: 'https://drive.google.com/p1' },
          { title: 'Guia 2', type: 'pdf', url: 'https://drive.google.com/p2' },
          { title: 'Slides', type: 'slides', url: 'https://drive.google.com/s1' },
        ],
      }),
    });

    const featured = fixture.nativeElement.querySelector('[data-featured-bundle]') as HTMLElement;
    expect(featured.textContent).toContain('PDF ×2');
    expect(featured.textContent).toContain('Slides ×1');
  });

  it('falls back to resource_types with one chip per type when the resources list is missing', () => {
    const { fixture } = setup({
      latest$: of({ ...MOCK_LATEST, resources: [], resource_types: ['pdf', 'slides'] }),
    });

    const featured = fixture.nativeElement.querySelector('[data-featured-bundle]') as HTMLElement;
    expect(featured.textContent).toContain('PDF ×1');
    expect(featured.textContent).toContain('Slides ×1');
  });

  it('groups unknown or missing material types under Outros', () => {
    const { fixture } = setup({
      latest$: of({
        ...MOCK_LATEST,
        resources: [{ title: 'Extra', type: 'kit_extra', url: 'https://drive.google.com/x1' }],
      }),
    });

    const featured = fixture.nativeElement.querySelector('[data-featured-bundle]') as HTMLElement;
    expect(featured.textContent).toContain('Outros ×1');
  });

  it('hides the content block when the bundle has no materials at all', () => {
    const { fixture } = setup({
      latest$: of({ ...MOCK_LATEST, resources: [], resource_types: [] }),
    });

    const featured = fixture.nativeElement.querySelector('[data-featured-bundle]') as HTMLElement;
    expect(featured.textContent).not.toContain('Conteúdo Deste Estudo');
  });

  it('renders the grid of bundle cards without repeating the featured bundle and emits CollectionPage + ItemList JSON-LD', () => {
    const { fixture, seo } = setup();

    const cards = fixture.nativeElement.querySelectorAll('[data-bundle-card]');
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('2026-Q3-L05');
    expect(cards[0].textContent).toContain('3 recursos');

    const config = seo.currentConfig();
    expect(config?.path).toBe('/materiais-extras');
    const schemas = config?.jsonLd as Array<Record<string, unknown>>;
    expect(Array.isArray(schemas)).toBe(true);
    expect(schemas.map((s) => s['@type'])).toEqual(['CollectionPage', 'ItemList']);
    const itemList = schemas[1] as { itemListElement: Array<{ url: string; name: string }> };
    expect(itemList.itemListElement).toHaveLength(2);
    expect(itemList.itemListElement[0].url).toBe(
      'https://lamed148.com.br/bundle/bundle-2026-q4-l10',
    );
  });

  it('filters by quarter (year/quarter), resource type, and search term', () => {
    const { fixture, bundleServiceMock } = setup();

    // Filter by quarter
    const quarterHost = fixture.nativeElement.querySelector(
      'lmd-select[data-filter="quarter"]',
    ) as HTMLElement;
    expect(quarterHost).not.toBeNull();
    (quarterHost.querySelector('button[role="combobox"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const q3Option = Array.from(quarterHost.querySelectorAll('[role="option"]')).find(
      (o) => o.textContent?.includes('2026') && o.textContent?.includes('3'),
    ) as HTMLButtonElement;
    q3Option.click();
    fixture.detectChanges();

    expect(bundleServiceMock.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        year: 2026,
        quarter: 3,
      }),
    );

    // Filter by resource type
    const slidesBtn = fixture.nativeElement.querySelector(
      'button[data-resource-type="slides"]',
    ) as HTMLButtonElement;
    expect(slidesBtn).not.toBeNull();
    slidesBtn.click();
    fixture.detectChanges();

    expect(bundleServiceMock.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        year: 2026,
        quarter: 3,
        resource_type: 'slides',
      }),
    );

    // Filter by search submission
    const searchForm = fixture.nativeElement.querySelector(
      'lmd-search-bar form',
    ) as HTMLFormElement;
    const searchInput = fixture.nativeElement.querySelector(
      'lmd-search-bar input[type="search"]',
    ) as HTMLInputElement;
    searchInput.value = 'esperança';
    searchInput.dispatchEvent(new Event('input'));
    searchForm.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(bundleServiceMock.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        year: 2026,
        quarter: 3,
        resource_type: 'slides',
        q: 'esperança',
      }),
    );
  });

  it('handles cursor pagination and error retry state', () => {
    const { fixture, bundleServiceMock } = setup();

    const nextBtn = fixture.nativeElement.querySelector(
      'lmd-pagination button[data-dir="next"]',
    ) as HTMLButtonElement;
    expect(nextBtn.disabled).toBe(false);
    nextBtn.click();
    fixture.detectChanges();

    expect(bundleServiceMock.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ start_after_id: 'bundle-2026-q3-l05' }),
    );

    // Trigger error on reload
    bundleServiceMock.list.mockReturnValueOnce(throwError(() => new Error('Network error')));
    const prevBtn = fixture.nativeElement.querySelector(
      'lmd-pagination button[data-dir="prev"]',
    ) as HTMLButtonElement;
    prevBtn.click();
    fixture.detectChanges();

    const alertEl = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alertEl).not.toBeNull();

    bundleServiceMock.list.mockReturnValueOnce(of({ items: MOCK_ITEMS, next_cursor: null }));
    const retryBtn = alertEl.querySelector('button') as HTMLButtonElement;
    retryBtn.click();
    fixture.detectChanges();

    // Página 1 sem filtros: o destaque sai do grid, sobra 1 card.
    expect(fixture.nativeElement.querySelectorAll('[data-bundle-card]').length).toBe(1);
  });

  it('shows empty state when no bundles match filters and clears filters on action', () => {
    const { fixture, bundleServiceMock } = setup({
      listFn: () => of({ items: [], next_cursor: null, total: 0 }),
    });

    expect(fixture.nativeElement.textContent).toContain('Nenhum kit encontrado');
    bundleServiceMock.list.mockReturnValueOnce(of({ items: MOCK_ITEMS, next_cursor: null }));

    const clearBtn = fixture.nativeElement.querySelector(
      'lmd-state-view button',
    ) as HTMLButtonElement;
    clearBtn.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[data-bundle-card]').length).toBe(1);
  });

  it('does not render the kicker above the title', () => {
    const { fixture } = setup();

    expect(fixture.nativeElement.textContent).not.toContain('Biblioteca da Escola Sabatina');
  });

  it('keeps a single h1 and no featured block when there is no latest bundle', () => {
    const { fixture } = setup({ latest$: throwError(() => new Error('offline')) as never });

    expect(fixture.nativeElement.querySelector('[data-featured-bundle]')).toBeNull();
    const headings = fixture.nativeElement.querySelectorAll('h1');
    expect(headings.length).toBe(1);
    expect(headings[0].textContent).toContain('Materiais Extras');
  });

  it('ignores a stale list response that resolves after a newer filter request', () => {
    const { fixture, bundleServiceMock } = setup();
    const staleResponse$ = new Subject<BundleListResponse>();
    const freshResponse$ = new Subject<BundleListResponse>();
    bundleServiceMock.list.mockReturnValueOnce(staleResponse$.asObservable() as never);
    bundleServiceMock.list.mockReturnValueOnce(freshResponse$.asObservable() as never);

    (fixture.nativeElement.querySelector('button[data-resource-type="slides"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button[data-resource-type="all"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    freshResponse$.next({ items: [MOCK_ITEMS[1]], next_cursor: null, total: 1 });
    freshResponse$.complete();
    staleResponse$.next({ items: MOCK_ITEMS, next_cursor: null, total: 2 });
    staleResponse$.complete();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[data-bundle-card]').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('1 kits disponíveis');
  });

  it('keeps the bundles grid visible with lmd-refreshing while reloading', () => {
    const { fixture, bundleServiceMock } = setup();
    const pending$ = new Subject<BundleListResponse>();
    bundleServiceMock.list.mockReturnValueOnce(pending$.asObservable() as never);

    (fixture.nativeElement.querySelector('button[data-resource-type="slides"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const grid = fixture.nativeElement.querySelector('[data-bundles-grid]') as HTMLElement;
    expect(grid).not.toBeNull();
    expect(grid.classList.contains('lmd-refreshing')).toBe(true);
    expect(grid.getAttribute('aria-busy')).toBe('true');
    expect(fixture.nativeElement.querySelectorAll('[data-skeleton]').length).toBe(0);

    pending$.next({ items: [MOCK_ITEMS[0]], next_cursor: null, total: 1 });
    pending$.complete();
    fixture.detectChanges();
  });
});
