import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { DrawerComponent } from './drawer.component';

@Component({
  standalone: true,
  imports: [DrawerComponent],
  template: `
    <button type="button" id="open-drawer" (click)="open.set(true)">Abrir Gaveta</button>
    <lmd-drawer [(open)]="open" [mode]="mode()" title="Gaveta Bíblica">
      <p>Conteúdo da gaveta</p>
      <button type="button" id="drawer-action">Ação</button>
    </lmd-drawer>
  `,
})
class HostComponent {
  readonly open = signal(false);
  readonly mode = signal<'auto' | 'side' | 'bottom-sheet'>('side');
}

describe('DrawerComponent', () => {
  afterEach(() => {
    document.body.style.overflow = '';
  });

  it('renders side and bottom-sheet modes, closes on Escape and restores focus', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector('#open-drawer') as HTMLButtonElement;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();

    let panel = document.body.querySelector('[data-lmd-drawer-panel]') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.getAttribute('data-mode')).toBe('side');
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(panel.getAttribute('aria-modal')).toBe('true');

    fixture.componentInstance.mode.set('bottom-sheet');
    fixture.detectChanges();
    panel = document.body.querySelector('[data-lmd-drawer-panel]') as HTMLElement;
    expect(panel.getAttribute('data-mode')).toBe('bottom-sheet');

    // Tab trap inside drawer
    const actionBtn = panel.querySelector('#drawer-action') as HTMLButtonElement;
    actionBtn.focus();
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));

    // Backdrop click closes
    const backdrop = document.body.querySelector('.lmd-drawer-backdrop') as HTMLElement;
    backdrop.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);

    // Reopen and close via Escape
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
});
