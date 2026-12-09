import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  BRAZIL_STATE_BY_CODE,
  BRAZIL_STATES,
  BrazilianStateMeta,
  computeHeatTier,
  HeatTier,
} from './abracos.constants';

@Component({
  selector: 'lmd-brazil-map',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      --lmd-map-tier-0: #fff3e0;
      --lmd-map-tier-1: var(--lamed-parchment-200, #fed7aa);
      --lmd-map-tier-2: var(--lamed-amber-500, #f8941b);
      --lmd-map-tier-3: #a12e05;
      --lmd-map-tier-4: var(--lamed-wine-700, #940312);
      --lmd-map-stroke: var(--lamed-earth-900, #2c1e10);
      --lmd-map-label-dark: var(--lamed-earth-900, #2c1e10);
      --lmd-map-label-light: var(--lamed-parchment-50, #fffaf2);
    }

    :host-context([data-theme='dark']) {
      --lmd-map-tier-0: var(--lamed-earth-800, #41301f);
      --lmd-map-tier-1: #6b4c2a;
      --lmd-map-tier-2: var(--lamed-amber-500, #f8941b);
      --lmd-map-tier-3: #c2410c;
      --lmd-map-tier-4: var(--lamed-wine-700, #940312);
      --lmd-map-stroke: var(--lamed-earth-200, #e8d9c7);
      --lmd-map-label-dark: var(--lamed-parchment-50, #fffaf2);
      --lmd-map-label-light: var(--lamed-parchment-50, #fffaf2);
    }

    :host-context([data-theme='high-contrast']) {
      --lmd-map-tier-0: #111111;
      --lmd-map-tier-1: #41301f;
      --lmd-map-tier-2: #a12e05;
      --lmd-map-tier-3: #f8941b;
      --lmd-map-tier-4: #facc15;
      --lmd-map-stroke: #ffffff;
      --lmd-map-label-dark: #ffffff;
      --lmd-map-label-light: #000000;
    }

    .lmd-uf-path {
      stroke: var(--lmd-map-stroke);
      stroke-width: 1.75;
      stroke-linejoin: round;
      cursor: pointer;
      transition:
        fill 180ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 180ms cubic-bezier(0.22, 1, 0.36, 1),
        stroke-width 180ms cubic-bezier(0.22, 1, 0.36, 1);
      transform-box: fill-box;
      transform-origin: center;
    }

    .lmd-uf-path[data-tier='0'] {
      fill: var(--lmd-map-tier-0);
    }
    .lmd-uf-path[data-tier='1'] {
      fill: var(--lmd-map-tier-1);
    }
    .lmd-uf-path[data-tier='2'] {
      fill: var(--lmd-map-tier-2);
    }
    .lmd-uf-path[data-tier='3'] {
      fill: var(--lmd-map-tier-3);
    }
    .lmd-uf-path[data-tier='4'] {
      fill: var(--lmd-map-tier-4);
    }

    @media (hover: hover) {
      .lmd-uf-path:hover {
        transform: scale(1.03);
        stroke-width: 2.5;
      }
    }

    .lmd-uf-path:focus-visible {
      outline: 3px solid var(--border-focus);
      outline-offset: 2px;
      stroke-width: 3;
    }

    .lmd-uf-path[aria-pressed='true'] {
      stroke: var(--text-primary);
      stroke-width: 3.5;
      transform: scale(1.035);
    }

    .lmd-uf-label {
      pointer-events: none;
      font-size: 11px;
      font-weight: 800;
      text-anchor: middle;
      dominant-baseline: central;
      font-variant-numeric: tabular-nums;
      fill: var(--lmd-map-label-dark);
    }

    .lmd-uf-label[data-light='true'] {
      fill: var(--lmd-map-label-light);
    }

    @media (forced-colors: active) {
      .lmd-uf-path {
        forced-color-adjust: none;
        stroke: ButtonText;
      }
      .lmd-uf-path[aria-pressed='true'] {
        stroke: Highlight;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-uf-path {
        transition-duration: 0.01ms;
      }
      .lmd-uf-path:hover,
      .lmd-uf-path[aria-pressed='true'] {
        transform: none;
      }
    }
  `,
  template: `
    <div
      class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] sm:p-6"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-extrabold text-[var(--text-primary)]">
            Mapa dos Abraços — 27 UFs
          </h2>
          <p class="text-xs text-[var(--text-muted)]">
            Selecione um estado no mapa (clique ou Tab + Enter) para filtrar o ranking.
          </p>
        </div>

        @if (selectedUf()) {
          <button
            type="button"
            (click)="clearSelection()"
            class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
          >
            Limpar UF ({{ selectedUf() }})
          </button>
        }
      </div>

      <div class="mt-4 flex justify-center">
        <svg
          viewBox="0 0 600 610"
          class="h-auto w-full max-w-[30rem]"
          role="group"
          aria-label="Mapa interativo do Brasil com 27 Unidades Federativas"
        >
          <title>Mapa coroplético das Bases Teen nos 27 estados do Brasil</title>
          <desc>
            Cada estado pode ser focado com Tab e acionado com Enter ou clique para filtrar o ranking de bases teen.
          </desc>

          @for (state of states; track state.code) {
            <path
              class="lmd-uf-path"
              role="button"
              tabindex="0"
              [attr.d]="state.path"
              [attr.data-uf]="state.code"
              [attr.data-tier]="heatTier(state.code)"
              [attr.aria-label]="stateAriaLabel(state)"
              [attr.aria-pressed]="isSelected(state.code) ? 'true' : 'false'"
              (click)="toggleUf(state.code)"
              (keydown.enter)="onStateKey($event, state.code)"
              (keydown.space)="onStateKey($event, state.code)"
              (mouseenter)="hoveredUf.set(state.code)"
              (mouseleave)="hoveredUf.set(null)"
              (focus)="hoveredUf.set(state.code)"
              (blur)="hoveredUf.set(null)"
            />
          }

          @for (state of states; track state.code) {
            <text
              class="lmd-uf-label"
              aria-hidden="true"
              [attr.x]="state.labelX"
              [attr.y]="state.labelY"
              [attr.data-light]="heatTier(state.code) >= 3 ? 'true' : 'false'"
            >
              {{ state.code }}
            </text>
          }
        </svg>
      </div>

      <div
        class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs"
      >
        <div class="flex flex-wrap items-center gap-2" aria-label="Legenda da intensidade de abraços">
          <span class="font-bold text-[var(--text-muted)]">Intensidade:</span>
          @for (stop of legendStops; track stop.tier) {
            <span class="inline-flex items-center gap-1.5 text-[var(--text-body)]">
              <span
                aria-hidden="true"
                class="inline-block h-3.5 w-3.5 rounded-sm border border-[var(--border-strong)]"
                [style.backgroundColor]="stop.colorVar"
              ></span>
              <span>{{ stop.label }}</span>
            </span>
          }
        </div>

        <p
          role="status"
          aria-live="polite"
          data-testid="brazil-map-status"
          class="tabular-nums font-bold text-[var(--text-primary)]"
        >
          @if (activeInspectorState(); as info) {
            {{ info.name }} ({{ info.code }}): {{ info.bases }} base(s), {{ info.hugs }} abraço(s)
          } @else {
            Passe o mouse ou navegue por teclado sobre uma UF
          }
        </p>
      </div>
    </div>
  `,
})
export class BrazilMapComponent {
  readonly ufCounts = input<Readonly<Record<string, number>>>({});
  readonly ufBaseCounts = input<Readonly<Record<string, number>>>({});
  readonly selectedUf = input<string | null>(null);

  readonly ufSelect = output<string | null>();

  readonly states = BRAZIL_STATES;
  readonly hoveredUf = signal<string | null>(null);

  readonly legendStops = [
    { tier: 0, label: '0', colorVar: 'var(--lmd-map-tier-0, #fff3e0)' },
    { tier: 1, label: 'Baixo', colorVar: 'var(--lmd-map-tier-1, #fed7aa)' },
    { tier: 2, label: 'Médio', colorVar: 'var(--lmd-map-tier-2, #f8941b)' },
    { tier: 3, label: 'Alto', colorVar: 'var(--lmd-map-tier-3, #a12e05)' },
    { tier: 4, label: 'Destaque', colorVar: 'var(--lmd-map-tier-4, #940312)' },
  ] as const;

  readonly maxHugs = computed(() => {
    const counts = Object.values(this.ufCounts());
    return counts.length > 0 ? Math.max(...counts, 0) : 0;
  });

  readonly activeInspectorState = computed(() => {
    const code = this.hoveredUf() ?? this.selectedUf();
    if (!code) {
      return null;
    }
    const meta = BRAZIL_STATE_BY_CODE[code.toUpperCase()];
    if (!meta) {
      return null;
    }
    return {
      code: meta.code,
      name: meta.name,
      bases: this.baseCountFor(meta.code),
      hugs: this.hugCountFor(meta.code),
    };
  });

  hugCountFor(code: string): number {
    return this.ufCounts()[code.toUpperCase()] ?? 0;
  }

  baseCountFor(code: string): number {
    return this.ufBaseCounts()[code.toUpperCase()] ?? 0;
  }

  heatTier(code: string): HeatTier {
    return computeHeatTier(this.hugCountFor(code), this.maxHugs());
  }

  isSelected(code: string): boolean {
    return (this.selectedUf() ?? '').toUpperCase() === code.toUpperCase();
  }

  stateAriaLabel(state: BrazilianStateMeta): string {
    const bases = this.baseCountFor(state.code);
    const hugs = this.hugCountFor(state.code);
    const baseLabel = bases === 1 ? 'base' : 'bases';
    const hugLabel = hugs === 1 ? 'abraço' : 'abraços';
    return `${state.name} (${state.code}): ${bases} ${baseLabel}, ${hugs} ${hugLabel}`;
  }

  toggleUf(code: string): void {
    const next = this.isSelected(code) ? null : code;
    this.ufSelect.emit(next);
  }

  clearSelection(): void {
    this.ufSelect.emit(null);
  }

  onStateKey(event: Event, code: string): void {
    event.preventDefault();
    this.toggleUf(code);
  }
}
