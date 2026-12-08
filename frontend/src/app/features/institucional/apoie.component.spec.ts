import { DOCUMENT } from '@angular/common';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { ApoieComponent } from './apoie.component';

describe('ApoieComponent', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"], link[rel="canonical"]')
      .forEach((el) => el.remove());
  });

  const setup = async (platform: 'browser' | 'server' = 'browser') => {
    await TestBed.configureTestingModule({
      imports: [ApoieComponent],
      providers: [provideRouter([]), { provide: PLATFORM_ID, useValue: platform }],
    }).compileComponents();

    const fixture = TestBed.createComponent(ApoieComponent);
    const doc = TestBed.inject(DOCUMENT);
    fixture.detectChanges();
    return { fixture, doc, el: fixture.nativeElement as HTMLElement };
  };

  it('renders 55% vs 45% transparency in native SVG and accessible table (without Chart.js)', async () => {
    const { el } = await setup();

    expect(el.textContent).toContain('Transparência e Impacto');
    expect(el.textContent).toContain('55%');
    expect(el.textContent).toContain('45%');

    const svg = el.querySelector('svg[data-transparency-chart][role="img"]');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('aria-label')).toContain('55%');
    expect(svg?.getAttribute('aria-label')).toContain('45%');
    expect(el.querySelector('canvas')).toBeNull();

    const table = el.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.textContent).toContain('55%');
    expect(table?.textContent).toContain('45%');
  });

  it('renders YouTube Membership card, Valeu notched card, ShareBar, and explicit anti-scam ZERO PIX warning', async () => {
    const { el } = await setup();

    const joinLink = el.querySelector<HTMLAnchorElement>(`a[href="${LAMED_SOCIAL_LINKS.youtubeJoin}"]`);
    expect(joinLink).not.toBeNull();

    const valeuImg = el.querySelector<HTMLImageElement>('img[src="/assets/brand/valeu.png"]');
    expect(valeuImg).not.toBeNull();

    expect(el.querySelector('lmd-share-bar')).not.toBeNull();

    const antiScam = el.querySelector('[data-anti-scam-notice]');
    expect(antiScam).not.toBeNull();
    expect(antiScam?.textContent).toContain('YouTube');
    expect(antiScam?.textContent).toMatch(/ZERO PIX|não realiza cobranças nem recebe PIX/i);
  });

  it('renders KpiAbracosComponent in clientOnly mode so prerender HTML emits placeholder safely', async () => {
    const { el } = await setup('server');
    const placeholder = el.querySelector('lmd-kpi-abracos [data-kpi-placeholder]');
    expect(placeholder).not.toBeNull();
  });

  it('configures SEO and WebPage + Organization JSON-LD', async () => {
    const { doc } = await setup();

    const canonical = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    expect(canonical?.getAttribute('href')).toBe('https://lamed148.com.br/apoie');

    const jsonLd = JSON.parse(
      doc.head.querySelector('script[type="application/ld+json"]')?.textContent ?? '[]',
    ) as Array<Record<string, unknown>>;
    expect(jsonLd.map((item) => item['@type'])).toEqual(['WebPage', 'Organization']);
  });
});
