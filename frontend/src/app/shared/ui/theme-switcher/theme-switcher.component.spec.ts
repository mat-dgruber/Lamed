import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeSwitcherComponent } from './theme-switcher.component';

describe('ThemeSwitcherComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('switches between light, dark and high-contrast themes and persists to localStorage', async () => {
    await TestBed.configureTestingModule({
      imports: [ThemeSwitcherComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(ThemeSwitcherComponent);
    fixture.detectChanges();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button[role="radio"]'),
    ) as HTMLButtonElement[];
    expect(buttons.length).toBe(3);

    buttons[1].click(); // dark
    fixture.detectChanges();
    expect(fixture.componentInstance.theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('lamed-theme')).toBe('dark');
    expect(buttons[1].getAttribute('aria-checked')).toBe('true');

    buttons[2].click(); // high-contrast
    fixture.detectChanges();
    expect(fixture.componentInstance.theme()).toBe('high-contrast');
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');
    expect(localStorage.getItem('lamed-theme')).toBe('high-contrast');
  });

  it('hydrates initial theme from localStorage or media queries when present', async () => {
    localStorage.setItem('lamed-theme', 'high-contrast');

    await TestBed.configureTestingModule({
      imports: [ThemeSwitcherComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(ThemeSwitcherComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.theme()).toBe('high-contrast');
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');

    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-color-scheme: dark'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    const darkFixture = TestBed.createComponent(ThemeSwitcherComponent);
    darkFixture.detectChanges();
    expect(darkFixture.componentInstance.theme()).toBe('dark');
  });
});

describe('ThemeSwitcherComponent view transition', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    delete document.documentElement.dataset['vt'];
    // @ts-expect-error cleanup of test stub
    delete document.startViewTransition;
  });

  function setup() {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const start = vi.fn((cb: () => void) => {
      cb();
      return { finished: Promise.resolve() };
    });
    Object.assign(document, { startViewTransition: start });
    const fixture = TestBed.createComponent(ThemeSwitcherComponent);
    fixture.detectChanges();
    return { component: fixture.componentInstance, start };
  }

  it('uses a view transition when switching to dark', () => {
    // Arrange
    const { component, start } = setup();

    // Act
    component.selectTheme('dark', { x: 10, y: 20 });

    // Assert
    expect(start).toHaveBeenCalledTimes(1);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('switches instantly to high-contrast', () => {
    // Arrange
    const { component, start } = setup();

    // Act
    component.selectTheme('high-contrast');

    // Assert
    expect(start).not.toHaveBeenCalled();
    expect(document.documentElement.getAttribute('data-theme')).toBe('high-contrast');
  });
});
