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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { DEFAULT_VERTICAL, type Vertical } from '../../core/models/vertical.model';
import { SeoService } from '../../core/seo/seo.service';
import {
  ArticlePillar,
  ArticleService,
  ArticleSummary,
} from '../../core/services/article.service';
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
  ARTICLE_PILLARS,
  calculateReadingTimeMinutes,
  formatArticleDate,
  getAuthorAvatar,
  getAuthorInitials,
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
    .lmd-filters-collapse {
      display: grid;
      grid-template-rows: 0fr;
      opacity: 0;
      transform: translateY(-6px);
      visibility: hidden;
      transition:
        grid-template-rows 260ms cubic-bezier(0.22, 1, 0.36, 1),
        opacity 220ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
        visibility 260ms step-end;
    }

    .lmd-filters-collapse[data-open='true'] {
      grid-template-rows: 1fr;
      opacity: 1;
      transform: translateY(0);
      visibility: visible;
      transition:
        grid-template-rows 260ms cubic-bezier(0.22, 1, 0.36, 1),
        opacity 220ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
        visibility 0ms step-start;
    }

    .lmd-filters-inner {
      min-height: 0;
      overflow: hidden;
    }

    .lmd-filters-collapse[data-open='true'] .lmd-filters-inner {
      overflow: visible;
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-filters-collapse {
        transition-duration: 0.01ms;
        transform: none;
      }
    }

    /* Nível 5 (Diamond border-shape) com fallback progressivo para Firefox/Safari */
    .lmd-article-card {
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

    .lmd-article-card-action {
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
      .lmd-article-card {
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

      .lmd-article-card-action {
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
      .lmd-article-card:hover {
        border-color: var(--brand-action);
        transform: translateY(-2px);
      }

      .lmd-article-card:hover .lmd-article-card-action {
        background-color: var(--brand-action);
        border-color: var(--brand-action);
        color: var(--text-on-action);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-article-card,
      .lmd-article-card-action {
        transition-duration: 0.01ms;
      }

      .lmd-article-card:hover {
        transform: none;
      }
    }
  `,
  template: `
    <div class="w-full space-y-10">
      <lmd-breadcrumbs [items]="breadcrumbs" [currentPath]="basePath + '/artigos'" />

      <!-- 1. Cabeçalho Editorial Centralizado -->
      <header class="mx-auto max-w-2xl space-y-3 text-center">
        <h1 class="font-serif font-extrabold tracking-[-0.02em] text-[var(--text-primary)] [text-wrap:balance]">
          Artigos Teológicos
        </h1>
        <p class="mx-auto max-w-[56ch] text-base leading-relaxed text-[var(--text-body)] [text-wrap:pretty] sm:text-lg">
          Explore nossos artigos para um estudo aprofundado da Bíblia, com reflexões sobre
          exegese, Escola Sabatina, teologia e vida cristã.
        </p>
      </header>

      <!-- 2. Último Artigo em Destaque (Split Largo: Imagem à esquerda + Texto/Autor/CTA à direita) -->
      @if (featuredArticle(); as featured) {
        <section aria-labelledby="featured-article-heading" class="space-y-4">
          <div class="flex items-center justify-between gap-4">
            <h2
              id="featured-article-heading"
              class="font-serif text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl"
            >
              Último artigo em destaque
            </h2>
            <span
              class="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]"
            >
              Novidade
            </span>
          </div>

          <article
            class="grid grid-cols-1 items-center gap-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6 lg:grid-cols-12 lg:gap-8"
          >
            <a
              [routerLink]="[basePath + '/article', featured.slug || featured.id]"
              class="block overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] lg:col-span-6"
            >
              <img
                [src]="(featured.cover_image | googleDriveImage) || '/assets/brand/Fundo_Lamed-total.png'"
                [alt]="'Capa do artigo em destaque: ' + featured.title"
                fetchpriority="high"
                decoding="async"
                (error)="onCoverError($event)"
                class="aspect-[16/10] w-full object-cover"
              />
            </a>

            <div class="min-w-0 space-y-4 lg:col-span-6">
              <div class="flex flex-wrap items-center gap-2.5 text-xs text-[var(--text-muted)]">
                <span
                  class="rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-1 font-extrabold text-[var(--brand-accent)]"
                >
                  {{ pillarLabel(featured.pillar) }}
                </span>

                <span
                  class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] py-0.5 pl-0.5 pr-2.5 font-bold text-[var(--text-primary)]"
                >
                  @if (authorAvatar(featured.author); as avatarUrl) {
                    <img
                      [src]="avatarUrl"
                      [alt]="featured.author"
                      width="20"
                      height="20"
                      class="h-5 w-5 rounded-full object-cover"
                    />
                  } @else {
                    <span
                      class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--lamed-wine-800)] text-[9px] font-extrabold text-[#fffaf2]"
                    >
                      {{ authorInitials(featured.author) }}
                    </span>
                  }
                  <span>{{ featured.author }}</span>
                </span>

                @if (formatDate(featured.published_at); as formattedDate) {
                  <time class="tabular-nums font-medium" [attr.datetime]="featured.published_at">
                    {{ formattedDate }}
                  </time>
                }
                <span aria-hidden="true">·</span>
                <span class="tabular-nums font-medium">{{ readingTime(featured) }} min de leitura</span>
              </div>

              <h3 class="font-serif text-2xl font-extrabold leading-snug text-[var(--text-primary)] [text-wrap:balance] sm:text-3xl">
                <a
                  [routerLink]="[basePath + '/article', featured.slug || featured.id]"
                  class="transition-colors hover:text-[var(--brand-accent)]"
                >
                  {{ featured.title }}
                </a>
              </h3>

              <p class="reading-measure line-clamp-3 text-sm leading-relaxed text-[var(--text-body)] sm:text-base">
                {{ featured.summary }}
              </p>

              <div class="pt-1">
                <lmd-pill-button
                  [routerLink]="[basePath + '/article', featured.slug || featured.id]"
                  variant="amber"
                  size="md"
                >
                  Ler artigo completo →
                </lmd-pill-button>
              </div>
            </div>
          </article>
        </section>
      }

      <!-- 3. Busca & Filtros Abaixo do Destaque -->
      <section aria-label="Filtros do acervo" class="space-y-5 pt-2">
        <div class="mx-auto flex max-w-3xl flex-col gap-2.5 sm:flex-row sm:items-center">
          <div class="min-w-0 flex-1">
            <lmd-search-bar
              syncQueryParam="q"
              label="Buscar artigos teológicos"
              placeholder="Pesquisar por tema, título, versículo ou autor..."
              [debounceMs]="250"
              [value]="searchQuery()"
              (searchChange)="onSearchChange($event)"
              (submitted)="onSearchSubmit($event)"
            />
          </div>

          <div class="flex items-center justify-end gap-2">
            <button
              type="button"
              data-toggle-filters
              [attr.aria-expanded]="filtersExpanded()"
              aria-controls="advanced-article-filters"
              (click)="toggleFilters()"
              class="inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-xs font-extrabold transition-colors sm:text-sm"
              [class.bg-[var(--brand-action)]]="filtersExpanded() || activeAdvancedFiltersCount() > 0"
              [class.text-[var(--text-on-action)]]="filtersExpanded() || activeAdvancedFiltersCount() > 0"
              [class.border-[var(--brand-action)]]="filtersExpanded() || activeAdvancedFiltersCount() > 0"
              [class.bg-[var(--bg-surface)]]="!filtersExpanded() && activeAdvancedFiltersCount() === 0"
              [class.text-[var(--text-primary)]]="!filtersExpanded() && activeAdvancedFiltersCount() === 0"
              [class.border-[var(--border-strong)]]="!filtersExpanded() && activeAdvancedFiltersCount() === 0"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <line x1="4" x2="21" y1="6" y2="6" />
                <line x1="4" x2="21" y1="12" y2="12" />
                <line x1="4" x2="21" y1="18" y2="18" />
                <circle cx="8" cy="6" r="2" fill="currentColor" />
                <circle cx="16" cy="12" r="2" fill="currentColor" />
                <circle cx="10" cy="18" r="2" fill="currentColor" />
              </svg>
              <span>Filtros</span>
              @if (activeAdvancedFiltersCount() > 0) {
                <span class="tabular-nums rounded-full bg-white/25 px-1.5 py-0.5 text-[11px] leading-none">
                  {{ activeAdvancedFiltersCount() }}
                </span>
              }
            </button>

            @if (hasActiveFilters()) {
              <button
                type="button"
                data-clear-filters
                (click)="clearAllFilters()"
                class="lmd-enter inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                Limpar
              </button>
            }
          </div>
        </div>

        <div
          role="group"
          aria-label="Filtrar por pilar editorial"
          class="flex flex-wrap items-center justify-center gap-2"
        >
          <button
            type="button"
            data-pillar="all"
            [attr.aria-pressed]="selectedPillar() === null"
            (click)="selectPillar(null)"
            class="inline-flex min-h-[40px] items-center rounded-full border px-3.5 text-xs font-extrabold transition-colors sm:text-sm"
            [class.bg-[var(--brand-action)]]="selectedPillar() === null"
            [class.text-[var(--text-on-action)]]="selectedPillar() === null"
            [class.border-[var(--brand-action)]]="selectedPillar() === null"
            [class.bg-[var(--bg-surface)]]="selectedPillar() !== null"
            [class.text-[var(--text-primary)]]="selectedPillar() !== null"
            [class.border-[var(--border-subtle)]]="selectedPillar() !== null"
          >
            Todos os pilares
          </button>

          @for (pillar of pillars; track pillar.id) {
            <button
              type="button"
              [attr.data-pillar]="pillar.id"
              [attr.aria-pressed]="selectedPillar() === pillar.id"
              (click)="selectPillar(pillar.id)"
              class="inline-flex min-h-[40px] items-center rounded-full border px-3.5 text-xs font-extrabold transition-colors sm:text-sm"
              [class.bg-[var(--brand-action)]]="selectedPillar() === pillar.id"
              [class.text-[var(--text-on-action)]]="selectedPillar() === pillar.id"
              [class.border-[var(--brand-action)]]="selectedPillar() === pillar.id"
              [class.bg-[var(--bg-surface)]]="selectedPillar() !== pillar.id"
              [class.text-[var(--text-primary)]]="selectedPillar() !== pillar.id"
              [class.border-[var(--border-subtle)]]="selectedPillar() !== pillar.id"
            >
              {{ pillar.label }}
            </button>
          }
        </div>

        <div
          id="advanced-article-filters"
          class="lmd-filters-collapse"
          [attr.data-open]="filtersExpanded() ? 'true' : 'false'"
          [attr.aria-hidden]="filtersExpanded() ? null : 'true'"
          [attr.inert]="filtersExpanded() ? null : ''"
        >
          <div class="lmd-filters-inner">
            <div
              class="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-3"
            >
              <div>
                <label
                  for="filter-author"
                  class="mb-1 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Autor
                </label>
                <lmd-select
                  controlId="filter-author"
                  data-filter="author"
                  label="Autor"
                  placeholder="Todos os autores"
                  [options]="authorSelectOptions()"
                  [value]="selectedAuthor() ?? ''"
                  (valueChange)="onAuthorChange($event)"
                />
              </div>

              <div>
                <label
                  for="filter-book"
                  class="mb-1 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Livro Bíblico
                </label>
                <lmd-select
                  controlId="filter-book"
                  data-filter="book"
                  label="Livro Bíblico"
                  placeholder="Todos os livros"
                  [options]="bookSelectOptions()"
                  [value]="selectedBook() ?? ''"
                  (valueChange)="onBookChange($event)"
                />
              </div>

              <div>
                <label
                  for="filter-series"
                  class="mb-1 block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Série de Estudos
                </label>
                <lmd-select
                  controlId="filter-series"
                  data-filter="series"
                  label="Série de Estudos"
                  placeholder="Todas as séries"
                  [options]="seriesSelectOptions()"
                  [value]="selectedSeries() ?? ''"
                  (valueChange)="onSeriesChange($event)"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 4. Cabeçalho "Mais artigos" + Contagem -->
      <div class="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <h2 class="font-serif text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">
          {{ hasActiveFilters() ? 'Resultados encontrados' : 'Mais artigos' }}
        </h2>
        <p class="tabular-nums text-sm font-bold text-[var(--text-muted)]" aria-live="polite">
          @if (totalCount() !== null) {
            {{ totalCount() }} artigo(s) disponíveis
          } @else {
            {{ articles().length }} exibido(s)
          }
        </p>
      </div>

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
          [class.lmd-refreshing]="loading() && articles().length > 0"
          [attr.aria-busy]="loading() ? 'true' : null"
        >
          @for (article of gridArticles(); track article.id) {
            <article class="lmd-article-card group h-full">
              <a
                [routerLink]="[basePath + '/article', article.slug || article.id]"
                (click)="morphingId.set(article.slug || article.id)"
                [attr.aria-label]="'Ler artigo: ' + article.title"
                class="lmd-article-card-action"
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
                    {{ pillarLabel(article.pillar) }}
                  </p>
                  <h3
                    class="mt-1 font-serif text-lg font-extrabold leading-snug text-[var(--text-primary)]"
                    [style.view-transition-name]="morphingId() === (article.slug || article.id) ? 'lmd-item-title' : null"
                  >
                    <a
                      [routerLink]="[basePath + '/article', article.slug || article.id]"
                      (click)="morphingId.set(article.slug || article.id)"
                      class="transition-colors group-hover:text-[var(--brand-accent)]"
                    >
                      {{ article.title }}
                    </a>
                  </h3>
                </div>

                <a
                  [routerLink]="[basePath + '/article', article.slug || article.id]"
                  (click)="morphingId.set(article.slug || article.id)"
                  class="block aspect-[16/9] w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]"
                >
                  <img
                    [src]="(article.cover_image | googleDriveImage) || '/assets/brand/Fundo_Lamed-total.png'"
                    [alt]="'Capa do artigo: ' + article.title"
                    loading="lazy"
                    decoding="async"
                    (error)="onCoverError($event)"
                    class="h-full w-full object-cover"
                  />
                </a>

                <p class="line-clamp-3 text-sm leading-relaxed text-[var(--text-body)]">
                  {{ article.summary }}
                </p>
              </div>

              <div
                class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]"
              >
                <span
                  class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] py-0.5 pl-0.5 pr-2.5 font-bold text-[var(--text-primary)]"
                >
                  @if (authorAvatar(article.author); as avatarUrl) {
                    <img
                      [src]="avatarUrl"
                      [alt]="article.author"
                      width="20"
                      height="20"
                      loading="lazy"
                      class="h-5 w-5 rounded-full object-cover"
                    />
                  } @else {
                    <span
                      class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--lamed-wine-800)] text-[9px] font-extrabold text-[#fffaf2]"
                    >
                      {{ authorInitials(article.author) }}
                    </span>
                  }
                  <span>{{ article.author }}</span>
                </span>
                <div class="tabular-nums flex items-center gap-2">
                  <span>{{ readingTime(article) }} min</span>
                  @if (formatDate(article.published_at); as formattedDate) {
                    <span aria-hidden="true">·</span>
                    <time [attr.datetime]="article.published_at">{{ formattedDate }}</time>
                  }
                </div>
              </div>
            </article>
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

  readonly vertical: Vertical =
    (this.route.snapshot?.data?.['vertical'] as Vertical | undefined) ?? DEFAULT_VERTICAL;
  readonly basePath = this.vertical === 'exploradores' ? '/exploradores' : '';
  readonly isExploradores = this.vertical === 'exploradores';
  readonly pillars = ARTICLE_PILLARS;
  readonly breadcrumbs: BreadcrumbItem[] = [
    {
      label: this.isExploradores ? 'Exploradores' : 'Início',
      url: this.isExploradores ? '/exploradores' : '/',
    },
    { label: 'Artigos' },
  ];

  readonly searchQuery = signal<string>('');
  readonly selectedPillar = signal<ArticlePillar | string | null>(null);
  readonly selectedAuthor = signal<string | null>(null);
  readonly selectedBook = signal<string | null>(null);
  readonly selectedSeries = signal<string | null>(null);
  readonly selectedLessonKey = signal<string | null>(null);
  readonly filtersExpanded = signal<boolean>(false);

  readonly activeAdvancedFiltersCount = computed<number>(
    () =>
      (this.selectedAuthor() ? 1 : 0) +
      (this.selectedBook() ? 1 : 0) +
      (this.selectedSeries() ? 1 : 0),
  );

  toggleFilters(): void {
    this.filtersExpanded.update((open) => !open);
  }

  readonly articles = signal<readonly ArticleSummary[]>([]);
  readonly totalCount = signal<number | null>(null);
  readonly nextCursor = signal<string | null>(null);
  readonly cursorStack = signal<readonly (string | undefined)[]>([undefined]);
  readonly pageIndex = signal<number>(0);

  readonly loading = signal<boolean>(true);
  readonly morphingId = signal<string | null>(null);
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
      Boolean(this.selectedSeries()) ||
      Boolean(this.selectedLessonKey()),
  );

  readonly featuredArticle = computed<ArticleSummary | null>(() => {
    if (this.hasActiveFilters() || this.pageIndex() > 0) {
      return null;
    }
    return this.articles()[0] ?? null;
  });

  readonly gridArticles = computed<readonly ArticleSummary[]>(() => {
    const list = this.articles();
    const featured = this.featuredArticle();
    if (!featured || list.length <= 1) {
      return list;
    }
    return list.filter((item) => item.id !== featured.id);
  });

  readonly authorAvatar = getAuthorAvatar;
  readonly authorInitials = getAuthorInitials;

  onCoverError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && !img.src.endsWith('/assets/brand/Fundo_Lamed-total.png')) {
      img.src = '/assets/brand/Fundo_Lamed-total.png';
    }
  }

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
      this.filtersExpanded.set(true);
    }
    if (typeof qp['book'] === 'string' && qp['book'].trim()) {
      this.selectedBook.set(qp['book'].trim());
      this.filtersExpanded.set(true);
    }
    if (typeof qp['series_id'] === 'string' && qp['series_id'].trim()) {
      this.selectedSeries.set(qp['series_id'].trim());
      this.filtersExpanded.set(true);
    }
    if (typeof qp['lesson_key'] === 'string' && qp['lesson_key'].trim()) {
      this.selectedLessonKey.set(qp['lesson_key'].trim());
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

  onAuthorChange(rawValue: string): void {
    const value = rawValue.trim() || null;
    this.selectedAuthor.set(value);
    this.syncFilterQueryParams();
    this.resetAndReload();
  }

  onBookChange(rawValue: string): void {
    const value = rawValue.trim() || null;
    this.selectedBook.set(value);
    this.syncFilterQueryParams();
    this.resetAndReload();
  }

  onSeriesChange(rawValue: string): void {
    const value = rawValue.trim() || null;
    this.selectedSeries.set(value);
    this.syncFilterQueryParams();
    this.resetAndReload();
  }

  readonly authorSelectOptions = computed<readonly LmdSelectOption[]>(() => [
    { value: '', label: 'Todos os autores' },
    ...this.authorOptions().map((a) => ({ value: a, label: a })),
  ]);

  readonly bookSelectOptions = computed<readonly LmdSelectOption[]>(() => [
    { value: '', label: 'Todos os livros' },
    ...this.bookOptions().map((b) => ({ value: b, label: b })),
  ]);

  readonly seriesSelectOptions = computed<readonly LmdSelectOption[]>(() => [
    { value: '', label: 'Todas as séries' },
    ...this.seriesOptions().map((s) => ({ value: s, label: s })),
  ]);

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
        lesson_key: null,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.selectedLessonKey.set(null);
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
        lesson_key: this.selectedLessonKey() || null,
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
        lesson_key: this.selectedLessonKey() || undefined,
        vertical: this.vertical,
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
    const brandSuffix = this.isExploradores ? 'Lamed Exploradores' : 'Lamed';
    const title = activePillar
      ? `${getPillarLabel(activePillar)} — Artigos Teológicos — ${brandSuffix}`
      : `Artigos Teológicos — ${brandSuffix}`;
    const description = this.isExploradores
      ? 'Descobertas e curiosidades bíblicas para Exploradores (10–12 anos), pais e professores.'
      : 'Estudos bíblicos aprofundados em exegese, Escola Sabatina, teologia e vida cristã no Lamed.';
    const listPath = `${this.basePath}/artigos`;

    const itemListSchema = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `Artigos Teológicos — ${brandSuffix}`,
      numberOfItems: items.length,
      itemListElement: items.map((article, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: article.title,
        url: `${SITE_ORIGIN}${this.basePath}/article/${encodeURIComponent(article.slug || article.id)}`,
      })),
    };

    const collectionPageSchema = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: title,
      description,
      url: `${SITE_ORIGIN}${listPath}`,
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: items.length,
      },
    };

    this.seoService.update({
      title,
      description,
      path: listPath,
      type: 'website',
      jsonLd: [collectionPageSchema, itemListSchema],
    });
  }
}
