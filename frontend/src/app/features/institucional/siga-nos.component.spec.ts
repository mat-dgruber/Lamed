import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { HomeService, HomeSummary } from '../../core/services/home.service';
import { SigaNosComponent } from './siga-nos.component';

function makeSummaryWithBundle(): HomeSummary {
  return {
    latest_bundle: {
      id: 'bundle-2026-w10',
      title: 'Lição 10 — O Tempo de Angústia',
      description: 'Slides, mapa mental e PDF completo para a Escola Sabatina.',
      week_number: 10,
      year: 2026,
      quarter: 4,
      lesson_key: '2026-Q4-L10',
      video_id: 'abc123xyz',
      zip_url: 'https://cdn.lamed148.com.br/bundles/l10.zip',
      resource_types: ['pdf', 'slides'],
      is_active: true,
      published_at: '2026-12-05T10:00:00Z',
    },
    latest_articles: [],
    latest_videos: [],
    stats: { total_articles: 10, total_bundles: 20, total_videos: 30 },
    abracos_kpis: {
      total_hugs: 100,
      total_bases: 20,
      ufs_reached: 10,
      countries_reached: 2,
      uf_counts: {},
      international_counts: {},
    },
  };
}

describe('SigaNosComponent', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"], link[rel="canonical"]')
      .forEach((el) => el.remove());
  });

  const setup = async (homeServiceMock = { getSummary: vi.fn(() => of(makeSummaryWithBundle())) }) => {
    await TestBed.configureTestingModule({
      imports: [SigaNosComponent],
      providers: [provideRouter([]), { provide: HomeService, useValue: homeServiceMock }],
    }).compileComponents();

    const fixture = TestBed.createComponent(SigaNosComponent);
    const doc = TestBed.inject(DOCUMENT);
    fixture.detectChanges();
    return { fixture, doc, el: fixture.nativeElement as HTMLElement };
  };

  it('renders avatar lamed-logo.png, dynamic Bundle da Semana card, and >=52px action stack', async () => {
    const { el, doc } = await setup();

    const logo = el.querySelector<HTMLImageElement>('img[src="/assets/brand/lamed-logo.png"]');
    expect(logo).not.toBeNull();

    const bundleCard = el.querySelector('[data-siga-bundle]');
    expect(bundleCard?.textContent).toContain('Lição 10 — O Tempo de Angústia');
    expect(bundleCard?.querySelector('a[href="/bundle/bundle-2026-w10"]')).not.toBeNull();
    expect(
      bundleCard?.querySelector('a[href="https://cdn.lamed148.com.br/bundles/l10.zip"]'),
    ).not.toBeNull();
    expect(
      bundleCard?.querySelector('a[href="https://www.youtube.com/watch?v=abc123xyz"]'),
    ).not.toBeNull();

    const stackItems = Array.from(el.querySelectorAll<HTMLElement>('[data-siga-link]'));
    expect(stackItems).toHaveLength(7);
    for (const item of stackItems) {
      expect(item.className).toContain('min-h-[52px]');
    }

    expect(el.querySelector(`a[href="${LAMED_SOCIAL_LINKS.youtube}"]`)).not.toBeNull();
    expect(el.querySelector(`a[href="${LAMED_SOCIAL_LINKS.instagram}"]`)).not.toBeNull();
    expect(el.querySelector(`a[href="${LAMED_SOCIAL_LINKS.tiktok}"]`)).not.toBeNull();
    expect(el.querySelector('a[href="/abracos"]')).not.toBeNull();
    expect(el.querySelector('a[href="/apoie"]')).not.toBeNull();
    expect(el.querySelector('a[href="/contato"]')).not.toBeNull();
    expect(el.querySelector('a[href="/"]')).not.toBeNull();

    expect(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://lamed148.com.br/siga-nos',
    );
  });

  it('renders fallback link to /materiais-extras when HomeService fails or returns no bundle', async () => {
    const { el } = await setup({
      getSummary: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 503 }))),
    });

    expect(el.querySelector('a[href="/materiais-extras"]')).not.toBeNull();
  });
});
