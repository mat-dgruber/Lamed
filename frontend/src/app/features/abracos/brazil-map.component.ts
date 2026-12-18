import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  BRAZIL_MAP_VIEWBOX,
  BRAZIL_STATE_BY_CODE,
  BRAZIL_STATES,
  computeHeatTier,
  formatCountryName,
  HeatTier,
} from './abracos.constants';
import {
  CountryMapDefinition,
  CountryRegionMeta,
  INTERNATIONAL_COUNTRY_MAPS,
} from './country-maps.data';

const TIER_ARIA_SUFFIX: Readonly<Record<HeatTier, string>> = {
  0: '',
  1: ', intensidade baixa',
  2: ', intensidade média',
  3: ', intensidade alta',
  4: ', intensidade destaque',
};

const BRAZIL_MAP_DEFINITION: CountryMapDefinition = {
  countryCode: 'BR',
  countryName: 'Brasil',
  divisionSummary: '27 UFs',
  divisionSingular: 'estado',
  viewBox: BRAZIL_MAP_VIEWBOX,
  regions: BRAZIL_STATES.map((s) => ({
    code: s.code,
    name: s.name,
    path: s.path,
    labelX: s.labelX,
    labelY: s.labelY,
    showLabel: true,
  })),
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

    /* Anel por cima de todas as regiões: traço escuro com halo claro, legível em qualquer tier e tema. */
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
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <h2
            data-testid="map-country-title"
            class="text-lg font-extrabold text-[var(--text-primary)]"
          >
            Mapa dos Abraços — {{ activeCountryName() }}
          </h2>
          <p class="text-xs text-[var(--text-muted)]">
            @if (activeMapDef(); as def) {
              {{ def.divisionSummary }} · Selecione
              {{ isBrazil() ? 'um estado' : 'uma região' }} no mapa (clique ou Tab + Enter) para
              filtrar o ranking.
            } @else {
              Mapa detalhado em preparação para {{ activeCountryName() }}.
            }
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          @if (activeSelectedCode()) {
            <button
              type="button"
              data-testid="map-clear-selection"
              (click)="clearSelection()"
              class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-3.5 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
            >
              {{ isBrazil() ? 'Limpar UF (' + activeSelectedCode() + ')' : 'Limpar região (' + activeSelectedLabel() + ')' }}
            </button>
          }

          @if (canCycleCountries()) {
            <div
              class="inline-flex items-center gap-1 rounded-[var(--pill-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-0.5"
              role="group"
              aria-label="Navegar entre países com abraços"
            >
              <button
                type="button"
                data-testid="map-prev-country"
                aria-label="País anterior"
                (click)="stepCountry(-1)"
                class="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-base font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface)]"
              >
                <span aria-hidden="true">‹</span>
              </button>
              <span
                data-testid="map-country-counter"
                class="tabular-nums px-1.5 text-xs font-bold text-[var(--text-muted)]"
              >
                {{ activeCountryIndex() + 1 }} / {{ normalizedCountries().length }}
              </span>
              <button
                type="button"
                data-testid="map-next-country"
                aria-label="Próximo país"
                (click)="stepCountry(1)"
                class="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-base font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface)]"
              >
                <span aria-hidden="true">›</span>
              </button>
            </div>
          }
        </div>
      </div>

      @if (activeMapDef(); as def) {
        <div class="mt-4 flex justify-center">
          <svg
            [attr.viewBox]="def.viewBox"
            [attr.data-country]="def.countryCode"
            class="h-auto w-full max-w-[40rem]"
            role="group"
            [attr.aria-label]="'Mapa interativo de ' + def.countryName + ' com ' + def.divisionSummary"
          >
            <title>Mapa coroplético das Bases Teen em {{ def.countryName }}</title>
            <desc>
              Cada região pode ser focada com Tab e acionada com Enter ou clique para filtrar o ranking de bases teen.
            </desc>

            @for (region of def.regions; track region.code) {
              <path
                class="lmd-uf-path"
                role="button"
                tabindex="0"
                [attr.d]="region.path"
                [attr.data-uf]="isBrazil() ? region.code : null"
                [attr.data-region]="region.code"
                [attr.data-tier]="heatTier(region.code)"
                [attr.aria-label]="regionAriaLabel(region)"
                [attr.aria-pressed]="isSelected(region.code) ? 'true' : 'false'"
                (click)="toggleRegion(region.code)"
                (keydown.enter)="onRegionKey($event, region.code)"
                (keydown.space)="onRegionKey($event, region.code)"
                (mouseenter)="hoveredCode.set(region.code)"
                (mouseleave)="hoveredCode.set(null)"
                (pointerdown)="onPointerDown()"
                (pointerup)="onPointerUp()"
                (focus)="onFocus(region.code)"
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

            @for (region of def.regions; track region.code) {
              @if (shouldShowLabel(region)) {
                <text
                  class="lmd-uf-label"
                  aria-hidden="true"
                  [attr.x]="region.labelX"
                  [attr.y]="region.labelY"
                  [attr.data-tier]="heatTier(region.code)"
                >
                  {{ region.code }}
                </text>
              }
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
              {{ isBrazil() ? 'Passe o mouse ou navegue por teclado sobre uma UF' : 'Passe o mouse ou navegue por teclado sobre uma região' }}
            }
          </p>
        </div>
      } @else {
        <div
          data-testid="map-fallback-card"
          class="mt-4 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface-warm)] p-6 text-center text-sm text-[var(--text-body)]"
        >
          <p class="font-bold text-[var(--text-primary)]">
            {{ activeCountryName() }} ({{ normalizedCountry() }})
          </p>
          <p class="mt-1 text-xs text-[var(--text-muted)]">
            As bases deste país aparecem filtradas ao lado no ranking.
          </p>
        </div>
      }
    </div>
  `,
})
export class BrazilMapComponent {
  readonly ufCounts = input<Readonly<Record<string, number>>>({});
  readonly ufBaseCounts = input<Readonly<Record<string, number>>>({});
  readonly selectedUf = input<string | null>(null);

  readonly activeCountry = input<string>('BR');
  readonly availableCountries = input<readonly string[]>(['BR']);
  readonly regionCounts = input<Readonly<Record<string, number>>>({});
  readonly regionBaseCounts = input<Readonly<Record<string, number>>>({});
  readonly selectedRegion = input<string | null>(null);

  readonly ufSelect = output<string | null>();
  readonly regionSelect = output<string | null>();
  readonly countryChange = output<string>();

  readonly states = BRAZIL_STATES;
  readonly viewBox = BRAZIL_MAP_VIEWBOX;
  readonly hoveredCode = signal<string | null>(null);
  readonly focusedCode = signal<string | null>(null);
  private pointerFocus = false;

  readonly normalizedCountry = computed(() => {
    const raw = (this.activeCountry() || 'BR').trim().toUpperCase();
    return raw || 'BR';
  });

  readonly isBrazil = computed(() => this.normalizedCountry() === 'BR');

  readonly activeMapDef = computed<CountryMapDefinition | null>(() => {
    const iso = this.normalizedCountry();
    if (iso === 'BR') {
      return BRAZIL_MAP_DEFINITION;
    }
    return INTERNATIONAL_COUNTRY_MAPS[iso] ?? null;
  });

  readonly activeCountryName = computed(() => {
    const def = this.activeMapDef();
    if (def) {
      return def.countryName;
    }
    return formatCountryName(this.normalizedCountry());
  });

  readonly normalizedCountries = computed<readonly string[]>(() => {
    const list = this.availableCountries()
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean);
    const unique = Array.from(new Set(list));
    return unique.length > 0 ? unique : ['BR'];
  });

  readonly canCycleCountries = computed(() => this.normalizedCountries().length > 1);

  readonly activeCountryIndex = computed(() => {
    const list = this.normalizedCountries();
    const idx = list.indexOf(this.normalizedCountry());
    return idx >= 0 ? idx : 0;
  });

  readonly regionByCode = computed<Readonly<Record<string, CountryRegionMeta>>>(() => {
    const def = this.activeMapDef();
    if (!def) {
      return {};
    }
    const map: Record<string, CountryRegionMeta> = {};
    for (const region of def.regions) {
      map[region.code.toUpperCase()] = region;
    }
    return map;
  });

  readonly activeCounts = computed<Readonly<Record<string, number>>>(() =>
    this.isBrazil() ? this.ufCounts() : this.regionCounts(),
  );

  readonly activeBaseCounts = computed<Readonly<Record<string, number>>>(() =>
    this.isBrazil() ? this.ufBaseCounts() : this.regionBaseCounts(),
  );

  readonly activeSelectedCode = computed<string | null>(() => {
    const raw = this.isBrazil() ? this.selectedUf() : this.selectedRegion();
    return raw ? raw.trim().toUpperCase() : null;
  });

  readonly activeSelectedLabel = computed<string>(() => {
    const code = this.activeSelectedCode();
    if (!code) {
      return '';
    }
    return this.regionByCode()[code]?.name ?? code;
  });

  readonly rings = computed(() => {
    const selected = this.activeSelectedCode() ?? '';
    const focused = this.focusedCode();
    const hovered = this.hoveredCode();
    const lookup = this.regionByCode();
    const rings: Array<{ kind: 'hover' | 'selected' | 'focus'; d: string }> = [];
    const add = (kind: 'hover' | 'selected' | 'focus', code: string | null) => {
      const normalized = code?.toUpperCase();
      const d = normalized
        ? (lookup[normalized]?.path ??
            (this.isBrazil() ? BRAZIL_STATE_BY_CODE[normalized]?.path : undefined))
        : undefined;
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
    const counts = Object.values(this.activeCounts());
    return counts.length > 0 ? Math.max(...counts, 0) : 0;
  });

  readonly activeInspectorState = computed(() => {
    const code = this.hoveredCode() ?? this.activeSelectedCode();
    if (!code) {
      return null;
    }
    const meta = this.regionByCode()[code.toUpperCase()];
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
    return this.activeCounts()[code.toUpperCase()] ?? 0;
  }

  baseCountFor(code: string): number {
    return this.activeBaseCounts()[code.toUpperCase()] ?? 0;
  }

  heatTier(code: string): HeatTier {
    return computeHeatTier(this.hugCountFor(code), this.maxHugs());
  }

  isSelected(code: string): boolean {
    return (this.activeSelectedCode() ?? '') === code.toUpperCase();
  }

  shouldShowLabel(region: CountryRegionMeta): boolean {
    if (region.showLabel !== false) {
      return true;
    }
    return this.hugCountFor(region.code) > 0 || this.isSelected(region.code);
  }

  regionAriaLabel(region: CountryRegionMeta): string {
    const bases = this.baseCountFor(region.code);
    const hugs = this.hugCountFor(region.code);
    const baseLabel = bases === 1 ? 'base' : 'bases';
    const hugLabel = hugs === 1 ? 'abraço' : 'abraços';
    return `${region.name} (${region.code}): ${bases} ${baseLabel}, ${hugs} ${hugLabel}${TIER_ARIA_SUFFIX[this.heatTier(region.code)]}`;
  }

  toggleRegion(code: string): void {
    const next = this.isSelected(code) ? null : code;
    if (this.isBrazil()) {
      this.ufSelect.emit(next);
    } else {
      this.regionSelect.emit(next);
    }
  }

  stepCountry(delta: -1 | 1): void {
    const list = this.normalizedCountries();
    if (list.length <= 1) {
      return;
    }
    const nextIdx = (this.activeCountryIndex() + delta + list.length) % list.length;
    this.hoveredCode.set(null);
    this.focusedCode.set(null);
    this.countryChange.emit(list[nextIdx]);
  }

  onPointerDown(): void {
    this.pointerFocus = true;
  }

  onPointerUp(): void {
    this.pointerFocus = false;
  }

  onFocus(code: string): void {
    this.hoveredCode.set(code);
    // Clique já mostra o anel de seleção: anel de foco só quando o foco não veio do ponteiro.
    this.focusedCode.set(this.pointerFocus ? null : code);
  }

  onBlur(): void {
    this.hoveredCode.set(null);
    this.focusedCode.set(null);
  }

  clearSelection(): void {
    if (this.isBrazil()) {
      this.ufSelect.emit(null);
    } else {
      this.regionSelect.emit(null);
    }
  }

  onRegionKey(event: Event, code: string): void {
    event.preventDefault();
    this.toggleRegion(code);
  }
}
