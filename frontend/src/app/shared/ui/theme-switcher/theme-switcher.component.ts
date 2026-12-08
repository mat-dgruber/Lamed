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
    <div
      role="radiogroup"
      aria-label="Selecionar tema visual"
      class="inline-flex items-center gap-1 rounded-[var(--pill-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
    >
      @for (option of options; track option.id) {
        <button
          type="button"
          role="radio"
          [attr.aria-checked]="theme() === option.id"
          [attr.aria-label]="option.label"
          (click)="selectTheme(option.id)"
          class="inline-flex min-h-[44px] items-center justify-center rounded-[var(--pill-radius)] px-3 text-xs font-bold transition-colors"
          [class.bg-[var(--brand-action)]]="theme() === option.id"
          [class.text-[var(--text-on-action)]]="theme() === option.id"
          [class.text-[var(--text-primary)]]="theme() !== option.id"
        >
          {{ compact() ? option.shortLabel : option.label }}
        </button>
      }
    </div>
  `,
})
export class ThemeSwitcherComponent implements OnInit {
  readonly compact = input<boolean>(false);
  readonly theme = model<LamedTheme>('light');

  readonly options = THEME_OPTIONS;

  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const initial = this.readInitialTheme();
    this.theme.set(initial);
    this.applyTheme(initial, false);
  }

  selectTheme(next: LamedTheme): void {
    this.theme.set(next);
    if (isPlatformBrowser(this.platformId)) {
      this.applyTheme(next, true);
    }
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
