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
});
