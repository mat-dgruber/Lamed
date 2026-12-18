import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, model, OnInit, PLATFORM_ID } from '@angular/core';

export type LamedTheme = 'light' | 'dark' | 'high-contrast';

interface ThemeOption {
  id: LamedTheme;
  label: string;
  shortLabel: string;
}

const THEME_STORAGE_KEY = 'lamed-theme';

const THEME_OPTIONS: readonly ThemeOption[] = [
  { id: 'light', label: 'Tema Claro', shortLabel: 'Claro' },
  { id: 'dark', label: 'Tema Escuro', shortLabel: 'Escuro' },
  { id: 'high-contrast', label: 'Alto Contraste', shortLabel: 'AAA' },
];

function isValidTheme(value: string | null): value is LamedTheme {
  return value === 'light' || value === 'dark' || value === 'high-contrast';
}

@Component({
  selector: 'lmd-theme-switcher',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (iconOnly()) {
      <button
        type="button"
        (click)="cycleTheme($event)"
        [attr.aria-label]="cycleAriaLabel()"
        [attr.title]="cycleAriaLabel()"
        class="inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-white/25 bg-white/10 text-[var(--lamed-parchment-50)] transition-colors hover:bg-white/20 active:opacity-85"
      >
        @switch (theme()) {
          @case ('light') {
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          }
          @case ('dark') {
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
            </svg>
          }
          @case ('high-contrast') {
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 3v18a9 9 0 0 0 0-18Z" fill="currentColor" />
            </svg>
          }
        }
      </button>
    } @else {
      <div
        role="radiogroup"
        aria-label="Selecionar tema visual"
        class="inline-flex h-[44px] items-center gap-0.5 rounded-full border border-[var(--border-control)] bg-[var(--bg-surface)] p-1"
      >
        @for (option of options; track option.id) {
          <button
            type="button"
            role="radio"
            [attr.aria-checked]="theme() === option.id"
            [attr.aria-label]="option.label"
            (click)="selectTheme(option.id, originFromEvent($event))"
            class="inline-flex h-9 items-center justify-center rounded-full px-3 text-xs font-extrabold leading-none whitespace-nowrap transition-colors"
            [class.bg-[var(--brand-action)]]="theme() === option.id"
            [class.text-[var(--text-on-action)]]="theme() === option.id"
            [class.shadow-xs]="theme() === option.id"
            [class.text-[var(--text-primary)]]="theme() !== option.id"
            [class.hover:bg-[var(--bg-surface-warm)]]="theme() !== option.id"
          >
            {{ compact() ? option.shortLabel : option.label }}
          </button>
        }
      </div>
    }
  `,
})
export class ThemeSwitcherComponent implements OnInit {
  readonly compact = input<boolean>(false);
  readonly iconOnly = input<boolean>(false);
  readonly theme = model<LamedTheme>('light');

  readonly options = THEME_OPTIONS;

  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  cycleAriaLabel(): string {
    const current = this.options.find((opt) => opt.id === this.theme());
    const idx = this.options.findIndex((opt) => opt.id === this.theme());
    const next = this.options[(idx + 1) % this.options.length];
    return `${current?.label ?? 'Tema Claro'} — alternar para ${next?.label ?? 'Tema Escuro'}`;
  }

  cycleTheme(event?: MouseEvent): void {
    const idx = this.options.findIndex((opt) => opt.id === this.theme());
    const next = this.options[(idx + 1) % this.options.length]?.id ?? 'light';
    this.selectTheme(next, this.originFromEvent(event));
  }

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const initial = this.readInitialTheme();
    this.theme.set(initial);
    this.applyTheme(initial, false);
  }

  selectTheme(next: LamedTheme, origin?: { x: number; y: number }): void {
    const previous = this.theme();
    this.theme.set(next);
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const doc = this.document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    const reduce = this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const instant =
      !doc.startViewTransition || reduce || next === 'high-contrast' || previous === 'high-contrast';
    if (instant) {
      this.applyTheme(next, true);
      return;
    }
    const root = this.document.documentElement;
    root.style.setProperty('--vt-x', `${origin?.x ?? innerWidth / 2}px`);
    root.style.setProperty('--vt-y', `${origin?.y ?? 0}px`);
    root.dataset['vt'] = 'theme';
    doc
      .startViewTransition(() => this.applyTheme(next, true))
      .finished.finally(() => delete root.dataset['vt']);
  }

  originFromEvent(event?: MouseEvent): { x: number; y: number } | undefined {
    if (!event) {
      return undefined;
    }
    if (event.clientX === 0 && event.clientY === 0 && event.currentTarget instanceof Element) {
      const rect = event.currentTarget.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    return { x: event.clientX, y: event.clientY };
  }

  private readInitialTheme(): LamedTheme {
    try {
      const stored = this.document.defaultView?.localStorage?.getItem(THEME_STORAGE_KEY) ?? null;
      if (isValidTheme(stored)) {
        return stored;
      }
    } catch {
      // Ignore storage access errors in restricted browsers.
    }

    const attrTheme = this.document.documentElement.getAttribute('data-theme');
    if (isValidTheme(attrTheme)) {
      return attrTheme;
    }

    const matchMedia = this.document.defaultView?.matchMedia;
    if (typeof matchMedia === 'function') {
      if (matchMedia('(prefers-contrast: more)').matches) {
        return 'high-contrast';
      }
      if (matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    }

    return 'light';
  }

  private applyTheme(value: LamedTheme, persist: boolean): void {
    const root = this.document.documentElement;
    root.setAttribute('data-theme', value);
    root.style.colorScheme = value === 'light' ? 'light' : 'dark';

    if (persist) {
      try {
        this.document.defaultView?.localStorage?.setItem(THEME_STORAGE_KEY, value);
      } catch {
        // Ignore storage errors.
      }
    }
  }
}
