import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackToTopComponent } from './back-to-top.component';

describe('BackToTopComponent', () => {
  const originalScrollTo = window.scrollTo;
  const originalMatchMedia = window.matchMedia;
  const originalIntersectionObserver = globalThis.IntersectionObserver;

  beforeEach(() => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  afterEach(() => {
    window.scrollTo = originalScrollTo;
    window.matchMedia = originalMatchMedia;
    globalThis.IntersectionObserver = originalIntersectionObserver;
    document.body.innerHTML = '';
  });

  it('stays hidden initially and becomes visible when sentinel leaves viewport via IntersectionObserver', async () => {
    let observerCallback: ((entries: IntersectionObserverEntry[]) => void) | null = null;
    const disconnect = vi.fn();

    globalThis.IntersectionObserver = vi.fn().mockImplementation((cb) => {
      observerCallback = cb;
      return {
        observe: vi.fn(),
        unobserve: vi.fn(),
        disconnect,
      };
    }) as unknown as typeof IntersectionObserver;

    await TestBed.configureTestingModule({
      imports: [BackToTopComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(BackToTopComponent);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Voltar ao topo');
    expect(fixture.componentInstance.visible()).toBe(false);

    observerCallback?.([{ isIntersecting: false } as IntersectionObserverEntry]);
    fixture.detectChanges();
    expect(fixture.componentInstance.visible()).toBe(true);

    observerCallback?.([{ isIntersecting: true } as IntersectionObserverEntry]);
    fixture.detectChanges();
    expect(fixture.componentInstance.visible()).toBe(false);

    fixture.destroy();
    expect(disconnect).toHaveBeenCalled();
  });

  it('scrolls smoothly by default and instantaneously when prefers-reduced-motion is reduce', async () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    document.body.appendChild(main);

    await TestBed.configureTestingModule({
      imports: [BackToTopComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(BackToTopComponent);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(document.activeElement).toBe(main);

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    button.click();
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
  });

  it('falls back to scroll listener when IntersectionObserver is unavailable', async () => {
    // @ts-expect-error simulating missing IntersectionObserver
    globalThis.IntersectionObserver = undefined;

    await TestBed.configureTestingModule({
      imports: [BackToTopComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(BackToTopComponent);
    fixture.detectChanges();

    Object.defineProperty(window, 'scrollY', { value: 500, configurable: true });
    window.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(fixture.componentInstance.visible()).toBe(true);

    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    window.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(fixture.componentInstance.visible()).toBe(false);
  });
});
