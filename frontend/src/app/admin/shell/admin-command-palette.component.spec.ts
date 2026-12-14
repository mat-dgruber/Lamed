import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminCommandPaletteComponent, PaletteItem } from './admin-command-palette.component';

const ITEMS: readonly PaletteItem[] = [
  { label: 'Visão Geral', path: '/admin' },
  { label: 'Bundles', path: '/admin/bundles' },
  { label: 'Artigos', path: '/admin/articles' },
  { label: 'Novo artigo', path: '/admin/articles?action=new' },
];

@Component({
  standalone: true,
  imports: [AdminCommandPaletteComponent],
  template: `<lmd-admin-command-palette [items]="items" />
    <input id="outside" type="text" />`,
})
class HostComponent {
  readonly items = ITEMS;
}

const setup = async () => {
  await TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: [provideRouter([])],
  }).compileComponents();
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  const palette = fixture.debugElement.children[0].componentInstance as AdminCommandPaletteComponent;
  return { fixture, el: fixture.nativeElement as HTMLElement, palette };
};

const pressKey = (target: EventTarget, init: KeyboardEventInit) => {
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
};

describe('AdminCommandPaletteComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens with Ctrl+K and closes with Escape', async () => {
    const { fixture, el, palette } = await setup();

    expect(palette.open()).toBe(false);
    pressKey(document, { key: 'k', ctrlKey: true });
    fixture.detectChanges();
    expect(palette.open()).toBe(true);
    expect(el.querySelector('[role="dialog"]')).not.toBeNull();

    pressKey(document, { key: 'Escape' });
    fixture.detectChanges();
    expect(palette.open()).toBe(false);
  });

  it('opens with Cmd+K on macOS', async () => {
    const { palette } = await setup();

    pressKey(document, { key: 'k', metaKey: true });

    expect(palette.open()).toBe(true);
  });

  it('does not open when focus is inside an input', async () => {
    const { palette, el } = await setup();
    const outside = el.querySelector<HTMLInputElement>('#outside')!;

    pressKey(outside, { key: 'k', ctrlKey: true });

    expect(palette.open()).toBe(false);
  });

  it('filters items by typed text and navigates to the first match on Enter', async () => {
    const { fixture, el, palette } = await setup();
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    palette.openPalette();
    fixture.detectChanges();

    const input = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    input.value = 'artigo';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const options = el.querySelectorAll('[role="option"]');
    expect(options.length).toBe(2);

    pressKey(input, { key: 'Enter' });

    expect(navSpy).toHaveBeenCalledWith('/admin/articles');
    expect(palette.open()).toBe(false);
  });

  it('returns focus to the trigger element on close', async () => {
    const { fixture, palette } = await setup();
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    palette.openPalette();
    fixture.detectChanges();
    palette.close();
    fixture.detectChanges();

    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
