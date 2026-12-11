import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CountUpComponent } from './count-up.component';

@Component({
  standalone: true,
  imports: [CountUpComponent],
  template: `<lmd-count-up [value]="value()" prefix="+" suffix=" abraços">—</lmd-count-up>`,
})
class HostComponent {
  readonly value = signal<number | null>(1400);
}

function stubReducedMotion(matches: boolean): void {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') && matches }));
}

describe('CountUpComponent', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renders the final pt-BR value for screen readers and visual text under reduced motion', async () => {
    // Arrange
    stubReducedMotion(true);
    const fixture = TestBed.createComponent(HostComponent);

    // Act
    fixture.detectChanges();
    await fixture.whenStable();

    // Assert
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.sr-only')?.textContent?.trim()).toBe('+1.400 abraços');
    expect(el.querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe('+1.400 abraços');
  });

  it('keeps projected fallback when value is null', async () => {
    // Arrange
    stubReducedMotion(true);
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.value.set(null);

    // Act
    fixture.detectChanges();
    await fixture.whenStable();

    // Assert
    expect(fixture.nativeElement.textContent.trim()).toBe('—');
  });

  it('reaches the target based on elapsed time, not frame count', async () => {
    // Arrange
    stubReducedMotion(false);
    let now = 0;
    const rafQueue: FrameRequestCallback[] = [];
    vi.stubGlobal('performance', { now: () => now });
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => rafQueue.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.value.set(null);
    fixture.detectChanges();
    await fixture.whenStable();

    // Act: valor tardio, um único frame 900ms depois
    fixture.componentInstance.value.set(500);
    fixture.detectChanges();
    now = 900;
    rafQueue.shift()?.(now);
    fixture.detectChanges();

    // Assert
    expect(fixture.nativeElement.querySelector('[aria-hidden="true"]').textContent.trim()).toBe(
      '+500 abraços',
    );
  });
});
