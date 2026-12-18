import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BrazilMapComponent } from './brazil-map.component';

const ALL_27_UFS = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
];

describe('BrazilMapComponent', () => {
  const setup = async (inputs?: {
    ufCounts?: Record<string, number>;
    ufBaseCounts?: Record<string, number>;
    selectedUf?: string | null;
  }) => {
    await TestBed.configureTestingModule({
      imports: [BrazilMapComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(BrazilMapComponent);
    if (inputs?.ufCounts) {
      fixture.componentRef.setInput('ufCounts', inputs.ufCounts);
    }
    if (inputs?.ufBaseCounts) {
      fixture.componentRef.setInput('ufBaseCounts', inputs.ufBaseCounts);
    }
    if (inputs?.selectedUf !== undefined) {
      fixture.componentRef.setInput('selectedUf', inputs.selectedUf);
    }
    fixture.detectChanges();
    return fixture;
  };

  it('renders all 27 Brazilian UFs with tabindex="0" and accessible aria-labels', async () => {
    const fixture = await setup({
      ufCounts: { SP: 24, RJ: 12, BA: 4 },
      ufBaseCounts: { SP: 5, RJ: 2, BA: 1 },
    });

    const el = fixture.nativeElement as HTMLElement;
    const stateNodes = Array.from(el.querySelectorAll<SVGElement>('[data-uf]'));
    expect(stateNodes).toHaveLength(27);

    const renderedUfs = stateNodes.map((node) => node.getAttribute('data-uf')).sort();
    expect(renderedUfs).toEqual([...ALL_27_UFS].sort());

    for (const node of stateNodes) {
      expect(node.getAttribute('tabindex')).toBe('0');
      expect(node.getAttribute('role')).toBe('button');
      const label = node.getAttribute('aria-label') ?? '';
      expect(label).toContain('base');
      expect(label).toContain('abraço');
    }

    const spNode = el.querySelector<SVGElement>('[data-uf="SP"]');
    expect(spNode?.getAttribute('aria-label')).toContain('São Paulo (SP)');
    expect(spNode?.getAttribute('aria-label')).toContain('5');
    expect(spNode?.getAttribute('aria-label')).toContain('24');
    expect(spNode?.getAttribute('data-tier')).toBe('4');

    const acNode = el.querySelector<SVGElement>('[data-uf="AC"]');
    expect(acNode?.getAttribute('data-tier')).toBe('0');
  });

  it('distribui tiers de forma gradual (logarítmica) quando líderes têm centenas de abraços', async () => {
    const fixture = await setup({
      ufCounts: { BA: 400, MG: 60, GO: 18, RR: 2, AC: 0 },
    });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-uf="BA"]')?.getAttribute('data-tier')).toBe('4');
    expect(el.querySelector('[data-uf="MG"]')?.getAttribute('data-tier')).toBe('3');
    expect(el.querySelector('[data-uf="GO"]')?.getAttribute('data-tier')).toBe('2');
    expect(el.querySelector('[data-uf="RR"]')?.getAttribute('data-tier')).toBe('1');
    expect(el.querySelector('[data-uf="AC"]')?.getAttribute('data-tier')).toBe('0');
  });

  it('emits ufSelect on click and Enter key and toggles off when already selected', async () => {
    const fixture = await setup({
      ufCounts: { SP: 10, MG: 5 },
      selectedUf: null,
    });

    const emitted: Array<string | null> = [];
    fixture.componentInstance.ufSelect.subscribe((val) => emitted.push(val));

    const el = fixture.nativeElement as HTMLElement;
    const spNode = el.querySelector<SVGElement>('[data-uf="SP"]');
    expect(spNode).not.toBeNull();

    spNode!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(emitted).toEqual(['SP']);

    fixture.componentRef.setInput('selectedUf', 'SP');
    fixture.detectChanges();
    expect(spNode?.getAttribute('aria-pressed')).toBe('true');

    spNode!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(emitted).toEqual(['SP', null]);
  });

  it('inclui a intensidade no aria-label só quando há abraços e marca a legenda sem depender de cor', async () => {
    const fixture = await setup({ ufCounts: { SP: 24, RJ: 12 }, ufBaseCounts: { SP: 5, RJ: 2 } });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-uf="SP"]')?.getAttribute('aria-label')).toContain(
      'intensidade destaque',
    );
    expect(el.querySelector('[data-uf="AC"]')?.getAttribute('aria-label')).not.toContain(
      'intensidade',
    );

    const swatches = el.querySelectorAll('[data-testid="map-legend-swatch"]');
    expect(swatches).toHaveLength(5);
    expect(swatches[0]?.classList.contains('border-dashed')).toBe(true);
    expect(swatches[4]?.classList.contains('border-4')).toBe(true);
  });

  it('seleciona a UF com a tecla Espaço e mostra o inspetor ao focar', async () => {
    const fixture = await setup({ ufCounts: { SP: 10 }, ufBaseCounts: { SP: 2 } });
    const emitted: Array<string | null> = [];
    fixture.componentInstance.ufSelect.subscribe((v) => emitted.push(v));

    const sp = (fixture.nativeElement as HTMLElement).querySelector<SVGElement>('[data-uf="SP"]')!;
    sp.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="brazil-map-status"]')
        ?.textContent,
    ).toContain('São Paulo (SP)');

    sp.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(emitted).toEqual(['SP']);
  });

  describe('anel de seleção (segue o contorno e fica por cima dos vizinhos)', () => {
    const ring = (el: HTMLElement, kind: string) =>
      el.querySelector<SVGGElement>(`[data-testid="map-ring-${kind}"]`);

    it('desenha o anel da UF selecionada com o mesmo path, sem interceptar o mouse', async () => {
      const fixture = await setup({ selectedUf: 'PA' });
      const el = fixture.nativeElement as HTMLElement;

      const selected = ring(el, 'selected');
      expect(selected).not.toBeNull();
      expect(selected!.getAttribute('aria-hidden')).toBe('true');
      expect(selected!.querySelector('path')?.getAttribute('d')).toBe(
        el.querySelector('[data-uf="PA"]')?.getAttribute('d'),
      );
      expect(el.querySelectorAll('[data-uf]')).toHaveLength(27);

      fixture.componentRef.setInput('selectedUf', null);
      fixture.detectChanges();
      expect(ring(el, 'selected')).toBeNull();
    });

    it('mostra um anel de hover só em outra UF que não a selecionada', async () => {
      const fixture = await setup({ selectedUf: 'PA' });
      const el = fixture.nativeElement as HTMLElement;

      el.querySelector('[data-uf="SP"]')!.dispatchEvent(new MouseEvent('mouseenter'));
      fixture.detectChanges();
      expect(ring(el, 'hover')).not.toBeNull();

      el.querySelector('[data-uf="PA"]')!.dispatchEvent(new MouseEvent('mouseenter'));
      fixture.detectChanges();
      expect(ring(el, 'hover')).toBeNull();
      expect(ring(el, 'selected')).not.toBeNull();
    });

    it('desenha o anel de foco ao focar por teclado e o remove ao sair', async () => {
      const fixture = await setup();
      const el = fixture.nativeElement as HTMLElement;
      const sp = el.querySelector<SVGElement>('[data-uf="SP"]')!;

      sp.dispatchEvent(new FocusEvent('focus'));
      fixture.detectChanges();
      expect(ring(el, 'focus')).not.toBeNull();

      sp.dispatchEvent(new FocusEvent('blur'));
      fixture.detectChanges();
      expect(ring(el, 'focus')).toBeNull();
    });
  });

  describe('mapas internacionais e navegação entre países', () => {
    const setupIntl = async (inputs: {
      activeCountry: string;
      availableCountries?: readonly string[];
      regionCounts?: Record<string, number>;
      regionBaseCounts?: Record<string, number>;
      selectedRegion?: string | null;
    }) => {
      await TestBed.configureTestingModule({
        imports: [BrazilMapComponent],
      }).compileComponents();

      const fixture = TestBed.createComponent(BrazilMapComponent);
      fixture.componentRef.setInput('activeCountry', inputs.activeCountry);
      if (inputs.availableCountries) {
        fixture.componentRef.setInput('availableCountries', inputs.availableCountries);
      }
      if (inputs.regionCounts) {
        fixture.componentRef.setInput('regionCounts', inputs.regionCounts);
      }
      if (inputs.regionBaseCounts) {
        fixture.componentRef.setInput('regionBaseCounts', inputs.regionBaseCounts);
      }
      if (inputs.selectedRegion !== undefined) {
        fixture.componentRef.setInput('selectedRegion', inputs.selectedRegion);
      }
      fixture.detectChanges();
      return fixture;
    };

    it('renderiza mapa de Portugal (18 distritos), título com nome do país e tiers de calor', async () => {
      const fixture = await setupIntl({
        activeCountry: 'PT',
        availableCountries: ['BR', 'PT', 'US'],
        regionCounts: { LX: 12, SA: 3 },
        regionBaseCounts: { LX: 4, SA: 1 },
      });

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="map-country-title"]')?.textContent).toContain(
        'Mapa dos Abraços — Portugal',
      );
      expect(el.querySelector('[data-testid="map-country-counter"]')?.textContent?.trim()).toBe(
        '2 / 3',
      );

      const regions = el.querySelectorAll('[data-region]');
      expect(regions).toHaveLength(18);
      expect(el.querySelector('[data-region="LX"]')?.getAttribute('data-tier')).toBe('4');
      expect(el.querySelector('[data-region="AV"]')?.getAttribute('data-tier')).toBe('0');

      const emitted: Array<string | null> = [];
      fixture.componentInstance.regionSelect.subscribe((v) => emitted.push(v));
      el.querySelector<SVGElement>('[data-region="LX"]')!.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
      expect(emitted).toEqual(['LX']);
    });

    it('renderiza mapa dos Estados Unidos (49 regiões) e navega com setas com wrap-around', async () => {
      const fixture = await setupIntl({
        activeCountry: 'US',
        availableCountries: ['BR', 'PT', 'US'],
        regionCounts: { FL: 8, MA: 2 },
        regionBaseCounts: { FL: 3, MA: 1 },
      });

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="map-country-title"]')?.textContent).toContain(
        'Mapa dos Abraços — Estados Unidos',
      );
      expect(el.querySelectorAll('[data-region]')).toHaveLength(49);

      const changes: string[] = [];
      fixture.componentInstance.countryChange.subscribe((c) => changes.push(c));

      el.querySelector<HTMLButtonElement>('[data-testid="map-next-country"]')!.click();
      el.querySelector<HTMLButtonElement>('[data-testid="map-prev-country"]')!.click();
      expect(changes).toEqual(['BR', 'PT']);
    });

    it('exibe fallback elegante quando o país não possui mapa SVG pré-gerado', async () => {
      const fixture = await setupIntl({
        activeCountry: 'JP',
        availableCountries: ['BR', 'JP'],
      });

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('[data-testid="map-fallback-card"]')).not.toBeNull();
      expect(el.querySelectorAll('[data-region]')).toHaveLength(0);
    });
  });
});
