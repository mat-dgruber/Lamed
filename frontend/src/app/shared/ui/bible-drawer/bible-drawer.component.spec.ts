import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BibleDrawerComponent, BiblePassageData } from './bible-drawer.component';

@Component({
  standalone: true,
  imports: [BibleDrawerComponent],
  template: `
    <lmd-bible-drawer
      [(open)]="open"
      reference="Marcos 5:19"
      [passage]="passage()"
      [loading]="loading()"
      [error]="error()"
      (retry)="onRetry()"
    />
  `,
})
class HostComponent {
  readonly open = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly passage = signal<BiblePassageData | null>({
    reference: 'Marcos 5:19',
    version: 'BLIVRE',
    verses: [
      {
        number: 19,
        text: 'Jesus, porém, não lho permitiu, mas disse-lhe: Vai para tua casa, para os teus...',
      },
    ],
  });
  onRetry = vi.fn();
}

describe('BibleDrawerComponent', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    vi.restoreAllMocks();
  });

  it('opens inside lmd-drawer, displays verses with tabular-nums and copies passage', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();

    const drawer = document.body.querySelector('[data-lmd-drawer-panel]') as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain('Marcos 5:19');
    expect(drawer.textContent).toContain('BLIVRE');
    expect(drawer.textContent).toContain('Vai para tua casa');

    const copyBtn = drawer.querySelector('button[data-bible-copy]') as HTMLButtonElement;
    copyBtn.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalled();

    // Error state triggers retry
    fixture.componentInstance.passage.set(null);
    fixture.componentInstance.error.set('Referência não encontrada');
    fixture.detectChanges();

    const retryBtn = drawer.querySelector('[role="alert"] button') as HTMLButtonElement;
    retryBtn.click();
    expect(fixture.componentInstance.onRetry).toHaveBeenCalledTimes(1);

    // Loading state & close button emit closed
    fixture.componentInstance.error.set(null);
    fixture.componentInstance.loading.set(true);
    fixture.detectChanges();
    expect(drawer.querySelector('lmd-skeleton')).not.toBeNull();

    const closeBtn = drawer.querySelector('button[aria-label="Fechar painel"]') as HTMLButtonElement;
    closeBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('shows a check icon for 2s after copying', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();

    const button = document.body.querySelector('[data-copy-reference]') as HTMLButtonElement;
    expect(button).not.toBeNull();

    button.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(button.getAttribute('data-copied')).toBe('true');
    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(button.getAttribute('data-copied')).toBeNull();
    vi.useRealTimers();
  });
});
