import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  Injector,
  input,
  model,
  signal,
  viewChildren,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { LmdIconComponent, LmdIconName } from '../../shared/ui/icon/icon.component';
import { trapFocusInContainer } from '../../shared/ui/utils/focus-trap';

export interface PaletteItem {
  readonly label: string;
  /** Caminho com query opcional, ex.: `/admin/articles?action=new`. */
  readonly path: string;
  readonly icon?: LmdIconName;
  readonly category?: string;
  readonly keywords?: readonly string[];
}

const normalize = (value: string): string =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const isEditable = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
};

@Component({
  selector: 'lmd-admin-command-palette',
  standalone: true,
  imports: [LmdIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-palette-backdrop {
      position: fixed;
      inset: 0;
      z-index: var(--z-backdrop, 300);
      background-color: var(--surface-overlay);
    }

    .lmd-palette-panel {
      position: fixed;
      top: 12vh;
      left: 50%;
      z-index: calc(var(--z-backdrop, 300) + 1);
      width: min(36rem, 92vw);
      transform: translateX(-50%);
      border: 1px solid var(--border-strong);
      border-radius: var(--card-radius);
      background-color: var(--bg-surface);
      color: var(--text-primary);
      box-shadow: var(--shadow-card);
      overflow: hidden;
    }

    .lmd-palette-option {
      display: flex;
      min-height: 44px;
      width: 100%;
      align-items: center;
      gap: 0.75rem;
      border-radius: 0.75rem;
      padding: 0 0.75rem;
      font-weight: 700;
      text-align: left;
      color: var(--text-primary);
    }

    .lmd-palette-option:hover,
    .lmd-palette-option:focus-visible {
      background-color: var(--bg-surface-warm);
      outline: 2px solid var(--brand-accent);
      outline-offset: -2px;
    }

    @media (prefers-reduced-motion: no-preference) {
      .lmd-palette-panel {
        animation: lmd-palette-in 160ms ease-out;
      }

      @keyframes lmd-palette-in {
        from {
          opacity: 0;
          transform: translate(-50%, -6px);
        }
        to {
          opacity: 1;
          transform: translate(-50%, 0);
        }
      }
    }
  `,
  template: `
    @if (open()) {
      <div class="lmd-palette-backdrop" aria-hidden="true" (click)="close()"></div>
      <div #panel role="dialog" aria-modal="true" aria-labelledby="palette-title" class="lmd-palette-panel">
        <h2 id="palette-title" class="sr-only">Buscar no painel</h2>
        <div class="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <lmd-icon name="search" [size]="18" />
          <input
            #search
            type="search"
            autocomplete="off"
            aria-label="Buscar seção ou ação"
            placeholder="Buscar seção ou ação…"
            class="min-h-[44px] w-full bg-transparent text-base font-bold text-[var(--text-primary)]"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
            (keydown.enter)="activateFirst()"
            (keydown.arrowdown)="moveFocus(-1, 1, $event)"
          />
        </div>
        <ul aria-label="Resultados" class="max-h-80 space-y-1 overflow-y-auto p-2">
          @for (item of results(); track item.path; let i = $index) {
            <li>
              <button
                #option
                type="button"
                class="lmd-palette-option"
                (click)="activate(item)"
                (keydown.arrowdown)="moveFocus(i, 1, $event)"
                (keydown.arrowup)="moveFocus(i, -1, $event)"
              >
                @if (item.icon) {
                  <lmd-icon [name]="item.icon" [size]="16" class="text-[var(--text-muted)]" />
                }
                <span class="truncate">{{ item.label }}</span>
                @if (item.category) {
                  <span class="ml-auto shrink-0 text-xs font-semibold text-[var(--text-muted)]">{{ item.category }}</span>
                }
              </button>
            </li>
          } @empty {
            <li class="p-3 text-sm text-[var(--text-muted)]">Nenhum resultado</li>
          }
        </ul>
        <div class="flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]/60 px-4 py-2 text-xs text-[var(--text-muted)]">
          <span><kbd class="rounded border border-[var(--border-subtle)] px-1 font-mono">↑↓</kbd> navegar</span>
          <span><kbd class="rounded border border-[var(--border-subtle)] px-1 font-mono">↵</kbd> abrir</span>
          <span><kbd class="rounded border border-[var(--border-subtle)] px-1 font-mono">Esc</kbd> fechar</span>
        </div>
      </div>
    }
  `,
})
export class AdminCommandPaletteComponent {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  readonly items = input.required<readonly PaletteItem[]>();
  readonly open = model<boolean>(false);

  readonly query = signal('');
  private readonly searchRef = viewChild<ElementRef<HTMLInputElement>>('search');
  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly optionRefs = viewChildren<ElementRef<HTMLButtonElement>>('option');
  private trigger: HTMLElement | null = null;

  readonly results = computed(() => {
    const q = normalize(this.query());
    if (!q) return this.items();
    return this.items().filter((item) => {
      const haystack = [item.label, item.category ?? '', ...(item.keywords ?? [])]
        .map(normalize)
        .join(' ');
      return haystack.includes(q);
    });
  });

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    const panel = this.panelRef()?.nativeElement;
    if (this.open() && panel) {
      trapFocusInContainer(event, panel);
    }

    if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      this.close();
      return;
    }

    const isShortcut = (event.key === 'k' || event.key === 'K') && (event.metaKey || event.ctrlKey);
    if (!isShortcut) return;

    if (this.open()) {
      event.preventDefault();
      this.close();
      return;
    }
    // Atalho não abre a palette enquanto o usuário digita em outro campo.
    if (isEditable(event.target)) return;

    event.preventDefault();
    this.openPalette();
  }

  openPalette(): void {
    this.trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.query.set('');
    this.open.set(true);
    afterNextRender(() => this.searchRef()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Move o foco entre o campo de busca e os resultados; `from` = -1 é o campo. */
  moveFocus(from: number, delta: number, event: Event): void {
    event.preventDefault();
    const target = from + delta;
    const options = this.optionRefs();
    if (target < 0 || target >= options.length) {
      if (target < 0) this.searchRef()?.nativeElement.focus();
      return;
    }
    options[target].nativeElement.focus();
  }

  close(): void {
    this.open.set(false);
    this.trigger?.focus();
    this.trigger = null;
  }

  activate(item: PaletteItem): void {
    this.close();
    void this.router.navigateByUrl(item.path);
  }

  activateFirst(): void {
    const first = this.results()[0];
    if (first) {
      this.activate(first);
    }
  }
}
