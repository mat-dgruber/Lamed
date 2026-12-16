import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  BRAZIL_MAP_VIEWBOX,
  BRAZIL_STATE_BY_CODE,
  BRAZIL_STATES,
  BrazilianStateMeta,
  computeHeatTier,
  HeatTier,
} from './abracos.constants';

const TIER_ARIA_SUFFIX: Readonly<Record<HeatTier, string>> = {
  0: '',
  1: ', intensidade baixa',
  2: ', intensidade média',
  3: ', intensidade alta',
  4: ', intensidade destaque',
};

@Component({
  selector: 'lmd-brazil-map',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .lmd-uf-path {
      stroke: var(--brand-accent);
      stroke-width: 1;
      stroke-linejoin: round;
      cursor: pointer;
    }

    .lmd-uf-path[data-tier='0'] {
      fill: var(--map-tier-0);
      stroke-dasharray: 3 2;
    }
    .lmd-uf-path[data-tier='1'] {
      fill: var(--map-tier-1);
    }
    .lmd-uf-path[data-tier='2'] {
      fill: var(--map-tier-2);
    }
    .lmd-uf-path[data-tier='3'] {
      fill: var(--map-tier-3);
    }
    .lmd-uf-path[data-tier='4'] {
      fill: var(--map-tier-4);
      stroke-width: 2.5;
    }

    /* O contorno nativo seria o retângulo do path; o anel de foco é desenhado por cima (ver .lmd-uf-ring). */
    .lmd-uf-path:focus-visible {
      outline: none;
    }

    /* Anel por cima de todas as UFs: traço escuro com halo claro, legível em qualquer tier e tema. */
    .lmd-uf-ring {
      fill: none;
      pointer-events: none;
      stroke-linejoin: round;
    }
    .lmd-uf-ring-halo {
      stroke: var(--bg-surface);
      stroke-width: 6;
    }
    .lmd-uf-ring-ink {
      stroke: var(--text-primary);
      stroke-width: 2.5;
    }
    .lmd-uf-ring[data-kind='hover'] .lmd-uf-ring-halo {
      stroke-width: 4;
    }
    .lmd-uf-ring[data-kind='hover'] .lmd-uf-ring-ink {
      stroke-width: 1.5;
    }
    .lmd-uf-ring[data-kind='focus'] .lmd-uf-ring-ink {
      stroke: var(--border-focus);
      stroke-width: 3;
    }

    .lmd-uf-label {
      pointer-events: none;
      font-size: 11px;
      font-weight: 800;
      text-anchor: middle;
      dominant-baseline: central;
      font-variant-numeric: tabular-nums;
    }
    .lmd-uf-label[data-tier='0'] {
      fill: var(--map-tier-0-text);
    }
    .lmd-uf-label[data-tier='1'] {
      fill: var(--map-tier-1-text);
    }
    .lmd-uf-label[data-tier='2'] {
      fill: var(--map-tier-2-text);
    }
    .lmd-uf-label[data-tier='3'] {
      fill: var(--map-tier-3-text);
    }
    .lmd-uf-label[data-tier='4'] {
      fill: var(--map-tier-4-text);
    }

    @media (forced-colors: active) {
      .lmd-uf-path {
        forced-color-adjust: none;
        stroke: ButtonText;
      }
      .lmd-uf-ring-halo {
        stroke: Canvas;
      }
      .lmd-uf-ring-ink {
        stroke: Highlight;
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
          [attr.viewBox]="viewBox"
          class="h-auto w-full max-w-[40rem]"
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
              (pointerdown)="onPointerDown()"
              (pointerup)="onPointerUp()"
              (focus)="onFocus(state.code)"
              (blur)="onBlur()"
            />
          }

          @for (ring of rings(); track ring.kind) {
            <g
              class="lmd-uf-ring"
              aria-hidden="true"
              [attr.data-kind]="ring.kind"
              [attr.data-testid]="'map-ring-' + ring.kind"
            >
              <path class="lmd-uf-ring-halo" [attr.d]="ring.d" />
              <path class="lmd-uf-ring-ink" [attr.d]="ring.d" />
            </g>
          }

          @for (state of states; track state.code) {
            <text
              class="lmd-uf-label"
              aria-hidden="true"
              [attr.x]="state.labelX"
              [attr.y]="state.labelY"
              [attr.data-tier]="heatTier(state.code)"
            >
              {{ state.code }}
            </text>
          }
        </svg>
      </div>

      <div
        class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-sm"
      >
        <div class="flex flex-wrap items-center gap-2" aria-label="Legenda da intensidade de abraços">
          <span class="font-bold text-[var(--text-muted)]">Intensidade:</span>
          @for (stop of legendStops; track stop.tier) {
            <span class="inline-flex items-center gap-1.5 text-[var(--text-body)]">
              <span
                aria-hidden="true"
                data-testid="map-legend-swatch"
                class="inline-block h-4 w-4 rounded-sm border border-[var(--brand-accent)]"
                [class.border-dashed]="stop.tier === 0"
                [class.border-4]="stop.tier === 4"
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
          class="min-h-[1.5rem] tabular-nums text-sm font-bold text-[var(--text-primary)]"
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
  readonly viewBox = BRAZIL_MAP_VIEWBOX;
  readonly hoveredUf = signal<string | null>(null);
  readonly focusedUf = signal<string | null>(null);
  private pointerFocus = false;

  readonly rings = computed(() => {
    const selected = (this.selectedUf() ?? '').toUpperCase();
    const focused = this.focusedUf();
    const hovered = this.hoveredUf();
    const rings: Array<{ kind: 'hover' | 'selected' | 'focus'; d: string }> = [];
    const add = (kind: 'hover' | 'selected' | 'focus', code: string | null) => {
      const d = code ? BRAZIL_STATE_BY_CODE[code]?.path : undefined;
      if (d) {
        rings.push({ kind, d });
      }
    };
    if (hovered && hovered !== selected && hovered !== focused) {
      add('hover', hovered);
    }
    add('selected', selected || null);
    add('focus', focused);
    return rings;
  });

  readonly legendStops = [
    { tier: 0, label: '0', colorVar: 'var(--map-tier-0)' },
    { tier: 1, label: 'Baixo', colorVar: 'var(--map-tier-1)' },
    { tier: 2, label: 'Médio', colorVar: 'var(--map-tier-2)' },
    { tier: 3, label: 'Alto', colorVar: 'var(--map-tier-3)' },
    { tier: 4, label: 'Destaque', colorVar: 'var(--map-tier-4)' },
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
    return `${state.name} (${state.code}): ${bases} ${baseLabel}, ${hugs} ${hugLabel}${TIER_ARIA_SUFFIX[this.heatTier(state.code)]}`;
  }

  toggleUf(code: string): void {
    const next = this.isSelected(code) ? null : code;
    this.ufSelect.emit(next);
  }

  onPointerDown(): void {
    this.pointerFocus = true;
  }

  onPointerUp(): void {
    this.pointerFocus = false;
  }

  onFocus(code: string): void {
    this.hoveredUf.set(code);
    // Clique já mostra o anel de seleção: anel de foco só quando o foco não veio do ponteiro.
    this.focusedUf.set(this.pointerFocus ? null : code);
  }

  onBlur(): void {
    this.hoveredUf.set(null);
    this.focusedUf.set(null);
  }

  clearSelection(): void {
    this.ufSelect.emit(null);
  }

  onStateKey(event: Event, code: string): void {
    event.preventDefault();
    this.toggleUf(code);
  }
}
