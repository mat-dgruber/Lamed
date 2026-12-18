import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import {
  KpiCardComponent,
  LmdIconComponent,
  LmdPageHeaderComponent,
  LmdStatusPillComponent,
  PillButtonComponent,
  StateViewComponent,
  ViewState,
} from '../../shared/ui';
import {
  AdminAnalyticsOverview,
  AdminApiService,
  AdminSystemHealth,
} from '../admin-api.service';

const PT_NUMBER_FORMAT = new Intl.NumberFormat('pt-BR');

@Component({
  selector: 'lmd-admin-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    KpiCardComponent,
    PillButtonComponent,
    StateViewComponent,
    LmdIconComponent,
    LmdPageHeaderComponent,
    LmdStatusPillComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <lmd-page-header title="Visão Geral" eyebrow="Operação Editorial & Telemetria">
        <lmd-pill-button actions variant="ghost" size="sm" (clicked)="loadDashboard()">
          Atualizar indicadores
        </lmd-pill-button>
      </lmd-page-header>

      <lmd-state-view
        [state]="viewState()"
        skeletonVariant="card"
        [skeletonCount]="4"
        errorTitle="Painel temporariamente indisponível"
        errorDetail="Não foi possível consultar os serviços de telemetria nem a saúde do banco."
        (retry)="loadDashboard()"
      >
        @if (ga4Degraded()) {
          <div
            role="status"
            aria-live="polite"
            class="mb-6 rounded-2xl border border-[var(--status-warning)] bg-[var(--bg-surface-warm)] px-4 py-3 text-sm text-[var(--text-primary)]"
          >
            <strong class="font-extrabold">Telemetria GA4 indisponível:</strong>
            {{ overview()?.ga4_status_message || 'Exibindo contadores do banco e atalhos semanais em modo degradado.' }}
          </div>
        }

        <!-- 1+N: Primary Focal Strip (1 Summary + 4 KPIs) -->
        <section
          aria-label="Indicadores principais"
          class="grid gap-4 lg:grid-cols-12"
        >
          <article
            class="flex flex-col justify-between rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-sculpt)] p-6 text-[var(--text-on-sculpt)] lg:col-span-4"
          >
            <div>
              <p class="text-xs font-extrabold uppercase tracking-wider opacity-80">
                Atalhos Rápidos da Semana
              </p>
              <h2 class="mt-2 text-xl font-extrabold text-[var(--text-on-sculpt)]">
                Fluxo Editorial Semanal
              </h2>
              <p class="mt-1 text-sm opacity-85">
                Importe a pasta do NotebookLM, publique artigos e mantenha o ranking de Abraços atualizado.
              </p>
            </div>

            <div aria-label="Atalhos rápidos da semana" class="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <a
                routerLink="/admin/bundles"
                [queryParams]="{ importDrive: '1' }"
                class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--brand-action)] px-3 py-2 text-center text-xs font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] hover:text-[var(--text-on-sculpt)]"
              >
                <lmd-icon name="upload" [size]="16" />
                Importar Pasta do Drive
              </a>
              <a
                routerLink="/admin/articles"
                [queryParams]="{ action: 'new' }"
                class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-2 text-center text-xs font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                <lmd-icon name="doc" [size]="16" />
                Novo Artigo
              </a>
              <a
                routerLink="/admin/videos"
                class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-2 text-center text-xs font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                <lmd-icon name="video" [size]="16" />
                Sincronizar YouTube
              </a>
              <a
                routerLink="/admin/abracos"
                class="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--border-control)] bg-[var(--bg-surface)] px-3 py-2 text-center text-xs font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                <lmd-icon name="heart" [size]="16" />
                +1 Abraço
              </a>
            </div>
          </article>

          <div class="grid gap-4 sm:grid-cols-2 lg:col-span-8">
            <lmd-kpi-card
              label="Visitantes (30d)"
              [value]="formattedVisitors30d()"
              [hint]="ga4Degraded() ? 'GA4 em fallback' : 'Sessões únicas via GA4'"
              tone="amber"
            />
            <lmd-kpi-card
              label="Usuários em Tempo Real"
              [value]="formattedRealtimeUsers()"
              [hint]="ga4Degraded() ? 'Sem leitura ao vivo' : 'Ativos nos últimos 30 min'"
            />
            <lmd-kpi-card
              label="Materiais & Artigos"
              [value]="formattedTotalCatalog()"
              [hint]="catalogBreakdown()"
            />
            <lmd-kpi-card
              label="Bases Alcançadas"
              [value]="formattedBasesReached()"
              hint="Comunidades juvenis registradas"
              tone="wine"
            />
          </div>
        </section>

        <!-- Secondary Panels: Top 5 + Traffic Sources -->
        <section class="mt-6 grid gap-6 lg:grid-cols-12" aria-label="Desempenho e aquisição">
          <article
            class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-7"
          >
            <div class="mb-4 flex items-center justify-between gap-2">
              <h2 class="text-lg font-extrabold text-[var(--text-primary)]">Top 5 Conteúdos</h2>
              <span class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Visualizações 30d
              </span>
            </div>

            @if (topContents().length > 0) {
              <ol class="divide-y divide-[var(--border-subtle)]">
                @for (item of topContents(); track item.path; let idx = $index) {
                  <li class="flex items-center justify-between gap-3 py-3">
                    <div class="flex min-w-0 items-center gap-3">
                      <span
                        class="tabular-nums inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface-warm)] text-xs font-extrabold text-[var(--text-primary)]"
                      >
                        {{ idx + 1 }}
                      </span>
                      <div class="min-w-0">
                        <p class="truncate text-sm font-bold text-[var(--text-primary)]">
                          {{ item.title }}
                        </p>
                        <p class="truncate text-xs text-[var(--text-muted)]">{{ item.path }}</p>
                      </div>
                    </div>
                    <span class="tabular-nums shrink-0 text-sm font-extrabold text-[var(--text-primary)]">
                      {{ formatNumber(item.views) }}
                    </span>
                  </li>
                }
              </ol>
            } @else {
              <p class="rounded-xl bg-[var(--bg-surface-warm)] p-4 text-sm text-[var(--text-muted)]">
                {{ ga4Degraded() ? 'Ranking indisponível enquanto o GA4 estiver desconectado.' : 'Sem visualizações registradas no período.' }}
              </p>
            }
          </article>

          <article
            class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-5"
          >
            <div class="mb-4 flex items-center justify-between gap-2">
              <h2 class="text-lg font-extrabold text-[var(--text-primary)]">Fontes de Tráfego</h2>
              <span class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Sessões
              </span>
            </div>

            @if (trafficSources().length > 0) {
              <ul class="space-y-3">
                @for (source of trafficSources(); track source.source) {
                  <li class="space-y-1.5">
                    <div class="flex items-center justify-between gap-2 text-sm">
                      <span class="font-bold text-[var(--text-primary)]">{{ source.source }}</span>
                      <span class="tabular-nums font-bold text-[var(--text-muted)]">
                        {{ formatNumber(source.sessions) }}
                        @if (source.percentage !== null && source.percentage !== undefined) {
                          ({{ source.percentage }}%)
                        }
                      </span>
                    </div>
                    <div class="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface-warm)]">
                      <div
                        class="h-full rounded-full bg-[var(--brand-action)]"
                        [style.width.%]="sourceWidthPercent(source.percentage, source.sessions)"
                      ></div>
                    </div>
                  </li>
                }
              </ul>
            } @else {
              <p class="rounded-xl bg-[var(--bg-surface-warm)] p-4 text-sm text-[var(--text-muted)]">
                {{ ga4Degraded() ? 'Origem de tráfego indisponível no modo degradado.' : 'Sem dados de aquisição no período.' }}
              </p>
            }
          </article>
        </section>

        <!-- System Health -->
        <section
          aria-label="Saúde do sistema"
          class="mt-6 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
        >
          <h2 class="mb-4 text-lg font-extrabold text-[var(--text-primary)]">Saúde do Sistema</h2>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <p class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Banco de Dados (Firestore)
              </p>
              <p class="mt-1 text-sm font-extrabold text-[var(--text-primary)]">
                <lmd-status-pill [tone]="firestoreStatus().tone">{{ firestoreStatus().label }}</lmd-status-pill>
              </p>
            </div>
            <div class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <p class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Google Drive
              </p>
              <p class="mt-1 text-sm font-extrabold text-[var(--text-primary)]">
                <lmd-status-pill [tone]="driveStatus().tone">{{ driveStatus().label }}</lmd-status-pill>
              </p>
            </div>
            <div class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <p class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Último Sync YouTube
              </p>
              <p class="tabular-nums mt-1 text-sm font-bold text-[var(--text-primary)]">
                {{ formatTimestamp(health()?.last_youtube_sync_at) }}
              </p>
            </div>
            <div class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <p class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Último Rebuild Cache
              </p>
              <p class="tabular-nums mt-1 text-sm font-bold text-[var(--text-primary)]">
                {{ formatTimestamp(health()?.last_cache_rebuild_at) }}
              </p>
            </div>
          </div>
        </section>
      </lmd-state-view>
    </div>
  `,
})
export class AdminDashboardComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);

  readonly viewState = signal<ViewState>('loading');
  readonly overview = signal<AdminAnalyticsOverview | null>(null);
  readonly health = signal<AdminSystemHealth | null>(null);
  private readonly analyticsFailed = signal(false);

  readonly ga4Degraded = computed(() => {
    if (this.analyticsFailed()) {
      return true;
    }
    const data = this.overview();
    return data !== null && !data.ga4_available;
  });

  readonly topContents = computed(() => (this.overview()?.top_contents ?? []).slice(0, 5));
  readonly trafficSources = computed(() => this.overview()?.traffic_sources ?? []);

  readonly formattedVisitors30d = computed(() => {
    const val = this.overview()?.visitors_30d;
    if (val === null || val === undefined || !Number.isFinite(val)) {
      return '—';
    }
    if (this.ga4Degraded() && val === 0) {
      return '—';
    }
    return this.formatNumber(val);
  });

  readonly formattedRealtimeUsers = computed(() => {
    const val = this.overview()?.realtime_users;
    return val === null || val === undefined ? '—' : this.formatNumber(val);
  });

  readonly formattedTotalCatalog = computed(() => {
    const data = this.overview();
    if (!data) {
      return '—';
    }
    const bundles = Number.isFinite(data.total_bundles) ? data.total_bundles : 0;
    const articles = Number.isFinite(data.total_articles) ? data.total_articles : 0;
    return this.formatNumber(bundles + articles);
  });

  readonly catalogBreakdown = computed(() => {
    const data = this.overview();
    if (!data) {
      return 'Aguardando leitura';
    }
    const bundles = Number.isFinite(data.total_bundles) ? data.total_bundles : 0;
    const articles = Number.isFinite(data.total_articles) ? data.total_articles : 0;
    return `${bundles} materiais · ${articles} artigos`;
  });

  readonly firestoreStatus = computed((): { tone: 'success' | 'warning' | 'neutral'; label: string } => {
    const current = this.health();
    if (!current) {
      return { tone: 'neutral', label: 'Sem leitura' };
    }
    return current.firestore_ok
      ? { tone: 'success', label: 'Funcionando' }
      : { tone: 'warning', label: 'Degradado' };
  });

  readonly driveStatus = computed((): { tone: 'success' | 'danger' | 'neutral'; label: string } => {
    const current = this.health();
    if (!current) {
      return { tone: 'neutral', label: 'Sem leitura' };
    }
    return current.drive_ok
      ? { tone: 'success', label: 'Funcionando' }
      : { tone: 'danger', label: 'Indisponível' };
  });

  readonly formattedBasesReached = computed(() => {
    const data = this.overview();
    if (!data) {
      return '—';
    }
    const count = Number.isFinite(data.bases_reached) ? data.bases_reached : 0;
    return this.formatNumber(count);
  });

  ngOnInit(): void {
    this.loadDashboard();
  }

  loadDashboard(): void {
    this.viewState.set('loading');
    this.analyticsFailed.set(false);

    forkJoin({
      analytics: this.adminApi.getAnalyticsOverview().pipe(
        catchError(() => {
          this.analyticsFailed.set(true);
          return of(null);
        }),
      ),
      realtime:
        typeof this.adminApi.getAnalyticsRealtime === 'function'
          ? this.adminApi.getAnalyticsRealtime().pipe(catchError(() => of(null)))
          : of(null),
      topContent:
        typeof this.adminApi.getAnalyticsTopContent === 'function'
          ? this.adminApi.getAnalyticsTopContent().pipe(catchError(() => of(null)))
          : of(null),
      trafficSources:
        typeof this.adminApi.getAnalyticsTrafficSources === 'function'
          ? this.adminApi.getAnalyticsTrafficSources().pipe(catchError(() => of(null)))
          : of(null),
      health: this.adminApi.getSystemHealth().pipe(catchError(() => of(null))),
    }).subscribe(({ analytics, realtime, topContent, trafficSources, health }) => {
      if (!analytics && !health) {
        this.viewState.set('error');
        return;
      }

      const baseOverview: AdminAnalyticsOverview = analytics ?? {
        visitors_30d: null,
        realtime_users: null,
        total_bundles: 0,
        total_articles: 0,
        bases_reached: 0,
        top_contents: [],
        traffic_sources: [],
        ga4_available: false,
        ga4_status_message: 'Telemetria GA4 indisponível no momento.',
      };

      this.overview.set({
        ...baseOverview,
        realtime_users:
          realtime && !realtime.degraded
            ? realtime.active_users
            : baseOverview.realtime_users,
        top_contents:
          topContent && !topContent.degraded && topContent.items.length > 0
            ? topContent.items
            : baseOverview.top_contents,
        traffic_sources:
          trafficSources && !trafficSources.degraded && trafficSources.items.length > 0
            ? trafficSources.items
            : baseOverview.traffic_sources,
      });
      this.health.set(health);
      this.viewState.set('success');
    });
  }

  formatNumber(value: number): string {
    return PT_NUMBER_FORMAT.format(value);
  }

  sourceWidthPercent(percentage: number | null | undefined, sessions: number): number {
    if (typeof percentage === 'number' && Number.isFinite(percentage)) {
      return Math.min(100, Math.max(4, percentage));
    }
    const maxSessions = Math.max(...this.trafficSources().map((s) => s.sessions), 1);
    return Math.min(100, Math.max(4, Math.round((sessions / maxSessions) * 100)));
  }

  formatTimestamp(iso?: string | null): string {
    if (!iso) {
      return 'Não registrado';
    }
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
      return iso;
    }
    return parsed.toLocaleString('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  }
}
