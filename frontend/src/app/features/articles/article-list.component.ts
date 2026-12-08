import { HttpErrorResponse } from '@angular/common/http';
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
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { SeoService } from '../../core/seo/seo.service';
import {
  ArticlePillar,
  ArticleService,
  ArticleSummary,
} from '../../core/services/article.service';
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
  ARTICLE_PILLARS,
  calculateReadingTimeMinutes,
  formatArticleDate,
  getPillarLabel,
} from './article-content.utils';

const PAGE_LIMIT = 12;
const SITE_ORIGIN = 'https://lamed148.com.br';
const DEFAULT_AUTHORS = ['Maria Izabela', 'Lamed'] as const;
const DEFAULT_BOOKS = [
  'Gênesis',
  'Êxodo',
  'Salmos',
  'Isaías',
  'Daniel',
  'Mateus',
  'Marcos',
  'João',
  'Romanos',
  'Hebreus',
  'Apocalipse',
] as const;

@Component({
  selector: 'lmd-article-list',
  standalone: true,
  imports: [
    BreadcrumbsComponent,
    SculptHeroComponent,
    SearchBarComponent,
    PillButtonComponent,
    NotchedCardComponent,
    StateViewComponent,
    PaginationComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 lg:px-8">
      <lmd-breadcrumbs [items]="breadcrumbs" currentPath="/artigos" />

      <lmd-sculpt-hero
        title="Artigos Teológicos"
        subtitle="Estudos bíblicos aprofundados em exegese, Escola Sabatina, teologia sistemática e vida cristã."
        variant="sculpt"
      >
        <span
          sculpt-badge
          class="inline-flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]"
        >
          Acervo Editorial Lamed
        </span>

        <div class="pt-2">
          <lmd-search-bar
            syncQueryParam="q"
            label="Buscar artigos teológicos"
            placeholder="Buscar por tema, versículo, autor ou palavra-chave..."
            [debounceMs]="250"
            [value]="searchQuery()"
            (searchChange)="onSearchChange($event)"
            (submitted)="onSearchSubmit($event)"
          />
        </div>

        @if (featuredArticle(); as featured) {
          <div
            sculpt-media
            class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-[var(--text-body)] shadow-[var(--shadow-card)]"
          >
            <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
              Destaque recente · {{ pillarLabel(featured.pillar) }}
            </p>
            <h2 class="mt-2 text-xl font-extrabold leading-snug text-[var(--text-primary)]">
              {{ featured.title }}
            </h2>
            <p class="mt-2 line-clamp-3 text-sm leading-relaxed text-[var(--text-body)]">
              {{ featured.summary }}
            </p>
            <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span class="tabular-nums text-xs font-medium text-[var(--text-muted)]">
                {{ featured.author }} · {{ readingTime(featured) }} min de leitura
              </span>
              <lmd-pill-button
                [routerLink]="['/article', featured.slug || featured.id]"
                variant="amber"
                size="sm"
              >
                Ler destaque
              </lmd-pill-button>
            </div>
          </div>
        }
      </lmd-sculpt-hero>

      <section aria-label="Filtros do acervo" class="space-y-4">
        <div
          role="group"
          aria-label="Filtrar por pilar editorial"
          class="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            data-pillar="all"
            [attr.aria-pressed]="selectedPillar() === null"
            (click)="selectPillar(null)"
            class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border px-4 text-sm font-bold transition-colors"
            [class.bg-[var(--brand-action)]]="selectedPillar() === null"
            [class.text-[var(--text-on-action)]]="selectedPillar() === null"
            [class.border-[var(--brand-action)]]="selectedPillar() === null"
            [class.bg-[var(--bg-surface)]]="selectedPillar() !== null"
            [class.text-[var(--text-primary)]]="selectedPillar() !== null"
            [class.border-[var(--border-strong)]]="selectedPillar() !== null"
          >
            Todos os pilares
          </button>

          @for (pillar of pillars; track pillar.id) {
            <button
              type="button"
              [attr.data-pillar]="pillar.id"
              [attr.aria-pressed]="selectedPillar() === pillar.id"
              (click)="selectPillar(pillar.id)"
              class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border px-4 text-sm font-bold transition-colors"
              [class.bg-[var(--brand-action)]]="selectedPillar() === pillar.id"
              [class.text-[var(--text-on-action)]]="selectedPillar() === pillar.id"
              [class.border-[var(--brand-action)]]="selectedPillar() === pillar.id"
              [class.bg-[var(--bg-surface)]]="selectedPillar() !== pillar.id"
              [class.text-[var(--text-primary)]]="selectedPillar() !== pillar.id"
              [class.border-[var(--border-strong)]]="selectedPillar() !== pillar.id"
            >
              {{ pillar.label }}
            </button>
          }
        </div>

        <div
          class="grid grid-cols-1 gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label
              for="filter-author"
              class="mb-1 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Autor
            </label>
            <select
              id="filter-author"
              data-filter="author"
              [value]="selectedAuthor() ?? ''"
              (change)="onAuthorChange($event)"
              class="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm font-medium text-[var(--text-primary)]"
            >
              <option value="">Todos os autores</option>
              @for (author of authorOptions(); track author) {
                <option [value]="author">{{ author }}</option>
              }
            </select>
          </div>

          <div>
            <label
              for="filter-book"
              class="mb-1 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Livro Bíblico
            </label>
            <select
              id="filter-book"
              data-filter="book"
              [value]="selectedBook() ?? ''"
              (change)="onBookChange($event)"
              class="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm font-medium text-[var(--text-primary)]"
            >
              <option value="">Todos os livros</option>
              @for (book of bookOptions(); track book) {
                <option [value]="book">{{ book }}</option>
              }
            </select>
          </div>

          <div>
            <label
              for="filter-series"
              class="mb-1 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Série de Estudos
            </label>
            <select
              id="filter-series"
              data-filter="series"
              [value]="selectedSeries() ?? ''"
              (change)="onSeriesChange($event)"
              class="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm font-medium text-[var(--text-primary)]"
            >
              <option value="">Todas as séries</option>
              @for (series of seriesOptions(); track series) {
                <option [value]="series">{{ series }}</option>
              }
            </select>
          </div>

          <div class="flex items-end justify-between gap-2">
            <p class="tabular-nums text-sm font-semibold text-[var(--text-muted)]" aria-live="polite">
              @if (totalCount() !== null) {
                {{ totalCount() }} artigo(s)
              } @else {
                {{ articles().length }} exibido(s)
              }
            </p>

            @if (hasActiveFilters()) {
              <button
                type="button"
                data-clear-filters
                (click)="clearAllFilters()"
                class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                Limpar filtros
              </button>
            }
          </div>
        </div>
      </section>

      <lmd-state-view
        [state]="viewState()"
        skeletonVariant="card"
        [skeletonCount]="6"
        emptyTitle="Nenhum artigo encontrado"
        [emptyDescription]="emptyDescription()"
        [emptyActionLabel]="hasActiveFilters() ? 'Limpar filtros' : null"
        errorTitle="Não foi possível carregar os artigos"
        [errorDetail]="errorDetail()"
        [errorCode]="errorCode()"
        (emptyAction)="clearAllFilters()"
        (retry)="retryLoad()"
      >
        <div
          class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
          data-articles-grid
        >
          @for (article of articles(); track article.id) {
            <lmd-notched-card
              variant="surface"
              [eyebrow]="pillarLabel(article.pillar)"
              [title]="article.title"
              [actionRouterLink]="['/article', article.slug || article.id]"
              [actionLabel]="'Ler artigo: ' + article.title"
            >
              <p class="line-clamp-3 text-[var(--text-body)]">
                {{ article.summary }}
              </p>

              <div
                card-footer
                class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]"
              >
                <span class="font-bold text-[var(--text-primary)]">{{ article.author }}</span>
                <div class="tabular-nums flex items-center gap-2">
                  <span>{{ readingTime(article) }} min de leitura</span>
                  @if (formatDate(article.published_at); as formattedDate) {
                    <span aria-hidden="true">·</span>
                    <time [attr.datetime]="article.published_at">{{ formattedDate }}</time>
                  }
                </div>
              </div>
            </lmd-notched-card>
          }
        </div>

        @if (hasPrevious() || hasNext()) {
          <lmd-pagination
            label="Paginação de artigos"
            [hasPrevious]="hasPrevious()"
            [hasNext]="hasNext()"
            [loading]="loading()"
            [pageInfo]="pageInfo()"
            (previous)="goToPreviousPage()"
            (next)="goToNextPage()"
          />
        }
      </lmd-state-view>
    </div>
  `,
})
export class ArticleListComponent implements OnInit {
  private readonly articleService = inject(ArticleService);
  private readonly seoService = inject(SeoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly pillars = ARTICLE_PILLARS;
  readonly breadcrumbs: BreadcrumbItem[] = [
    { label: 'Início', url: '/' },
    { label: 'Artigos' },
  ];

  readonly searchQuery = signal<string>('');
  readonly selectedPillar = signal<ArticlePillar | string | null>(null);
  readonly selectedAuthor = signal<string | null>(null);
  readonly selectedBook = signal<string | null>(null);
  readonly selectedSeries = signal<string | null>(null);

  readonly articles = signal<readonly ArticleSummary[]>([]);
  readonly totalCount = signal<number | null>(null);
  readonly nextCursor = signal<string | null>(null);
  readonly cursorStack = signal<readonly (string | undefined)[]>([undefined]);
  readonly pageIndex = signal<number>(0);

  readonly loading = signal<boolean>(true);
  readonly errorCode = signal<number | string | null>(null);
  readonly errorDetail = signal<string>('');

  private readonly discoveredAuthors = signal<readonly string[]>([]);
  private readonly discoveredBooks = signal<readonly string[]>([]);
  private readonly discoveredSeries = signal<readonly string[]>([]);
  private activeLoadSub: Subscription | null = null;

  readonly hasActiveFilters = computed(
    () =>
      Boolean(this.searchQuery().trim()) ||
      Boolean(this.selectedPillar()) ||
      Boolean(this.selectedAuthor()) ||
      Boolean(this.selectedBook()) ||
      Boolean(this.selectedSeries()),
  );

  readonly featuredArticle = computed<ArticleSummary | null>(() => {
    if (this.hasActiveFilters() || this.pageIndex() > 0) {
      return null;
    }
    return this.articles()[0] ?? null;
  });

  readonly viewState = computed<ViewState>(() => {
    if (this.loading() && this.articles().length === 0) {
      return 'loading';
    }
    if (this.errorCode() !== null && this.articles().length === 0) {
      return 'error';
    }
    if (this.articles().length === 0) {
      return 'empty';
    }
    return 'success';
  });

  readonly emptyDescription = computed(() =>
    this.hasActiveFilters()
      ? 'Tente ajustar os filtros ou pesquisar por outro termo bíblico.'
      : 'Novos estudos teológicos serão publicados em breve.',
  );

  readonly hasPrevious = computed(() => this.pageIndex() > 0);
  readonly hasNext = computed(() => Boolean(this.nextCursor()));

  readonly pageInfo = computed(() => {
    const page = this.pageIndex() + 1;
    const total = this.totalCount();
    return total !== null ? `Página ${page} · ${total} artigos` : `Página ${page}`;
  });

  readonly authorOptions = computed(() => {
    const merged = new Set<string>([...DEFAULT_AUTHORS, ...this.discoveredAuthors()]);
    const current = this.selectedAuthor();
    if (current) {
      merged.add(current);
    }
    return Array.from(merged);
  });

  readonly bookOptions = computed(() => {
    const merged = new Set<string>([...DEFAULT_BOOKS, ...this.discoveredBooks()]);
    const current = this.selectedBook();
    if (current) {
      merged.add(current);
    }
    return Array.from(merged);
  });

  readonly seriesOptions = computed(() => {
    const merged = new Set<string>(this.discoveredSeries());
    const current = this.selectedSeries();
    if (current) {
      merged.add(current);
    }
    return Array.from(merged);
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.activeLoadSub?.unsubscribe();
    });
  }

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParams;
    if (typeof qp['q'] === 'string' && qp['q'].trim()) {
      this.searchQuery.set(qp['q'].trim());
    }
    if (typeof qp['pillar'] === 'string' && qp['pillar'].trim()) {
      this.selectedPillar.set(qp['pillar'].trim());
    }
    if (typeof qp['author'] === 'string' && qp['author'].trim()) {
      this.selectedAuthor.set(qp['author'].trim());
    }
    if (typeof qp['book'] === 'string' && qp['book'].trim()) {
      this.selectedBook.set(qp['book'].trim());
    }
    if (typeof qp['series_id'] === 'string' && qp['series_id'].trim()) {
      this.selectedSeries.set(qp['series_id'].trim());
    }

    this.loadPage(0, [undefined]);
  }

  pillarLabel(pillar: string | null | undefined): string {
    return getPillarLabel(pillar);
  }

  readingTime(article: ArticleSummary): number {
    return calculateReadingTimeMinutes(article.summary, article.reading_time_minutes);
  }

  formatDate(isoDate: string | null | undefined): string {
    return formatArticleDate(isoDate);
  }

  onSearchChange(term: string): void {
    const normalized = term.trim();
    if (normalized === this.searchQuery()) {
      return;
    }
    this.searchQuery.set(normalized);
    this.resetAndReload();
  }

  onSearchSubmit(term: string): void {
    const normalized = term.trim();
    if (normalized === this.searchQuery() && this.articles().length > 0) {
      return;
    }
    this.searchQuery.set(normalized);
    this.resetAndReload();
  }

  selectPillar(pillar: ArticlePillar | null): void {
    this.selectedPillar.set(pillar);
    this.syncFilterQueryParams();
    this.resetAndReload();
  }

  onAuthorChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value.trim() || null;
    this.selectedAuthor.set(value);
    this.syncFilterQueryParams();
    this.resetAndReload();
  }

  onBookChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value.trim() || null;
    this.selectedBook.set(value);
    this.syncFilterQueryParams();
    this.resetAndReload();
  }

  onSeriesChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value.trim() || null;
    this.selectedSeries.set(value);
    this.syncFilterQueryParams();
    this.resetAndReload();
  }

  clearAllFilters(): void {
    this.searchQuery.set('');
    this.selectedPillar.set(null);
    this.selectedAuthor.set(null);
    this.selectedBook.set(null);
    this.selectedSeries.set(null);
    void this.router.navigate([], {
      queryParams: {
        q: null,
        pillar: null,
        author: null,
        book: null,
        series_id: null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.resetAndReload();
  }

  goToNextPage(): void {
    const next = this.nextCursor();
    if (!next || this.loading()) {
      return;
    }
    const nextIdx = this.pageIndex() + 1;
    const nextStack = [...this.cursorStack().slice(0, nextIdx), next];
    this.loadPage(nextIdx, nextStack);
  }

  goToPreviousPage(): void {
    if (this.pageIndex() === 0 || this.loading()) {
      return;
    }
    const prevIdx = this.pageIndex() - 1;
    this.loadPage(prevIdx, this.cursorStack());
  }

  retryLoad(): void {
    this.loadPage(this.pageIndex(), this.cursorStack());
  }

  private resetAndReload(): void {
    this.loadPage(0, [undefined]);
  }

  private syncFilterQueryParams(): void {
    void this.router.navigate([], {
      queryParams: {
        pillar: this.selectedPillar() || null,
        author: this.selectedAuthor() || null,
        book: this.selectedBook() || null,
        series_id: this.selectedSeries() || null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private loadPage(targetIndex: number, stack: readonly (string | undefined)[]): void {
    this.activeLoadSub?.unsubscribe();
    this.loading.set(true);
    this.errorCode.set(null);
    this.errorDetail.set('');

    const cursor = stack[targetIndex];
    this.activeLoadSub = this.articleService
      .list({
        limit: PAGE_LIMIT,
        start_after_id: cursor,
        q: this.searchQuery() || undefined,
        pillar: this.selectedPillar() || undefined,
        author: this.selectedAuthor() || undefined,
        book: this.selectedBook() || undefined,
        series_id: this.selectedSeries() || undefined,
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (response) => {
          const items = response.items ?? [];
          this.articles.set(items);
          this.nextCursor.set(response.next_cursor ?? null);
          this.totalCount.set(typeof response.total === 'number' ? response.total : null);
          this.cursorStack.set(stack);
          this.pageIndex.set(targetIndex);
          this.collectDiscoveredFacets(items);
          this.updateSeo(items);
        },
        error: (err: unknown) => {
          const status = err instanceof HttpErrorResponse ? err.status : 503;
          this.errorCode.set(status || 503);
          this.errorDetail.set(
            'Não foi possível conectar ao acervo de artigos. Tente novamente em instantes.',
          );
          this.articles.set([]);
          this.updateSeo([]);
        },
      });
  }

  private collectDiscoveredFacets(items: readonly ArticleSummary[]): void {
    const authors = new Set(this.discoveredAuthors());
    const books = new Set(this.discoveredBooks());
    const series = new Set(this.discoveredSeries());

    for (const item of items) {
      if (item.author) {
        authors.add(item.author);
      }
      for (const book of item.books ?? []) {
        if (book) {
          books.add(book);
        }
      }
      if (item.series_id) {
        series.add(item.series_id);
      }
    }

    this.discoveredAuthors.set(Array.from(authors));
    this.discoveredBooks.set(Array.from(books));
    this.discoveredSeries.set(Array.from(series));
  }

  private updateSeo(items: readonly ArticleSummary[]): void {
    const activePillar = this.selectedPillar();
    const title = activePillar
      ? `${getPillarLabel(activePillar)} — Artigos Teológicos — Lamed`
      : 'Artigos Teológicos — Lamed';
    const description =
      'Estudos bíblicos aprofundados em exegese, Escola Sabatina, teologia e vida cristã no Lamed.';

    const itemListSchema = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Artigos Teológicos — Lamed',
      numberOfItems: items.length,
      itemListElement: items.map((article, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: article.title,
        url: `${SITE_ORIGIN}/article/${encodeURIComponent(article.slug || article.id)}`,
      })),
    };

    const collectionPageSchema = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: title,
      description,
      url: `${SITE_ORIGIN}/artigos`,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: items.length,
      },
    };

    this.seoService.update({
      title,
      description,
      path: '/artigos',
      type: 'website',
      jsonLd: [collectionPageSchema, itemListSchema],
    });
  }
}
