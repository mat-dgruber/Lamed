import { isPlatformBrowser } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  PLATFORM_ID,
  signal,
} from "@angular/core";
import { KpiCardComponent } from "../kpi-card/kpi-card.component";
import { SkeletonComponent } from "../state-view/skeleton.component";

export interface AbracosKpisData {
  total_hugs: number;
  total_bases: number;
  ufs_reached: number;
  countries_reached: number;
  updated_at?: string;
}

@Component({
  selector: "lmd-kpi-abracos",
  standalone: true,
  imports: [KpiCardComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (showPlaceholder()) {
      <div
        data-kpi-placeholder
        aria-label="Indicadores de abraços carregando no navegador"
      >
        <lmd-skeleton variant="kpi" [count]="4" />
      </div>
    } @else if (activeKpis()) {
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <lmd-kpi-card
          label="Abraços Enviados"
          [value]="activeKpis()!.total_hugs"
          tone="amber"
        />
        <lmd-kpi-card label="Bases Teen" [value]="activeKpis()!.total_bases" />
        <lmd-kpi-card
          label="Estados"
          [value]="activeKpis()!.ufs_reached + ' / 27'"
        />
        <lmd-kpi-card
          label="Países Alcançados"
          [value]="activeKpis()!.countries_reached"
          tone="sculpt"
        />
      </div>
    } @else if (errorState()) {
      <p
        role="status"
        class="rounded-xl border border-[var(--border-subtle)] p-4 text-sm text-[var(--text-muted)]"
      >
        {{ errorState() }}
      </p>
    } @else {
      <div data-kpi-placeholder>
        <lmd-skeleton variant="kpi" [count]="4" />
      </div>
    }
  `,
})
export class KpiAbracosComponent implements OnInit {
  readonly kpis = input<AbracosKpisData | null>(null);
  readonly clientOnly = input<boolean>(false);
  readonly endpoint = input<string>("/api/teen-bases/kpis");
  readonly autoFetch = input<boolean>(false);

  readonly loaded = output<AbracosKpisData>();

  private readonly platformId = inject(PLATFORM_ID);
  private readonly fetchedKpis = signal<AbracosKpisData | null>(null);
  private readonly fetchError = signal<string | null>(null);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly activeKpis = computed(() => this.kpis() ?? this.fetchedKpis());
  readonly errorState = computed(() => this.fetchError());

  readonly showPlaceholder = computed(() => {
    if (this.clientOnly() && !this.isBrowser) {
      return true;
    }
    return false;
  });

  ngOnInit(): void {
    if (!this.isBrowser) {
      return;
    }

    if (this.clientOnly() && this.autoFetch() && !this.kpis()) {
      void this.loadKpis();
    }
  }

  async loadKpis(): Promise<void> {
    if (!this.isBrowser || typeof fetch !== "function") {
      return;
    }

    try {
      const response = await fetch(this.endpoint(), {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = (await response.json()) as AbracosKpisData;
      this.fetchedKpis.set(payload);
      this.fetchError.set(null);
      this.loaded.emit(payload);
    } catch {
      this.fetchError.set(
        "Indicadores em atualização. Confira o ranking completo em /abracos.",
      );
    }
  }
}
