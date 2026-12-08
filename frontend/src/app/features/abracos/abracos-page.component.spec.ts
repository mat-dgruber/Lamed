import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import type { TeenBaseItem, TeenBasesKpis } from '../../core/services/teen-bases.service';
import { ToastService } from '../../shared/ui';
import { AbracosPageComponent } from './abracos-page.component';
import { ABRACOS_ROUTES } from './abracos.routes';

const MOCK_KPIS: TeenBasesKpis = {
  total_hugs: 142,
  total_bases: 18,
  ufs_reached: 11,
  countries_reached: 3,
  uf_counts: { SP: 54, RJ: 30, BA: 18, PR: 12 },
  international_counts: { PT: 18, US: 10 },
};

const MOCK_BASES: TeenBaseItem[] = [
  {
    id: 'tb-1',
    name: 'Base Alfa',
    church_or_district: 'IASD Central',
    city: 'Campinas',
    state_code: 'SP',
    country_code: 'BR',
    hugs_count: 34,
  },
  {
    id: 'tb-2',
    name: 'Base Ágape',
    church_or_district: 'Distrito Icaraí',
    city: 'Niterói',
    state_code: 'RJ',
    country_code: 'BR',
    hugs_count: 30,
  },
  {
    id: 'tb-3',
    name: 'Base Tejo',
    church_or_district: 'IASD Lisboa Norte',
    city: 'Lisboa',
    state_code: null,
    country_code: 'PT',
    hugs_count: 18,
  },
  {
    id: 'tb-4',
    name: 'Base Paulista',
    church_or_district: 'IASD Mooca',
    city: 'São Paulo',
    state_code: 'SP',
    country_code: 'BR',
    hugs_count: 20,
  },
];

describe('AbracosPageComponent', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"]')
      .forEach((node) => node.remove());
  });

  const setup = async () => {
    await TestBed.configureTestingModule({
      imports: [AbracosPageComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(AbracosPageComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    const doc = TestBed.inject(DOCUMENT);
    const toast = TestBed.inject(ToastService);
    toast.clear();
    fixture.detectChanges();

    return { fixture, httpMock, doc, toast };
  };

  it('exports ABRACOS_ROUTES with /abracos and /bases-adolescentes redirect', () => {
    expect(ABRACOS_ROUTES).toHaveLength(2);
    expect(ABRACOS_ROUTES[0]?.path).toBe('abracos');
    expect(ABRACOS_ROUTES[0]?.component).toBe(AbracosPageComponent);
    expect(ABRACOS_ROUTES[1]?.path).toBe('bases-adolescentes');
    expect(ABRACOS_ROUTES[1]?.redirectTo).toBe('abracos');
  });

  it('renders KPIs, 27-UF map, international hugs block, Top 3 podium, ranking and JSON-LD', async () => {
    const { fixture, httpMock, doc } = await setup();

    const kpisReq = httpMock.expectOne('/api/teen-bases/kpis');
    kpisReq.flush(MOCK_KPIS);

    const rankingReq = httpMock.expectOne((r) => r.url === '/api/teen-bases/ranking');
    rankingReq.flush(MOCK_BASES);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('142');
    expect(el.textContent).toContain('11 / 27');
    expect(el.querySelectorAll('lmd-brazil-map [data-uf]')).toHaveLength(27);

    // International block
    expect(el.textContent).toContain('Abraços pelo Mundo');
    expect(el.textContent).toContain('Portugal');
    expect(el.textContent).toContain('Estados Unidos');

    // Podium Top 3
    const podium = el.querySelector('[data-testid="abracos-podium"]');
    expect(podium).not.toBeNull();
    expect(podium?.textContent).toContain('Base Alfa');
    expect(podium?.textContent).toContain('Base Ágape');
    expect(podium?.textContent).toContain('Base Paulista');

    // Responsive ranking views (table >= 700px and cards < 700px)
    expect(el.querySelector('[data-testid="abracos-ranking-table"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="abracos-ranking-cards"]')).not.toBeNull();

    // SEO WebPage + BreadcrumbList JSON-LD
    const jsonLdScripts = Array.from(
      doc.head.querySelectorAll('script[type="application/ld+json"]'),
    );
    expect(jsonLdScripts.length).toBeGreaterThanOrEqual(2);
    const hasWebPage = jsonLdScripts.some((s) => (s.textContent ?? '').includes('"WebPage"'));
    expect(hasWebPage).toBe(true);
    httpMock.verify();
  });

  it('filters ranking when selecting a UF on the Brazil map or clicking an international country', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne('/api/teen-bases/kpis').flush(MOCK_KPIS);
    httpMock.expectOne((r) => r.url === '/api/teen-bases/ranking').flush(MOCK_BASES);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const spPath = el.querySelector<SVGElement>('lmd-brazil-map [data-uf="SP"]');
    spPath!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    const spReq = httpMock.expectOne(
      (r) => r.url === '/api/teen-bases/ranking' && r.params.get('uf') === 'SP',
    );
    spReq.flush(MOCK_BASES.filter((b) => b.state_code === 'SP'));
    fixture.detectChanges();

    const table = el.querySelector('[data-testid="abracos-ranking-table"]');
    expect(table?.textContent).toContain('Base Alfa');
    expect(table?.textContent).not.toContain('Base Ágape');

    // Filter by Portugal in international block
    const ptBtn = el.querySelector<HTMLButtonElement>('[data-testid="intl-country-PT"]');
    expect(ptBtn).not.toBeNull();
    ptBtn!.click();
    fixture.detectChanges();

    const ptReq = httpMock.expectOne(
      (r) => r.url === '/api/teen-bases/ranking' && r.params.get('country_code') === 'PT',
    );
    ptReq.flush(MOCK_BASES.filter((b) => b.country_code === 'PT'));
    fixture.detectChanges();

    expect(table?.textContent).toContain('Base Tejo');
    httpMock.verify();
  });

  it('guides recovery on invalid form submit and submits anonymous LGPD-compliant hug request', async () => {
    const { fixture, httpMock, toast } = await setup();

    httpMock.expectOne('/api/teen-bases/kpis').flush(MOCK_KPIS);
    httpMock.expectOne((r) => r.url === '/api/teen-bases/ranking').flush(MOCK_BASES);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('LGPD');
    expect(el.querySelector('input[name="requester_name"]')).toBeNull();
    expect(el.querySelector('input[type="email"]')).toBeNull();
    expect(el.querySelector('input[type="tel"]')).toBeNull();

    // Submit empty form -> guided recovery (aria-invalid + toast + focus)
    const form = el.querySelector<HTMLFormElement>('form[data-testid="hug-request-form"]');
    expect(form).not.toBeNull();
    form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const baseInput = el.querySelector<HTMLInputElement>('#hug-base-name');
    expect(baseInput?.getAttribute('aria-invalid')).toBe('true');
    expect(toast.toasts().length).toBeGreaterThanOrEqual(1);
    expect(toast.toasts()[0]?.message).toContain('Nome da Base');

    // Fill valid fields and submit
    fixture.componentInstance.hugForm.setValue({
      base_name: 'Base Lamed',
      church_or_district: 'IASD Central',
      city: 'Curitiba',
      country_code: 'BR',
      state_code: 'PR',
      message: 'Abraço especial para nossa base!',
      honeypot: '',
    });
    fixture.detectChanges();

    form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const postReq = httpMock.expectOne('/api/teen-bases/requests');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({
      base_name: 'Base Lamed',
      church_or_district: 'IASD Central',
      city: 'Curitiba',
      state_code: 'PR',
      country_code: 'BR',
      message: 'Abraço especial para nossa base!',
    });
    postReq.flush({ id: 'hr-99', status: 'pending' });
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="hug-request-success"]')?.textContent).toContain('hr-99');
    httpMock.verify();
  });

  it('supports search query, international request without BR UF, and error/retry states', async () => {
    const { fixture, httpMock } = await setup();

    httpMock.expectOne('/api/teen-bases/kpis').flush(MOCK_KPIS);
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking')
      .flush('Server Error', { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Não foi possível carregar o ranking');

    // Retry ranking load
    fixture.componentInstance.reloadRanking();
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/teen-bases/ranking').flush(MOCK_BASES);
    fixture.detectChanges();

    // Search filter
    fixture.componentInstance.onSearchChange('Campinas');
    fixture.detectChanges();
    const searchReq = httpMock.expectOne(
      (r) => r.url === '/api/teen-bases/ranking' && r.params.get('q') === 'Campinas',
    );
    searchReq.flush([MOCK_BASES[0]]);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="abracos-ranking-table"]')?.textContent).toContain(
      'Base Alfa',
    );

    // International hug request (PT without state_code) hitting 429 error
    fixture.componentInstance.hugForm.setValue({
      base_name: 'Base Porto',
      church_or_district: '',
      city: 'Porto',
      country_code: 'PT',
      state_code: '',
      message: 'Abraço de Portugal!',
      honeypot: '',
    });
    fixture.detectChanges();

    const form = el.querySelector<HTMLFormElement>('form[data-testid="hug-request-form"]');
    form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const postReq = httpMock.expectOne('/api/teen-bases/requests');
    expect(postReq.request.body).toEqual({
      base_name: 'Base Porto',
      city: 'Porto',
      country_code: 'PT',
      message: 'Abraço de Portugal!',
    });
    postReq.flush(
      { detail: 'Too many requests' },
      { status: 429, statusText: 'Too Many Requests' },
    );
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="hug-request-error"]')?.textContent).toContain(
      'Aguarde alguns segundos',
    );
    httpMock.verify();
  });
});
