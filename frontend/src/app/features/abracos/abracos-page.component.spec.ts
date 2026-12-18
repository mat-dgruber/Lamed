import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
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

  const flushInitial = (
    httpMock: HttpTestingController,
    bases: TeenBaseItem[] = MOCK_BASES,
    kpis: TeenBasesKpis = MOCK_KPIS,
  ) => {
    httpMock.expectOne('/api/teen-bases/kpis').flush(kpis);
    httpMock.expectOne((r) => r.url === '/api/teen-bases/ranking').flush(bases);
  };

  const openDrawer = (fixture: ComponentFixture<AbracosPageComponent>): HTMLButtonElement => {
    const cta = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="hero-request-cta"] button',
    )!;
    cta.focus();
    cta.click();
    fixture.detectChanges();
    return cta;
  };

  const drawerPanel = () => document.body.querySelector<HTMLElement>('[data-lmd-drawer-panel]');

  it('hero: CTA primário abre o drawer; Esc fecha e devolve o foco ao CTA', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    expect(drawerPanel()).toBeNull();
    const cta = openDrawer(fixture);

    const panel = drawerPanel();
    expect(panel).not.toBeNull();
    expect(panel!.textContent).toContain('Pedir um Abraço');
    expect(panel!.textContent).toContain('LGPD');
    expect(panel!.querySelector('form[data-testid="hug-request-form"]')).not.toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(drawerPanel()).toBeNull();
    expect(document.activeElement).toBe(cta);
    httpMock.verify();
  });

  it('cabeçalho: não exibe CTA secundário para Guia de Estudos', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const guide = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="hero-guide-cta"]',
    );
    expect(guide).toBeNull();
    httpMock.verify();
  });

  it('exports ABRACOS_ROUTES with lazy AbracosPageComponent', async () => {
    expect(ABRACOS_ROUTES).toHaveLength(1);
    expect(ABRACOS_ROUTES[0]?.path).toBe('');
    expect(await ABRACOS_ROUTES[0]?.loadComponent?.()).toBe(AbracosPageComponent);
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

    flushInitial(httpMock);
    fixture.detectChanges();

    openDrawer(fixture);
    const body = document.body;
    expect(drawerPanel()?.textContent).toContain('LGPD');
    expect(body.querySelector('input[name="requester_name"]')).toBeNull();
    expect(body.querySelector('input[type="email"]')).toBeNull();
    expect(body.querySelector('input[type="tel"]')).toBeNull();

    // Submit empty form -> guided recovery (aria-invalid + toast + focus)
    const form = body.querySelector<HTMLFormElement>('form[data-testid="hug-request-form"]');
    expect(form).not.toBeNull();
    form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    const baseInput = body.querySelector<HTMLInputElement>('#hug-base-name');
    expect(baseInput?.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(baseInput);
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

    expect(body.querySelector('[data-testid="hug-request-success"]')?.textContent).toContain(
      'hr-99',
    );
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
    openDrawer(fixture);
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

    const form = document.body.querySelector<HTMLFormElement>(
      'form[data-testid="hug-request-form"]',
    );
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

    expect(document.body.querySelector('[data-testid="hug-request-error"]')?.textContent).toContain(
      'Aguarde alguns segundos',
    );
    httpMock.verify();
  });

  const VALID_REQUEST = {
    base_name: 'Base Lamed',
    church_or_district: '',
    city: 'Curitiba',
    country_code: 'BR',
    state_code: 'PR',
    message: 'Abraço especial para nossa base!',
    honeypot: '',
  };

  it('ignora segundo envio enquanto submitting e mantém o drawer aberto ao clicar no backdrop', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();
    openDrawer(fixture);

    fixture.componentInstance.hugForm.setValue(VALID_REQUEST);
    fixture.componentInstance.onSubmitRequest();
    fixture.componentInstance.onSubmitRequest();
    fixture.detectChanges();

    const post = httpMock.expectOne('/api/teen-bases/requests'); // falha se houver 2 POSTs
    expect(
      document.body
        .querySelector('form[data-testid="hug-request-form"]')
        ?.getAttribute('aria-busy'),
    ).toBe('true');

    document.body.querySelector<HTMLElement>('.lmd-drawer-backdrop')!.click();
    fixture.detectChanges();
    expect(drawerPanel()).not.toBeNull();

    post.flush({ id: 'hr-1', status: 'pending' });
    fixture.detectChanges();
    expect(fixture.componentInstance.submitting()).toBe(false);

    document.body.querySelector<HTMLElement>('.lmd-drawer-backdrop')!.click();
    fixture.detectChanges();
    expect(drawerPanel()).toBeNull();
    httpMock.verify();
  });

  it('sucesso: mostra protocolo no drawer, foca o painel de sucesso e permite novo pedido', async () => {
    const { fixture, httpMock, toast } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();
    openDrawer(fixture);

    fixture.componentInstance.hugForm.setValue(VALID_REQUEST);
    fixture.componentInstance.onSubmitRequest();
    httpMock.expectOne('/api/teen-bases/requests').flush({ id: 'hr-7', status: 'pending' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const success = document.body.querySelector<HTMLElement>('[data-testid="hug-request-success"]');
    expect(success?.textContent).toContain('hr-7');
    expect(document.activeElement).toBe(success);
    expect(toast.toasts().some((t) => t.message.includes('hr-7'))).toBe(true);

    document.body
      .querySelector<HTMLButtonElement>('[data-testid="hug-new-request"] button')!
      .click();
    fixture.detectChanges();
    expect(document.body.querySelector('form[data-testid="hug-request-form"]')).not.toBeNull();
    expect(document.body.querySelector('[data-testid="hug-request-success"]')).toBeNull();
    httpMock.verify();
  });

  it('erro 5xx: mantém os dados digitados e mostra mensagem inline', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();
    openDrawer(fixture);

    fixture.componentInstance.hugForm.setValue(VALID_REQUEST);
    fixture.componentInstance.onSubmitRequest();
    httpMock
      .expectOne('/api/teen-bases/requests')
      .flush('boom', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(document.body.querySelector('[data-testid="hug-request-error"]')).not.toBeNull();
    expect(fixture.componentInstance.hugForm.getRawValue().base_name).toBe('Base Lamed');
    httpMock.verify();
  });

  it('chips de países: aria-pressed alterna, filtram o ranking e o chip ativo limpa o filtro', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const chip = el.querySelector<HTMLButtonElement>('[data-testid="intl-country-PT"]')!;
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(chip.textContent).toContain('Portugal');

    chip.click();
    httpMock
      .expectOne(
        (r) => r.url === '/api/teen-bases/ranking' && r.params.get('country_code') === 'PT',
      )
      .flush(MOCK_BASES.filter((b) => b.country_code === 'PT'));
    fixture.detectChanges();
    expect(chip.getAttribute('aria-pressed')).toBe('true');

    chip.click();
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && !r.params.has('country_code'))
      .flush(MOCK_BASES);
    fixture.detectChanges();
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    httpMock.verify();
  });

  it('sem países internacionais: o card "Abraços pelo Mundo" não aparece', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock, MOCK_BASES, { ...MOCK_KPIS, international_counts: {} });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#abracos-world-heading')).toBeNull();
    expect(el.textContent).not.toContain('Abraços pelo Mundo');
    httpMock.verify();
  });

  it('layout: mapa e ranking no mesmo grid, na ordem mapa -> chips -> pódio -> lista', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const grid = el.querySelector('[data-testid="abracos-explorer"]')!;
    const map = grid.querySelector('lmd-brazil-map')!;
    const chips = grid.querySelector('#abracos-world-heading')!;
    const podium = grid.querySelector('[data-testid="abracos-podium"]')!;
    const list = grid.querySelector('[data-testid="abracos-ranking-table"]')!;

    const before = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(map, chips)).toBe(true);
    expect(before(chips, podium)).toBe(true);
    expect(before(podium, list)).toBe(true);
    expect(grid.querySelector('[data-testid="abracos-map-col"] lmd-brazil-map')).not.toBeNull();
    expect(
      grid.querySelector('[data-testid="abracos-ranking-col"] [data-testid="abracos-podium"]'),
    ).not.toBeNull();
    httpMock.verify();
  });

  it('ranking: contagem aria-live usa items.length e acompanha filtros', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const count = el.querySelector<HTMLElement>('[data-testid="abracos-ranking-count"]')!;
    expect(count.getAttribute('aria-live')).toBe('polite');
    expect(count.textContent?.trim()).toBe('4 bases encontradas');

    fixture.componentInstance.onSearchChange('Campinas');
    fixture.detectChanges();
    expect(count.textContent?.trim()).toBe('Carregando bases…');
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && r.params.get('q') === 'Campinas')
      .flush([MOCK_BASES[0]]);
    fixture.detectChanges();
    expect(count.textContent?.trim()).toBe('1 base encontrada');
    httpMock.verify();
  });

  it('ranking: pagina 20 por página, envia offset ao avançar e reinicia página ao buscar', async () => {
    const { fixture, httpMock } = await setup();
    const page1 = Array.from({ length: 20 }, (_, i) => ({
      ...MOCK_BASES[0]!,
      id: `tb-${i + 1}`,
      name: `Base ${i + 1}`,
    }));
    const page2 = Array.from({ length: 20 }, (_, i) => ({
      ...MOCK_BASES[0]!,
      id: `tb-${i + 21}`,
      name: `Base ${i + 21}`,
    }));

    httpMock.expectOne('/api/teen-bases/kpis').flush(MOCK_KPIS);
    const req1 = httpMock.expectOne(
      (r) => r.url === '/api/teen-bases/ranking' && r.params.get('limit') === '20',
    );
    req1.flush({ items: page1, total: 45 });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="abracos-ranking-count"]')?.textContent).toContain(
      'Mostrando 1–20 de 45 bases',
    );
    expect(el.querySelector('[data-testid="abracos-pagination"]')?.textContent).toContain(
      'Página 1 de 3',
    );

    const nextBtn = el.querySelector<HTMLButtonElement>('[data-testid="ranking-next-page"]')!;
    nextBtn.click();
    fixture.detectChanges();

    const req2 = httpMock.expectOne(
      (r) =>
        r.url === '/api/teen-bases/ranking' &&
        r.params.get('limit') === '20' &&
        r.params.get('offset') === '20',
    );
    req2.flush({ items: page2, total: 45 });
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="abracos-ranking-count"]')?.textContent).toContain(
      'Mostrando 21–40 de 45 bases',
    );
    expect(el.querySelector('[data-testid="abracos-ranking-table"]')?.textContent).toContain('21º');

    // Buscar reseta para página 1 (sem offset)
    fixture.componentInstance.onSearchChange('Base 42');
    fixture.detectChanges();
    const reqSearch = httpMock.expectOne(
      (r) =>
        r.url === '/api/teen-bases/ranking' &&
        r.params.get('q') === 'Base 42' &&
        !r.params.has('offset'),
    );
    reqSearch.flush({ items: [{ ...MOCK_BASES[0]!, id: 'tb-42', name: 'Base 42' }], total: 1 });
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="abracos-ranking-count"]')?.textContent).toContain(
      '1 base encontrada',
    );
    expect(el.querySelector('[data-testid="abracos-pagination"]')).toBeNull();
    httpMock.verify();
  });

  it('ranking: filtros não fixos (não colidem com o cabeçalho) e CTA do ranking abre o drawer', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const filters = el.querySelector<HTMLElement>('[data-testid="abracos-filters"]')!;
    expect(filters.className).not.toContain('sticky');
    expect(filters.querySelector('lmd-search-bar')).not.toBeNull();
    expect(filters.querySelectorAll('lmd-select')).toHaveLength(2);

    el.querySelector<HTMLButtonElement>('[data-testid="ranking-request-cta"] button')!.click();
    fixture.detectChanges();
    expect(drawerPanel()).not.toBeNull();
    httpMock.verify();
  });

  const podiumCards = async (count: number): Promise<number | null> => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock, MOCK_BASES.slice(0, count));
    fixture.detectChanges();
    const podium = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="abracos-podium"]',
    );
    httpMock.verify();
    return podium ? podium.querySelectorAll('lmd-notched-card').length : null;
  };

  it('pódio: 0 bases não renderiza o pódio', async () => {
    expect(await podiumCards(0)).toBeNull();
  });

  it('pódio: 1 base renderiza só 1 card', async () => {
    expect(await podiumCards(1)).toBe(1);
  });

  it('pódio: 2 bases renderizam só 2 cards', async () => {
    expect(await podiumCards(2)).toBe(2);
  });

  it('localização: país não-BR sem state_code não imprime vírgula solta', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const table = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="abracos-ranking-table"]',
    );
    expect(table?.textContent).toContain('Lisboa · Portugal');
    expect(table?.textContent).not.toContain(', Portugal');
    httpMock.verify();
  });

  it('pódio e lista usam data-sticky-offset (foco não fica atrás da faixa sticky, WCAG 2.4.11)', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="abracos-podium"]')?.hasAttribute('data-sticky-offset')).toBe(
      true,
    );
    expect(el.querySelector('.abracos-ranking-list')?.hasAttribute('data-sticky-offset')).toBe(true);
    httpMock.verify();
  });

  const buttonByText = (root: ParentNode, text: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    );

  it('vazio com filtros: oferece "Limpar filtros"; vazio sem filtros: convida a pedir um abraço', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock, []);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Nenhuma base encontrada');
    const invite = buttonByText(el.querySelector('.abracos-ranking-list')!, 'Pedir um abraço');
    expect(invite).toBeDefined();
    invite!.click();
    fixture.detectChanges();
    expect(drawerPanel()).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    fixture.componentInstance.onSearchChange('xyz');
    fixture.detectChanges();
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && r.params.get('q') === 'xyz')
      .flush([]);
    fixture.detectChanges();
    expect(
      buttonByText(el.querySelector('.abracos-ranking-list')!, 'Limpar filtros'),
    ).toBeDefined();
    expect(el.textContent).toContain('Nenhuma base encontrada para os filtros selecionados');
    httpMock.verify();
  });

  it('erro: mostra "Tentar de novo" e refaz a requisição', async () => {
    const { fixture, httpMock } = await setup();
    httpMock.expectOne('/api/teen-bases/kpis').flush(MOCK_KPIS);
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking')
      .flush('x', { status: 503, statusText: 'Service Unavailable' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const retry = buttonByText(el, 'Tentar de novo');
    expect(retry).toBeDefined();
    retry!.click();
    fixture.detectChanges();
    httpMock.expectOne((r) => r.url === '/api/teen-bases/ranking').flush(MOCK_BASES);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="abracos-ranking-table"]')).not.toBeNull();
    httpMock.verify();
  });

  it('loading: aria-busy na lista ao refiltrar e KPI zero mostra frase de incentivo', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock, MOCK_BASES, { ...MOCK_KPIS, total_hugs: 0 });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="kpi-zero-hint"]')?.textContent).toContain('Seja');
    const list = el.querySelector('.abracos-ranking-list')!;
    expect(list.getAttribute('aria-busy')).toBe('false');

    fixture.componentInstance.onSearchChange('Campinas');
    fixture.detectChanges();
    expect(list.getAttribute('aria-busy')).toBe('true');
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && r.params.get('q') === 'Campinas')
      .flush([MOCK_BASES[0]]);
    fixture.detectChanges();
    expect(list.getAttribute('aria-busy')).toBe('false');
    httpMock.verify();
  });

  it('setas de países no mapa e nos filtros alternam mapas, chips e ranking em sincronia', async () => {
    const { fixture, httpMock } = await setup();
    flushInitial(httpMock);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="map-country-title"]')?.textContent).toContain(
      'Mapa dos Abraços — Brasil',
    );
    expect(el.querySelectorAll('lmd-brazil-map [data-uf]')).toHaveLength(27);

    // Avança pelo botão de seta junto aos filtros -> Portugal (PT)
    el.querySelector<HTMLButtonElement>('[data-testid="filter-next-country"]')!.click();
    fixture.detectChanges();

    const ptBases: TeenBaseItem[] = [
      MOCK_BASES[2]!,
      {
        id: 'tb-pt-2',
        name: 'Base Tomar',
        church_or_district: 'IASD Tomar',
        city: 'Tomar',
        state_code: null,
        country_code: 'PT',
        hugs_count: 4,
      },
    ];
    httpMock
      .expectOne(
        (r) => r.url === '/api/teen-bases/ranking' && r.params.get('country_code') === 'PT',
      )
      .flush(ptBases);
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="map-country-title"]')?.textContent).toContain(
      'Mapa dos Abraços — Portugal',
    );
    expect(el.querySelectorAll('lmd-brazil-map [data-region]')).toHaveLength(18);
    expect(
      el.querySelector('[data-testid="intl-country-PT"]')?.getAttribute('aria-pressed'),
    ).toBe('true');

    // Clica no distrito de Lisboa (LX) no mapa de Portugal -> filtra client-side sem nova requisição
    el.querySelector<SVGElement>('lmd-brazil-map [data-region="LX"]')!.dispatchEvent(
      new MouseEvent('click', { bubbles: true }),
    );
    fixture.detectChanges();
    const table = el.querySelector('[data-testid="abracos-ranking-table"]');
    expect(table?.textContent).toContain('Base Tejo');
    expect(table?.textContent).not.toContain('Base Tomar');

    // Volta para o Brasil usando a seta esquerda dos filtros
    el.querySelector<HTMLButtonElement>('[data-testid="filter-prev-country"]')!.click();
    fixture.detectChanges();
    httpMock
      .expectOne((r) => r.url === '/api/teen-bases/ranking' && !r.params.has('country_code'))
      .flush(MOCK_BASES);
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="map-country-title"]')?.textContent).toContain(
      'Mapa dos Abraços — Brasil',
    );
    expect(el.querySelectorAll('lmd-brazil-map [data-uf]')).toHaveLength(27);
    httpMock.verify();
  });
});
