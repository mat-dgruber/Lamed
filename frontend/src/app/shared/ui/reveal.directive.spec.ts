import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RevealDirective } from './reveal.directive';

@Component({
  standalone: true,
  imports: [RevealDirective],
  template: `<section lmdReveal [lmdRevealIndex]="2">x</section>`,
})
class HostComponent {}

describe('RevealDirective', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps content visible when IntersectionObserver is unavailable', async () => {
    // Arrange
    vi.stubGlobal('IntersectionObserver', undefined);
    const fixture = TestBed.createComponent(HostComponent);

    // Act
    fixture.detectChanges();
    await fixture.whenStable();

    // Assert
    const el: HTMLElement = fixture.nativeElement.querySelector('section');
    expect(el.classList.contains('lmd-reveal')).toBe(false);
  });

  it('hides then reveals once the element intersects', async () => {
    // Arrange
    let callback!: IntersectionObserverCallback;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: IntersectionObserverCallback) {
          callback = cb;
        }
        observe = vi.fn();
        disconnect = disconnect;
      },
    );
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 5000,
      bottom: 5100,
    } as DOMRect);
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement.querySelector('section');

    // Act
    callback([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);

    // Assert
    expect(el.classList.contains('lmd-reveal')).toBe(true);
    expect(el.classList.contains('is-in')).toBe(true);
    expect(el.style.getPropertyValue('--reveal-i')).toBe('2');
    expect(disconnect).toHaveBeenCalled();
  });
});
