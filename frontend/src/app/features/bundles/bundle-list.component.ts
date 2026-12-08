import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { JsonLdPayload, SeoService } from '../../core/seo/seo.service';
import {
  BundleDetail,
  BundleListParams,
  BundleService,
  BundleSummary,
} from '../../core/services/bundle.service';
import { GoogleDriveImagePipe } from '../../shared/pipes/google-drive-image.pipe';
import {
  BreadcrumbItem,
  BreadcrumbsComponent,
  NotchedCardComponent,
  PaginationComponent,
  PillButtonComponent,
  SculptHeroComponent,
  SearchBarComponent,
  StateViewComponent,
  ViewState,
} from '../../shared/ui';
import {
  buildQuarterOptions,
  formatBundleDate,
  formatBundleEyebrow,
  getResourceTypeLabel,
  RESOURCE_TYPE_OPTIONS,
  resolveBundleThumbnail,
} from './bundle-ui.utils';

const SITE_ORIGIN = 'https://lamed148.com.br';
const PAGE_LIMIT = 12;

@Component({
  selector: 'lmd-bundle-list',
  standalone: true,
  imports: [
    BreadcrumbsComponent,
    SculptHeroComponent,
    NotchedCardComponent,
    SearchBarComponent,
    PillButtonComponent,
    StateViewComponent,
    PaginationComponent,
    GoogleDriveImagePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto w-full max-w-6xl space-y-8 px-4 py-6 sm:px-6 lg:px-8">
      <lmd-breadcrumbs [items]="breadcrumbs" currentPath="/materiais-extras" />

      <header class="space-y-3">
        <p class="text-xs font-extrabold uppercase tracking-widest text-[var(--brand-accent)]">
          Biblioteca da Escola Sabatina
        </p>
        <h1 class="text-balance font-extrabold tracking-tight text-[var(--text-primary)]">
          Materiais Extras &amp; Kits da Aula
        </h1>
        <p class="reading-measure text-base leading-relaxed text-[var(--text-body)] sm:text-lg">
          Acesse slides, esboços em PDF, infográficos, mapas mentais, guias e áudios de estudo
          organizados por trimestre para fortalecer o ensino bíblico.
        </p>
      </header>

      @if (latestBundle(); as latest) {
        <lmd-sculpt-hero
          variant="sculpt"
          [headingLevel]="2"
          [title]="latest.title"
          [subtitle]="latest.description"
        >
          <div sculpt-badge class="flex flex-wrap items-center gap-2">
            <span
              class="inline-flex items-center rounded-full bg-[var(--brand-action)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--text-on-action)]"
            >
              Lição da Semana
            </span>
            <span
              class="tabular-nums rounded-full border border-[var(--border-strong)] px-3 py-1 text-xs font-bold text-[var(--text-on-sculpt)]"
            >
              {{ formatEyebrow(latest) }}
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-3 text-xs opacity-90">
            @if (latest.resource_types.length > 0) {
              <span class="tabular-nums font-bold">
                {{ latest.resource_types.length }} tipos de recurso
              </span>
            }
            @if (formatDate(latest.published_at); as dateText) {
              <span>• {{ dateText }}</span>
            }
          </div>

          <div sculpt-actions class="flex flex-wrap items-center gap-3">
            <lmd-pill-button variant="amber" [routerLink]="['/bundle', latest.id]">
              Abrir Kit da Aula
            </lmd-pill-button>

            @if (latest.zip_url) {
              <lmd-pill-button
                variant="dark"
                [href]="latest.zip_url"
                target="_blank"
                ariaLabel="Baixar Tudo (.ZIP) do kit da semana"
              >
                Baixar Tudo (.ZIP)
              </lmd-pill-button>
            }
          </div>

          @if (resolveThumb(latest); as heroThumb) {
            <div
              sculpt-media
              class="overflow-hidden rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <img
                [src]="heroThumb"
                [alt]="'Capa do kit ' + latest.title"
                loading="eager"
                decoding="async"
                class="aspect-video w-full object-cover"
              />
            </div>
          }
        </lmd-sculpt-hero>
      }

      <section
        aria-label="Filtros da biblioteca de materiais"
        class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6"
      >
        <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <lmd-search-bar
            label="Buscar kits e lições"
            placeholder="Buscar por título, tema ou código da lição..."
            [value]="searchQuery()"
            (searchChange)="onSearchChange($event)"
            (submitted)="onSearchChange($event)"
          />

          <div class="flex flex-col gap-1.5">
            <label
              for="bundle-quarter-filter"
              class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Trimestre
            </label>
            <select
              id="bundle-quarter-filter"
              data-filter="quarter"
              [value]="selectedQuarterKey()"
              (change)="onQuarterSelect($event)"
              class="min-h-[48px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)]"
            >
              <option value="">Todos os trimestres</option>
              @for (option of quarterOptions(); track option.key) {
                <option [value]="option.key">{{ option.label }}</option>
              }
            </select>
          </div>
        </div>

        <div class="space-y-2">
          <p class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Tipo de recurso
          </p>
          <div class="flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo de recurso">
            <button
              type="button"
              data-resource-type="all"
              [attr.aria-pressed]="selectedResourceType() === '' ? 'true' : 'false'"
              (click)="selectResourceType('')"
              class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border px-4 text-sm font-bold transition-colors"
              [class.bg-[var(--brand-action)]]="selectedResourceType() === ''"
              [class.text-[var(--text-on-action)]]="selectedResourceType() === ''"
              [class.border-transparent]="selectedResourceType() === ''"
              [class.bg-[var(--bg-surface)]]="selectedResourceType() !== ''"
              [class.text-[var(--text-primary)]]="selectedResourceType() !== ''"
              [class.border-[var(--border-strong)]]="selectedResourceType() !== ''"
            >
              Todos
            </button>

            @for (typeOption of resourceTypeOptions; track typeOption.value) {
              <button
                type="button"
                [attr.data-resource-type]="typeOption.value"
                [attr.aria-pressed]="selectedResourceType() === typeOption.value ? 'true' : 'false'"
                (click)="selectResourceType(typeOption.value)"
                class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border px-4 text-sm font-bold transition-colors"
                [class.bg-[var(--brand-action)]]="selectedResourceType() === typeOption.value"
                [class.text-[var(--text-on-action)]]="selectedResourceType() === typeOption.value"
                [class.border-transparent]="selectedResourceType() === typeOption.value"
                [class.bg-[var(--bg-surface)]]="selectedResourceType() !== typeOption.value"
                [class.text-[var(--text-primary)]]="selectedResourceType() !== typeOption.value"
                [class.border-[var(--border-strong)]]="selectedResourceType() !== typeOption.value"
              >
                {{ typeOption.label }}
              </button>
            }
          </div>
        </div>
      </section>

      <section aria-label="Acervo de kits de aula" class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-xl font-extrabold text-[var(--text-primary)]">Acervo de Kits</h2>
          @if (totalCount() !== null) {
            <span class="tabular-nums text-sm font-bold text-[var(--text-muted)]">
              {{ totalCount() }} kits disponíveis
            </span>
          }
        </div>

        <lmd-state-view
          [state]="viewState()"
          skeletonVariant="card"
          [skeletonCount]="6"
          emptyTitle="Nenhum kit encontrado"
          emptyDescription="Tente ajustar o trimestre, tipo de recurso ou termo de busca para ver outros materiais."
          emptyActionLabel="Limpar filtros"
          errorTitle="Erro ao carregar materiais extras"
          [errorDetail]="errorMessage()"
          (emptyAction)="clearFilters()"
          (retry)="loadBundles()"
        >
          <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            @for (bundle of bundles(); track bundle.id) {
              <lmd-notched-card
                variant="surface"
                [title]="bundle.title"
                [eyebrow]="formatEyebrow(bundle)"
                [actionRouterLink]="['/bundle', bundle.id]"
                [actionLabel]="'Abrir kit ' + bundle.title"
              >
                <div class="space-y-3">
                  @if (bundle.thumbnail_url | googleDriveImage; as cardThumb) {
                    <div
                      class="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]"
                    >
                      <img
                        [src]="cardThumb"
                        [alt]="'Capa do material ' + bundle.title"
                        loading="lazy"
                        decoding="async"
                        class="aspect-video w-full object-cover"
                      />
                    </div>
                  }

                  <p class="line-clamp-3 text-sm leading-relaxed text-[var(--text-body)]">
                    {{ bundle.description }}
                  </p>

                  @if (bundle.resource_types.length > 0) {
                    <ul class="flex flex-wrap gap-1.5" aria-label="Tipos de recursos incluídos">
                      @for (rType of bundle.resource_types; track rType) {
                        <li
                          class="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-primary)]"
                        >
                          {{ getTypeLabel(rType) }}
                        </li>
                      }
                    </ul>
                  }
                </div>

                <div card-footer class="flex flex-wrap items-center justify-between gap-2">
                  <span class="tabular-nums font-bold text-[var(--text-primary)]">
                    {{ bundle.resource_types.length }}
                    {{ bundle.resource_types.length === 1 ? 'recurso' : 'recursos' }}
                  </span>
                  @if (formatDate(bundle.published_at); as dateText) {
                    <span class="text-[var(--text-muted)]">{{ dateText }}</span>
                  }
                </div>
              </lmd-notched-card>
            }
          </div>

          @if (cursorStack().length > 0 || nextCursor()) {
            <lmd-pagination
              label="Navegação dos materiais extras"
              [hasPrevious]="cursorStack().length > 0"
              [hasNext]="!!nextCursor()"
              [loading]="viewState() === 'loading'"
              [pageInfo]="'Página ' + (cursorStack().length + 1)"
              (previous)="goPreviousPage()"
              (next)="goNextPage()"
            />
          }
        </lmd-state-view>
      </section>
    </div>
  `,
})
export class BundleListComponent implements OnInit {
  private readonly bundleService = inject(BundleService);
  private readonly seoService = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly breadcrumbs: BreadcrumbItem[] = [
    { label: 'Início', url: '/' },
    { label: 'Materiais Extras' },
  ];
  readonly resourceTypeOptions = RESOURCE_TYPE_OPTIONS;

  readonly latestBundle = signal<BundleDetail | null>(null);
  readonly bundles = signal<readonly BundleSummary[]>([]);
  readonly totalCount = signal<number | null>(null);
  readonly nextCursor = signal<string | null>(null);
  readonly cursorStack = signal<readonly (string | undefined)[]>([]);
  readonly currentCursor = signal<string | undefined>(undefined);

  readonly searchQuery = signal<string>('');
  readonly selectedQuarterKey = signal<string>('');
  readonly selectedResourceType = signal<string>('');

  readonly viewState = signal<ViewState>('loading');
  readonly errorMessage = signal<string>('');

  readonly quarterOptions = computed(() => buildQuarterOptions(this.bundles()));

  ngOnInit(): void {
    this.updateSeo([]);
    this.loadLatest();
    this.loadBundles();
  }

  onSearchChange(query: string): void {
    const normalized = query.trim();
    if (normalized === this.searchQuery()) {
      return;
    }
    this.searchQuery.set(normalized);
    this.resetPaginationAndLoad();
  }

  onQuarterSelect(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.selectedQuarterKey.set(value);
    this.resetPaginationAndLoad();
  }

  selectResourceType(type: string): void {
    if (this.selectedResourceType() === type) {
      return;
    }
    this.selectedResourceType.set(type);
    this.resetPaginationAndLoad();
  }

  clearFilters(): void {
    this.searchQuery.set('');
    this.selectedQuarterKey.set('');
    this.selectedResourceType.set('');
    this.resetPaginationAndLoad();
  }

  goNextPage(): void {
    const next = this.nextCursor();
    if (!next) {
      return;
    }
    this.cursorStack.update((stack) => [...stack, this.currentCursor()]);
    this.currentCursor.set(next);
    this.loadBundles();
  }

  goPreviousPage(): void {
    const stack = this.cursorStack();
    if (stack.length === 0) {
      return;
    }
    const previousCursor = stack[stack.length - 1];
    this.cursorStack.set(stack.slice(0, -1));
    this.currentCursor.set(previousCursor);
    this.loadBundles();
  }

  loadBundles(): void {
    this.viewState.set('loading');
    this.errorMessage.set('');

    const params = this.buildListParams();
    this.bundleService
      .list(params)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const items = response.items ?? [];
          this.bundles.set(items);
          this.nextCursor.set(response.next_cursor ?? null);
          this.totalCount.set(typeof response.total === 'number' ? response.total : null);
          this.viewState.set(items.length === 0 ? 'empty' : 'success');
          this.updateSeo(items);
        },
        error: () => {
          this.errorMessage.set(
            'Não foi possível carregar os kits da Escola Sabatina no momento.',
          );
          this.viewState.set('error');
        },
      });
  }

  formatEyebrow(bundle: BundleSummary): string {
    return formatBundleEyebrow(bundle);
  }

  formatDate(isoDate: string): string {
    return formatBundleDate(isoDate);
  }

  getTypeLabel(type: string): string {
    return getResourceTypeLabel(type);
  }

  resolveThumb(bundle: BundleDetail): string {
    return resolveBundleThumbnail(bundle.thumbnail_url, bundle.video_id);
  }

  private loadLatest(): void {
    this.bundleService
      .getLatest()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (latest) => {
          this.latestBundle.set(latest);
        },
        error: () => {
          this.latestBundle.set(null);
        },
      });
  }

  private resetPaginationAndLoad(): void {
    this.cursorStack.set([]);
    this.currentCursor.set(undefined);
    this.loadBundles();
  }

  private buildListParams(): BundleListParams {
    const quarterRaw = this.selectedQuarterKey();
    let year: number | undefined;
    let quarter: number | undefined;

    if (quarterRaw) {
      const [yStr, qStr] = quarterRaw.split('-');
      const parsedYear = Number(yStr);
      const parsedQuarter = Number(qStr);
      if (Number.isInteger(parsedYear) && Number.isInteger(parsedQuarter)) {
        year = parsedYear;
        quarter = parsedQuarter;
      }
    }

    return {
      limit: PAGE_LIMIT,
      start_after_id: this.currentCursor(),
      q: this.searchQuery() || undefined,
      year,
      quarter,
      resource_type: this.selectedResourceType() || undefined,
    };
  }

  private updateSeo(items: readonly BundleSummary[]): void {
    const collectionSchema: JsonLdPayload = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Materiais Extras & Kits da Aula — Lamed',
      description:
        'Biblioteca completa de kits da Escola Sabatina com slides, PDFs, infográficos, mapas mentais, guias e áudios de estudo.',
      url: `${SITE_ORIGIN}/materiais-extras`,
      inLanguage: 'pt-BR',
    };

    const itemListSchema: JsonLdPayload = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${SITE_ORIGIN}/bundle/${encodeURIComponent(item.id)}`,
        name: item.title,
      })),
    };

    this.seoService.update({
      title: 'Materiais Extras & Kits da Aula — Lamed',
      description:
        'Acesse slides, PDFs, infográficos, mapas mentais, guias e podcasts de estudo da Escola Sabatina.',
      path: '/materiais-extras',
      type: 'website',
      jsonLd: [collectionSchema, itemListSchema],
    });
  }
}
