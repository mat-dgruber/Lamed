import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { ModalComponent } from './modal.component';

@Component({
  standalone: true,
  imports: [ModalComponent],
  template: `
    <button type="button" id="trigger-btn" (click)="isOpen.set(true)">Abrir Modal</button>
    <lmd-modal [(open)]="isOpen" title="Confirmar Exclusão" description="Ação irreversível">
      <button type="button" id="inside-first">Primeiro</button>
      <button type="button" id="inside-last">Último</button>
    </lmd-modal>
  `,
})
class HostComponent {
  readonly isOpen = signal(false);
}

describe('ModalComponent', () => {
  afterEach(() => {
    document.body.style.overflow = '';
  });

  it('portals dialog to body, locks scroll, traps Tab/Shift+Tab focus, closes on backdrop/Escape and restores focus', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector('#trigger-btn') as HTMLButtonElement;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();

    const dialog = document.body.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(dialog.textContent).toContain('Confirmar Exclusão');

    // Test Tab trap wrapping from last element to first (close button)
    const lastBtn = dialog.querySelector('#inside-last') as HTMLButtonElement;
    const closeBtn = dialog.querySelector('button[aria-label="Fechar janela"]') as HTMLButtonElement;
    lastBtn.focus();
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from first wraps back to last
    closeBtn.focus();
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
    expect(document.activeElement).toBe(lastBtn);

    // Backdrop click closes
    const backdrop = document.body.querySelector('.lmd-modal-backdrop') as HTMLElement;
    backdrop.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.isOpen()).toBe(false);

    // Reopen and close via Escape
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(fixture.componentInstance.isOpen()).toBe(false);
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });
});
