import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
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
  resources: [],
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

  it('highlights the latest bundle with Abrir Kit da Aula and Baixar Tudo (.ZIP) CTAs', () => {
    const { fixture, bundleServiceMock } = setup();

    expect(bundleServiceMock.getLatest).toHaveBeenCalledTimes(1);
    const hero = fixture.nativeElement.querySelector('lmd-sculpt-hero') as HTMLElement;
    expect(hero).not.toBeNull();
    expect(hero.textContent).toContain('Lição 10 — Esperança na Tempestade');

    const openCta = hero.querySelector('a[href="/bundle/bundle-2026-q4-l10"]') as HTMLAnchorElement;
    expect(openCta).not.toBeNull();
    expect(openCta.textContent).toContain('Abrir Kit da Aula');

    const zipCta = hero.querySelector(
      'a[href="https://storage.googleapis.com/lamed-bundles/2026-Q4-L10.zip"]',
    ) as HTMLAnchorElement;
    expect(zipCta).not.toBeNull();
    expect(zipCta.textContent).toContain('Baixar Tudo (.ZIP)');
  });

  it('renders notched cards grid and emits CollectionPage + ItemList JSON-LD', () => {
    const { fixture, seo } = setup();

    const cards = fixture.nativeElement.querySelectorAll('lmd-notched-card');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('2026-Q4-L10');
    expect(cards[0].textContent).toContain('5 recursos');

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

    expect(fixture.nativeElement.querySelectorAll('lmd-notched-card').length).toBe(2);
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

    expect(fixture.nativeElement.querySelectorAll('lmd-notched-card').length).toBe(2);
  });
});
