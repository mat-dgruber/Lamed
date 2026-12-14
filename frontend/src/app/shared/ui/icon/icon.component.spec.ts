import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LmdIconComponent, LMD_ICON_NAMES } from './icon.component';

describe('LmdIconComponent', () => {
  const setup = (name: string, label: string | null = null, size = 18) => {
    const fixture = TestBed.createComponent(LmdIconComponent);
    fixture.componentRef.setInput('name', name);
    fixture.componentRef.setInput('label', label);
    fixture.componentRef.setInput('size', size);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('renders a drawable svg for every name in the union', async () => {
    await TestBed.configureTestingModule({ imports: [LmdIconComponent] }).compileComponents();

    for (const name of LMD_ICON_NAMES) {
      const host = setup(name);
      const svg = host.querySelector('svg');
      expect(svg, `ícone ${name} sem svg`).not.toBeNull();
      expect(svg!.querySelector('path, rect, circle, ellipse, polyline'), `ícone ${name} vazio`).not.toBeNull();
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({ imports: [LmdIconComponent] }).compileComponents();
    }
  });

  it('is hidden from assistive tech when no label is given', async () => {
    await TestBed.configureTestingModule({ imports: [LmdIconComponent] }).compileComponents();

    const svg = setup('search').querySelector('svg');

    expect(svg!.getAttribute('aria-hidden')).toBe('true');
    expect(svg!.getAttribute('role')).toBeNull();
  });

  it('exposes role img and the label when a label is given', async () => {
    await TestBed.configureTestingModule({ imports: [LmdIconComponent] }).compileComponents();

    const svg = setup('trash', 'Excluir').querySelector('svg');

    expect(svg!.getAttribute('role')).toBe('img');
    expect(svg!.getAttribute('aria-label')).toBe('Excluir');
    expect(svg!.getAttribute('aria-hidden')).toBeNull();
  });

  it('applies the size to width and height', async () => {
    await TestBed.configureTestingModule({ imports: [LmdIconComponent] }).compileComponents();

    const svg = setup('plus', null, 24).querySelector('svg');

    expect(svg!.getAttribute('width')).toBe('24');
    expect(svg!.getAttribute('height')).toBe('24');
  });

  it('renders an empty svg for an unknown name and never injects the name as markup', async () => {
    await TestBed.configureTestingModule({ imports: [LmdIconComponent] }).compileComponents();

    const host = setup('<img src=x onerror=alert(1)>' as never);

    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('svg')!.children.length).toBe(0);
  });
});
