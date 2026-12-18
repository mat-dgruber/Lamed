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

  it('breaks the 55% social/missionary share into four destinations that sum to 55', async () => {
    const { el } = await setup();

    const items = Array.from(el.querySelectorAll<HTMLElement>('[data-breakdown-item]'));
    expect(items).toHaveLength(4);

    const total = items.reduce((sum, item) => sum + Number(item.dataset['percent']), 0);
    expect(total).toBe(55);
    expect(items.map((item) => item.dataset['percent'])).toEqual(['20', '20', '10', '5']);
  });

  it('shows the 55% breakdown as a visible accessible table with a total row', async () => {
    const { el } = await setup();

    const table = el.querySelector<HTMLTableElement>('table[data-breakdown-table]');
    expect(table).not.toBeNull();
    expect(table?.querySelector('caption')?.textContent).toContain('55%');
    expect(table?.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(table?.textContent).toContain('Missão Global');
    expect(table?.textContent).toContain('Oferta (IASD)');
  });

  it('keeps a single eyebrow in the page, avoiding repeated uppercase kickers', async () => {
    const { el } = await setup();

    const eyebrows = el.querySelectorAll('[data-eyebrow]');
    expect(eyebrows).toHaveLength(1);
    expect(eyebrows[0]?.textContent).toContain('Prestação de contas');
  });

  it('uses design tokens instead of hardcoded hex colors in page markup', async () => {
    const { el } = await setup();

    const pageNodes = Array.from(el.querySelectorAll<HTMLElement>('[class], [stroke]')).filter(
      (node) => !node.closest('lmd-kpi-abracos'),
    );
    const hexInClass = pageNodes.some((node) => /#[0-9a-fA-F]{3,8}/.test(node.getAttribute('class') ?? ''));
    const hexInStroke = pageNodes.some((node) => /^#/.test(node.getAttribute('stroke') ?? ''));

    expect(hexInClass).toBe(false);
    expect(hexInStroke).toBe(false);
  });

  it('exposes the anti-scam notice as a note landmark', async () => {
    const { el } = await setup();

    expect(el.querySelector('[data-anti-scam-notice][role="note"]')).not.toBeNull();
  });

  it('updates donut center label and breakdown row highlight on interactive selection', async () => {
    const { fixture, el } = await setup();

    const operacaoToggle = el.querySelector<HTMLButtonElement>('[data-chart-toggle="operacao"]')!;
    operacaoToggle.click();
    fixture.detectChanges();

    expect(operacaoToggle.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('[data-chart-center-value]')?.textContent?.trim()).toBe('45%');
    expect(el.querySelector('[data-chart-center-label]')?.textContent?.trim()).toBe('Operação');

    const missaoItem = el.querySelector<HTMLElement>('[data-breakdown-id="missao"]')!;
    missaoItem.click();
    fixture.detectChanges();

    const missaoRow = el.querySelector<HTMLElement>('[data-breakdown-row="missao"]')!;
    expect(missaoRow.classList.contains('bg-[var(--bg-surface-warm)]')).toBe(true);
  });
});
