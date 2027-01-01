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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DEFAULT_VERTICAL, type Vertical } from '../../core/models/vertical.model';
import type { Subscription } from 'rxjs';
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
  LmdSelectComponent,
  type LmdSelectOption,
  PaginationComponent,
  PillButtonComponent,
  SearchBarComponent,
  StateViewComponent,
  ViewState,
} from '../../shared/ui';
import {
  buildQuarterOptions,
  formatBundleDate,
  formatBundleEyebrow,
  getResourceTypeLabel,
  OTHER_RESOURCE_KEY,
  RESOURCE_TYPE_OPTIONS,
  resolveBundleThumbnail,
  resolveResourceTypeKey,
} from './bundle-ui.utils';

const SITE_ORIGIN = 'https://lamed148.com.br';
const PAGE_LIMIT = 12;

@Component({
  selector: 'lmd-bundle-list',
  standalone: true,
  imports: [
    RouterLink,
    BreadcrumbsComponent,
    LmdSelectComponent,
    SearchBarComponent,
    PillButtonComponent,
    StateViewComponent,
    PaginationComponent,
    GoogleDriveImagePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* Card no padrão de Artigos: borda diamante com canto de ação (fallback retangular) */
    .lmd-bundle-card {
      --check: 2.75rem;
      --gap: 0.45rem;
      --r: calc(var(--check) / 2 + var(--gap));
      --c: calc(var(--r) * 1.41421356);

      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border-radius: 1rem;
      border: 1px solid var(--border-subtle);
      background-color: var(--bg-surface);
      padding: 1.25rem;
      transition:
        border-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-bundle-card-action {
      position: absolute;
      top: 0.75rem;
      right: 0.75rem;
      z-index: 2;
      display: grid;
      place-items: center;
      width: 2.5rem;
      height: 2.5rem;
      border-radius: 9999px;
      border: 1px solid var(--border-subtle);
      background-color: var(--bg-surface-warm);
      color: var(--brand-accent);
      transition:
        background-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        border-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        color 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @supports (border-shape: polygon(0 0, 100% 0, 100% 100%)) {
      .lmd-bundle-card {
        border-radius: 1rem;
        border: 1.5px solid var(--border-strong);
        border-shape: polygon(
          round var(--r),
          0 0,
          calc(100% - var(--c)) 0,
          calc(100% - var(--c) * 2) var(--c),
          calc(100% - var(--c)) calc(var(--c) * 2),
          100% var(--c),
          100% 100%,
          0 100%
        );
      }

      .lmd-bundle-card-action {
        top: 0;
        right: 0;
        width: var(--check);
        height: var(--check);
        transform: translate(calc(50% - var(--c)), calc(var(--c) - 50%));
        background-color: var(--brand-action);
        border-color: var(--brand-action);
        color: var(--text-on-action);
      }
    }

    @media (hover: hover) {
      .lmd-bundle-card:hover {
        border-color: var(--brand-action);
        transform: translateY(-2px);
      }

      .lmd-bundle-card:hover .lmd-bundle-card-action {
        background-color: var(--brand-action);
        border-color: var(--brand-action);
        color: var(--text-on-action);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-bundle-card,
      .lmd-bundle-card-action {
        transition-duration: 0.01ms;
      }

      .lmd-bundle-card:hover {
        transform: none;
      }
    }
  `,
  template: `
    <div class="mx-auto w-full max-w-6xl space-y-10 px-4 py-6 sm:px-6 lg:px-8">
      <lmd-breadcrumbs [items]="breadcrumbs" [currentPath]="basePath + '/materiais-extras'" />

      <!-- 1. Cabeçalho editorial centralizado (mesmo padrão de Artigos) -->
      <header class="mx-auto max-w-2xl space-y-3 text-center">
        <h1 class="font-serif font-extrabold tracking-[-0.02em] text-[var(--text-primary)] [text-wrap:balance]">
          Materiais Extras &amp; Kits da Aula
        </h1>
        <p class="mx-auto max-w-[56ch] text-base leading-relaxed text-[var(--text-body)] [text-wrap:pretty] sm:text-lg">
          Acesse slides, esboços em PDF, infográficos, mapas mentais, guias e áudios de estudo
          organizados por trimestre para fortalecer o ensino bíblico.
        </p>
      </header>

      <!-- 2. Kit da semana em destaque (split: capa à esquerda, texto/CTA à direita) -->
      @if (latestBundle(); as latest) {
        <section aria-labelledby="featured-bundle-heading" class="space-y-4">
          <div class="flex items-center justify-between gap-4">
            <h2
              id="featured-bundle-heading"
              class="font-serif text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl"
            >
              Kit da semana em destaque
            </h2>
            <span
              class="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]"
            >
              Novidade
            </span>
          </div>

          <article
            data-featured-bundle
            class="grid grid-cols-1 items-center gap-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-[var(--text-body)] sm:p-6 lg:grid-cols-12 lg:gap-8"
          >
            @if (resolveThumb(latest); as heroThumb) {
              <a
                [routerLink]="[basePath + '/bundle', latest.id]"
                class="relative block overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] lg:col-span-7"
              >
                <img
                  [src]="heroThumb"
                  [alt]="'Capa do kit ' + latest.title"
                  fetchpriority="high"
                  decoding="async"
                  class="aspect-video w-full object-cover"
                />
                <span
                  aria-hidden="true"
                  class="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-[var(--border-strong)]"
                ></span>
                @if (latest.video_id) {
                  <span
                    class="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--brand-accent)]"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <polygon points="6 4 20 12 6 20 6 4" />
                    </svg>
                    Vídeo da lição
                  </span>
                }
              </a>
            }

            <div class="min-w-0 space-y-4 lg:col-span-5">
              <h3
                class="font-serif text-2xl font-extrabold leading-snug text-[var(--text-primary)] [text-wrap:balance] sm:text-3xl"
              >
                <a
                  [routerLink]="[basePath + '/bundle', latest.id]"
                  class="text-[var(--text-primary)] underline-offset-4 hover:underline"
                >
                  {{ latest.title }}
                </a>
              </h3>

              <p
                class="reading-measure line-clamp-3 text-sm leading-relaxed text-[var(--text-body)] sm:text-base"
              >
                {{ summarizeDescription(latest.description) }}
              </p>

              @if (featuredContent().length > 0) {
                <section aria-labelledby="featured-bundle-content-heading" class="space-y-3 pt-2">
                  <h4
                    id="featured-bundle-content-heading"
                    class="text-sm font-extrabold text-[var(--text-primary)]"
                  >
                    Conteúdo Deste Estudo
                  </h4>
                  <ul class="flex flex-wrap gap-2 text-sm font-bold">
                    @for (chip of featuredContent(); track chip.key) {
                      <li
                        class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-transparent px-3 py-1 tabular-nums text-[var(--text-primary)] [&>svg]:text-[var(--brand-accent)]"
                      >
                        @switch (chip.key) {
                          @case ('video') {
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <polygon points="6 4 20 12 6 20 6 4" />
                            </svg>
                          }
                          @case ('audio') {
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                              <path d="M9 18V5l12-2v13" />
                              <circle cx="6" cy="18" r="3" />
                              <circle cx="18" cy="16" r="3" />
                            </svg>
                          }
                          @default {
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                              <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
                              <polyline points="14 3 14 9 20 9" />
                            </svg>
                          }
                        }
                        {{ chip.label }} <span aria-hidden="true">×</span>{{ chip.count }}
                      </li>
                    }
                  </ul>
                </section>
              }

              <div class="flex flex-wrap items-center gap-3 pt-1">
                <a
                  [routerLink]="[basePath + '/bundle', latest.id]"
                  class="inline-flex min-h-[44px] items-center gap-1.5 rounded-sm text-sm font-extrabold text-[var(--brand-accent)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]"
                >
                  Abrir Kit da Aula
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="m13 6 6 6-6 6" />
                  </svg>
                </a>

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
            </div>
          </article>
        </section>
      }

      <!-- 3. Busca & filtros (faixa com hairlines, sem caixa) -->
      <section
        aria-label="Filtros da biblioteca de materiais"
        class="space-y-4 border-y border-[var(--border-subtle)] py-5"
      >
        <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <lmd-search-bar
            label="Buscar kits e lições"
            placeholder="Buscar por título ou tema..."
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
            <lmd-select
              controlId="bundle-quarter-filter"
              data-filter="quarter"
              label="Trimestre"
              placeholder="Todos os trimestres"
              [options]="quarterSelectOptions()"
              [value]="selectedQuarterKey()"
              (valueChange)="onQuarterSelect($event)"
            />
          </div>
        </div>

        <div class="space-y-2">
          <p class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Tipo de recurso
          </p>
          <div
            class="flex snap-x snap-proximity gap-2 overflow-x-auto pb-1 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none]"
            role="group"
            aria-label="Filtrar por tipo de recurso"
          >
            <button
              type="button"
              data-resource-type="all"
              [attr.aria-pressed]="selectedResourceType() === '' ? 'true' : 'false'"
              (click)="selectResourceType('')"
              class="inline-flex min-h-[44px] shrink-0 snap-start items-center rounded-[var(--pill-radius)] border px-4 text-sm font-bold transition-colors motion-reduce:transition-none"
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
                class="inline-flex min-h-[44px] shrink-0 snap-start items-center rounded-[var(--pill-radius)] border px-4 text-sm font-bold transition-colors motion-reduce:transition-none"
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

      <!-- 4. Cabeçalho do acervo + contagem -->
      <section aria-label="Acervo de kits de aula" class="space-y-6">
        <div class="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <h2 class="font-serif text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">
            {{ hasActiveFilters() ? 'Resultados encontrados' : 'Mais kits' }}
          </h2>
          @if (totalCount() !== null) {
            <p class="tabular-nums text-sm font-bold text-[var(--text-muted)]" aria-live="polite">
              {{ totalCount() }} kits disponíveis
            </p>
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
          <div
            class="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
            data-bundles-grid
            [class.lmd-refreshing]="loading() && bundles().length > 0"
            [attr.aria-busy]="loading() ? 'true' : null"
          >
            @for (bundle of gridBundles(); track bundle.id) {
              <article class="lmd-bundle-card group h-full" data-bundle-card>
                <a
                  [routerLink]="[basePath + '/bundle', bundle.id]"
                  (click)="morphingId.set(bundle.id)"
                  [attr.aria-label]="'Abrir kit: ' + bundle.title"
                  class="lmd-bundle-card-action"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="7" y1="17" x2="17" y2="7" />
                    <polyline points="7 7 17 7 17 17" />
                  </svg>
                </a>

                <div class="space-y-3">
                  <div class="pr-14">
                    <p class="text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                      {{ formatEyebrow(bundle) }}
                    </p>
                    <h3
                      class="mt-1 font-serif text-lg font-extrabold leading-snug text-[var(--text-primary)]"
                      [style.view-transition-name]="morphingId() === bundle.id ? 'lmd-item-title' : null"
                    >
                      <a
                        [routerLink]="[basePath + '/bundle', bundle.id]"
                        (click)="morphingId.set(bundle.id)"
                        class="transition-colors group-hover:text-[var(--brand-accent)]"
                      >
                        {{ bundle.title }}
                      </a>
                    </h3>
                  </div>

                  @if (bundle.thumbnail_url | googleDriveImage; as cardThumb) {
                    <a
                      [routerLink]="[basePath + '/bundle', bundle.id]"
                      (click)="morphingId.set(bundle.id)"
                      class="block aspect-[16/9] w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]"
                    >
                      <img
                        [src]="cardThumb"
                        [alt]="'Capa do material ' + bundle.title"
                        loading="lazy"
                        decoding="async"
                        class="h-full w-full object-cover"
                      />
                    </a>
                  }

                  <p class="line-clamp-3 text-sm leading-relaxed text-[var(--text-body)]">
                    {{ summarizeDescription(bundle.description) }}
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

                <div
                  class="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 text-xs text-[var(--text-muted)]"
                >
                  <span class="tabular-nums font-bold text-[var(--text-primary)]">
                    {{ bundle.resource_types.length }}
                    {{ bundle.resource_types.length === 1 ? 'recurso' : 'recursos' }}
                  </span>
                  @if (formatDate(bundle.published_at); as dateText) {
                    <time [attr.datetime]="bundle.published_at">{{ dateText }}</time>
                  }
                </div>
              </article>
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
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  readonly vertical: Vertical =
    (this.route?.snapshot?.data?.['vertical'] as Vertical | undefined) ?? DEFAULT_VERTICAL;
  readonly basePath = this.vertical === 'exploradores' ? '/exploradores' : '';
  readonly isExploradores = this.vertical === 'exploradores';
  readonly breadcrumbs: BreadcrumbItem[] = [
    {
      label: this.isExploradores ? 'Exploradores' : 'Início',
      url: this.isExploradores ? '/exploradores' : '/',
    },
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
  readonly selectedLessonKey = signal<string>('');

  readonly loading = signal<boolean>(true);
  readonly viewState = signal<ViewState>('loading');
  readonly morphingId = signal<string | null>(null);
  readonly errorMessage = signal<string>('');

  readonly hasActiveFilters = computed(
    () =>
      Boolean(this.searchQuery()) ||
      Boolean(this.selectedQuarterKey()) ||
      Boolean(this.selectedResourceType()) ||
      Boolean(this.selectedLessonKey()),
  );

  // Como em Artigos: o destaque não se repete no grid na primeira página sem filtros.
  readonly gridBundles = computed<readonly BundleSummary[]>(() => {
    const list = this.bundles();
    const latest = this.latestBundle();
    if (!latest || this.hasActiveFilters() || this.cursorStack().length > 0) {
      return list;
    }
    return list.filter((item) => item.id !== latest.id);
  });

  // Um chip por tipo com contagem. Sem `resources` (legado), usa `resource_types` com 1 por tipo.
  readonly featuredContent = computed(() => {
    const latest = this.latestBundle();
    if (!latest) {
      return [];
    }
    const resources = latest.resources ?? [];
    const legacy = resources.length === 0;
    const types = legacy
      ? [...new Set(latest.resource_types)]
      : resources.map((resource) => resource.type);
    const counts = new Map<string, number>();
    for (const type of types) {
      const key = resolveResourceTypeKey(type);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts, ([key, count]) => ({
      key,
      count,
      label: key === OTHER_RESOURCE_KEY ? 'Outros' : getResourceTypeLabel(key),
    }));
  });

  readonly quarterOptions = computed(() => buildQuarterOptions(this.bundles()));

  private listSubscription?: Subscription;

  ngOnInit(): void {
    const qp = this.route?.snapshot?.queryParams;
    if (qp && typeof qp['lesson_key'] === 'string' && qp['lesson_key'].trim()) {
      this.selectedLessonKey.set(qp['lesson_key'].trim());
    }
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

  readonly quarterSelectOptions = computed<readonly LmdSelectOption[]>(() => [
    { value: '', label: 'Todos os trimestres' },
    ...this.quarterOptions().map((opt) => ({ value: opt.key, label: opt.label })),
  ]);

  onQuarterSelect(value: string): void {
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
    this.selectedLessonKey.set('');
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
    this.listSubscription?.unsubscribe();
    this.loading.set(true);
    if (this.bundles().length === 0) {
      this.viewState.set('loading');
    }
    this.errorMessage.set('');

    const params = this.buildListParams();
    this.listSubscription = this.bundleService
      .list(params)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const items = response.items ?? [];
          this.bundles.set(items);
          this.nextCursor.set(response.next_cursor ?? null);
          this.totalCount.set(typeof response.total === 'number' ? response.total : null);
          this.loading.set(false);
          this.viewState.set(items.length === 0 ? 'empty' : 'success');
          this.updateSeo(items);
        },
        error: () => {
          this.loading.set(false);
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

  summarizeDescription(raw: string | null | undefined): string {
    if (!raw) {
      return '';
    }
    const cleaned = raw
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length <= 200) {
      return cleaned;
    }
    return `${cleaned.slice(0, 197).trimEnd()}…`;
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
      .getLatest(this.vertical)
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
      lesson_key: this.selectedLessonKey() || undefined,
      vertical: this.vertical,
    };
  }

  private updateSeo(items: readonly BundleSummary[]): void {
    const brandSuffix = this.isExploradores ? 'Lamed Exploradores' : 'Lamed';
    const listPath = `${this.basePath}/materiais-extras`;
    const collectionSchema: JsonLdPayload = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `Materiais Extras & Kits da Aula — ${brandSuffix}`,
      description:
        'Biblioteca completa de kits da Escola Sabatina com slides, PDFs, infográficos, mapas mentais, guias e áudios de estudo.',
      url: `${SITE_ORIGIN}${listPath}`,
      inLanguage: 'pt-BR',
    };

    const itemListSchema: JsonLdPayload = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${SITE_ORIGIN}${this.basePath}/bundle/${encodeURIComponent(item.id)}`,
        name: item.title,
      })),
    };

    this.seoService.update({
      title: `Materiais Extras & Kits da Aula — ${brandSuffix}`,
      description:
        'Acesse slides, PDFs, infográficos, mapas mentais, guias e podcasts de estudo da Escola Sabatina.',
      path: listPath,
      type: 'website',
      jsonLd: [collectionSchema, itemListSchema],
    });
  }
}
