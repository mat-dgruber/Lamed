import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { SeoService } from '../../core/seo/seo.service';
import { BibleService } from '../../core/services/bible.service';
import {
  BreadcrumbItem,
  BreadcrumbsComponent,
  NotchedCardComponent,
  PillButtonComponent,
  SculptHeroComponent,
  StateViewComponent,
  ToastService,
  ViewState,
} from '../../shared/ui';
import {
  buildGuiaJsonLd,
  extractRfc9457Error,
  formatPassageForClipboard,
  formatPillarLabel,
  normalizeBibleBooks,
  normalizeChapterPassage,
  NormalizedBibleBook,
  NormalizedBiblePassage,
  NormalizedStudyTrail,
  normalizeStudyTrails,
  normalizeVersePassage,
  stripAccents,
} from './guia-de-estudos.utils';

const DEFAULT_BIBLE_VERSION = 'blivre';

const QUICK_PASSAGES: ReadonlyArray<{
  readonly label: string;
  readonly book: string;
  readonly chapter: number;
  readonly verse?: number;
}> = [
  { label: 'Gênesis 1', book: 'Gênesis', chapter: 1 },
  { label: 'Salmos 23', book: 'Salmos', chapter: 23 },
  { label: 'João 3:16', book: 'João', chapter: 3, verse: 16 },
  { label: 'Apocalipse 12', book: 'Apocalipse', chapter: 12 },
];

@Component({
  selector: 'lmd-guia-de-estudos',
  standalone: true,
  imports: [
    RouterLink,
    BreadcrumbsComponent,
    SculptHeroComponent,
    NotchedCardComponent,
    PillButtonComponent,
    StateViewComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .bible-reading-prose {
      font-family: var(--font-sans);
      max-width: 65ch;
      font-size: 1.05rem;
      line-height: 1.75;
    }
  `,
  template: `
    <div class="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6 lg:px-8">
      <lmd-breadcrumbs [items]="breadcrumbs" currentPath="/guia-de-estudos" />

      <lmd-sculpt-hero
        title="Guia de Estudos & Leitor Bíblico"
        subtitle="Consulte os 66 livros da Bíblia em português (BLIVRE) com leitura confortável e explore trilhas temáticas conectadas aos artigos e kits da Lamed."
        variant="sculpt"
      >
        <span
          sculpt-badge
          class="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[var(--text-on-sculpt)]"
        >
          Leitura Bíblica &amp; Trilhas
        </span>

        <div class="flex flex-wrap items-center gap-4 pt-1 text-sm text-[var(--text-on-sculpt)]/90">
          <span class="tabular-nums font-bold">
            {{ books().length || 66 }} livros canônicos (PT-BR)
          </span>
          <span aria-hidden="true">·</span>
          <span class="tabular-nums font-bold">
            {{ allTrails().length }} trilha(s) de estudo
          </span>
        </div>

        <div sculpt-actions class="flex flex-wrap items-center gap-3">
          <lmd-pill-button variant="amber" size="md" href="#leitor-biblico">
            Abrir Leitor Bíblico
          </lmd-pill-button>
          <lmd-pill-button variant="wine" size="md" href="#trilhas-de-estudo">
            Explorar Trilhas
          </lmd-pill-button>
        </div>

        <aside
          sculpt-media
          aria-label="Atalhos de leitura bíblica"
          class="rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-[var(--text-body)] shadow-[var(--shadow-card)]"
        >
          <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
            Referência Ativa
          </p>
          <p class="mt-1 text-lg font-extrabold text-[var(--text-primary)]">
            {{ activeReferenceLabel() }}
          </p>
          <p class="mt-1 text-xs text-[var(--text-muted)]">
            Versão de domínio público: BLIVRE
          </p>

          <div class="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
            @for (quick of quickPassages; track quick.label) {
              <button
                type="button"
                (click)="jumpToReference(quick.book, quick.chapter, quick.verse ?? null)"
                class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] px-3.5 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--brand-action)] hover:text-[var(--text-on-action)]"
              >
                {{ quick.label }}
              </button>
            }
          </div>
        </aside>
      </lmd-sculpt-hero>

      <!-- Seção 1: Leitor Bíblico Integrado -->
      <section
        id="leitor-biblico"
        aria-labelledby="leitor-biblico-heading"
        class="space-y-6 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-7"
      >
        <div class="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div>
            <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
              Leitor Bíblico Integrado
            </p>
            <h2 id="leitor-biblico-heading" class="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">
              Consulta por Livro, Capítulo e Versículo
            </h2>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              (click)="previousChapter()"
              [disabled]="!canGoPreviousChapter() || readerLoading()"
              class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Capítulo anterior
            </button>
            <button
              type="button"
              (click)="nextChapter()"
              [disabled]="!canGoNextChapter() || readerLoading()"
              class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Próximo capítulo
            </button>
          </div>
        </div>

        <!-- Seletores Acessíveis -->
        <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div class="flex flex-col gap-1.5">
            <label
              for="bible-book-search"
              class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Busca rápida de livro
            </label>
            <input
              id="bible-book-search"
              type="search"
              [value]="bookQuery()"
              (input)="onBookSearchInput($event)"
              placeholder="Ex.: Gênesis, Gn, Sl, Ap..."
              aria-label="Buscar livro bíblico por nome ou abreviação"
              class="min-h-[48px] w-full rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-medium text-[var(--text-primary)]"
            />
          </div>

          <div class="flex flex-col gap-1.5">
            <label
              for="bible-book-select"
              class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Livro (66 livros PT-BR)
            </label>
            <select
              id="bible-book-select"
              name="bible_book"
              [value]="selectedBookName()"
              (change)="onBookSelectChange($event)"
              class="min-h-[48px] w-full rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
            >
              @for (book of filteredBooks(); track book.name) {
                <option [value]="book.name">
                  {{ book.name }} ({{ book.abbr }})
                </option>
              }
            </select>
          </div>

          <div class="flex flex-col gap-1.5">
            <label
              for="bible-chapter-select"
              class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Capítulo
            </label>
            <select
              id="bible-chapter-select"
              name="bible_chapter"
              [value]="selectedChapter()"
              (change)="onChapterSelectChange($event)"
              class="tabular-nums min-h-[48px] w-full rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
            >
              @for (chapter of chapterOptions(); track chapter) {
                <option [value]="chapter">Capítulo {{ chapter }}</option>
              }
            </select>
          </div>

          <div class="flex flex-col gap-1.5">
            <label
              for="bible-verse-select"
              class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Versículo (opcional)
            </label>
            <select
              id="bible-verse-select"
              name="bible_verse"
              [value]="selectedVerse() ?? ''"
              (change)="onVerseSelectChange($event)"
              class="tabular-nums min-h-[48px] w-full rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
            >
              <option value="">Capítulo inteiro</option>
              @for (verseNum of verseOptions(); track verseNum) {
                <option [value]="verseNum">Versículo {{ verseNum }}</option>
              }
            </select>
          </div>
        </div>

        <!-- Área de Leitura com 4 Estados -->
        <lmd-state-view
          data-testid="bible-reader-state"
          [state]="readerState()"
          skeletonVariant="reader"
          [skeletonCount]="1"
          emptyTitle="Nenhum texto bíblico carregado"
          emptyDescription="Selecione um livro e capítulo acima para iniciar a leitura."
          errorTitle="Não foi possível carregar a passagem bíblica"
          [errorDetail]="readerErrorDetail()"
          [errorCode]="readerErrorCode()"
          (retry)="retryReader()"
        >
          @if (passage(); as currentPassage) {
            <article
              aria-label="Texto bíblico selecionado"
              class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-5 sm:p-7"
            >
              <header class="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div class="flex flex-wrap items-center gap-3">
                  <h3 class="text-xl font-extrabold text-[var(--text-primary)]">
                    {{ currentPassage.reference }}
                  </h3>
                  <span class="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    {{ currentPassage.version }}
                  </span>
                </div>

                <button
                  type="button"
                  data-testid="copy-bible-reference"
                  (click)="copyCurrentReference(currentPassage)"
                  class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-5 text-sm font-bold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] hover:text-[var(--text-on-sculpt)]"
                >
                  Copiar Referência
                </button>
              </header>

              <div
                data-testid="bible-reader-prose"
                class="bible-reading-prose space-y-3 text-[var(--text-body)]"
              >
                @for (verse of currentPassage.verses; track verse.number) {
                  <p>
                    <sup
                      data-testid="bible-verse-number"
                      class="tabular-nums mr-1.5 font-extrabold text-[var(--brand-accent)]"
                    >
                      {{ verse.number }}
                    </sup>
                    <span>{{ verse.text }}</span>
                  </p>
                }
              </div>
            </article>
          }
        </lmd-state-view>
      </section>

      <!-- Seção 2: Trilhas de Estudo -->
      <section id="trilhas-de-estudo" aria-labelledby="trilhas-heading" class="space-y-6">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
              Trilhas de Estudo
            </p>
            <h2 id="trilhas-heading" class="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">
              Séries Temáticas &amp; Livros Bíblicos
            </h2>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <div class="flex flex-col gap-1">
              <label
                for="trails-pillar-select"
                class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Pilar Editorial
              </label>
              <select
                id="trails-pillar-select"
                name="trail_pillar"
                [value]="selectedTrailPillar()"
                (change)="onTrailPillarChange($event)"
                class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
              >
                <option value="">Todos os pilares</option>
                @for (pillar of availableTrailPillars(); track pillar) {
                  <option [value]="pillar">{{ pillarLabel(pillar) }}</option>
                }
              </select>
            </div>

            <div class="flex flex-col gap-1">
              <label
                for="trails-book-select"
                class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Livro na Trilha
              </label>
              <select
                id="trails-book-select"
                name="trail_book"
                [value]="selectedTrailBook()"
                (change)="onTrailBookChange($event)"
                class="min-h-[44px] rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
              >
                <option value="">Todos os livros</option>
                @for (bookCode of availableTrailBooks(); track bookCode) {
                  <option [value]="bookCode">{{ bookCode }}</option>
                }
              </select>
            </div>
          </div>
        </div>

        <lmd-state-view
          data-testid="study-trails-state"
          [state]="trailsState()"
          skeletonVariant="card"
          [skeletonCount]="3"
          [emptyTitle]="hasTrailFilters() ? 'Nenhuma trilha encontrada para este filtro' : 'Nenhuma trilha de estudo disponível'"
          [emptyDescription]="hasTrailFilters() ? 'Tente outro pilar ou livro bíblico para visualizar as trilhas.' : 'Novas trilhas serão publicadas em breve.'"
          [emptyActionLabel]="hasTrailFilters() ? 'Limpar filtros' : null"
          errorTitle="Não foi possível carregar as trilhas de estudo"
          [errorDetail]="trailsErrorDetail()"
          [errorCode]="trailsErrorCode()"
          (emptyAction)="resetTrailFilters()"
          (retry)="loadTrails()"
        >
          <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3" data-testid="study-trails-grid">
            @for (trail of filteredTrails(); track trail.id) {
              <lmd-notched-card
                [title]="trail.title"
                [eyebrow]="trailEyebrow(trail)"
                variant="surface"
                [actionRouterLink]="primaryTrailLink(trail)"
                [actionLabel]="'Explorar trilha: ' + trail.title"
              >
                <div class="space-y-4">
                  @if (trail.description) {
                    <p class="text-sm leading-relaxed text-[var(--text-body)]">
                      {{ trail.description }}
                    </p>
                  }

                  <div class="flex flex-wrap items-center gap-2 text-xs">
                    <span class="tabular-nums rounded-full bg-[var(--bg-surface-warm)] px-3 py-1 font-bold text-[var(--text-primary)]">
                      {{ trail.articleCount }} artigo(s)
                    </span>
                    @if (trail.totalReadingMinutes > 0) {
                      <span class="tabular-nums rounded-full border border-[var(--border-subtle)] px-3 py-1 font-semibold text-[var(--text-muted)]">
                        {{ trail.totalReadingMinutes }} min de leitura
                      </span>
                    }
                    @for (bookCode of trail.books; track bookCode) {
                      <span class="rounded-full border border-[var(--border-strong)] px-2.5 py-0.5 font-bold text-[var(--brand-accent)]">
                        {{ bookCode }}
                      </span>
                    }
                  </div>

                  @if (trail.articles.length > 0) {
                    <ul class="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                      @for (article of trail.articles; track article.id) {
                        <li class="space-y-1">
                          <a
                            [routerLink]="['/article', article.slug || article.id]"
                            class="inline-flex min-h-[44px] items-center font-bold text-[var(--text-primary)] underline-offset-4 hover:text-[var(--brand-accent)] hover:underline"
                          >
                            {{ article.title }}
                          </a>
                          <div class="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                            <span class="tabular-nums">{{ article.readingTimeMinutes }} min</span>
                            @if (article.bundleId) {
                              <a
                                [routerLink]="['/bundle', article.bundleId]"
                                class="inline-flex min-h-[44px] items-center font-bold text-[var(--brand-accent)] underline-offset-4 hover:underline"
                              >
                                Kit da Aula ({{ article.lessonKey || article.bundleId }})
                              </a>
                            }
                          </div>
                        </li>
                      }
                    </ul>
                  } @else if (trail.lessonKeys.length > 0) {
                    <div class="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
                      @for (lessonKey of trail.lessonKeys; track lessonKey) {
                        <a
                          [routerLink]="['/materiais-extras']"
                          [queryParams]="{ lesson_key: lessonKey }"
                          class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
                        >
                          Kit {{ lessonKey }}
                        </a>
                      }
                    </div>
                  }
                </div>

                <div card-footer class="flex flex-wrap items-center justify-between gap-2">
                  <a
                    [routerLink]="primaryTrailLink(trail)"
                    class="inline-flex min-h-[44px] items-center font-bold text-[var(--text-primary)] underline-offset-4 hover:underline"
                  >
                    Abrir estudo →
                  </a>
                  @if (primaryBundleLink(trail); as bundleLink) {
                    <a
                      [routerLink]="bundleLink"
                      class="inline-flex min-h-[44px] items-center font-bold text-[var(--brand-accent)] underline-offset-4 hover:underline"
                    >
                      Ver Kit →
                    </a>
                  }
                </div>
              </lmd-notched-card>
            }
          </div>
        </lmd-state-view>
      </section>
    </div>
  `,
})
export class GuiaDeEstudosComponent implements OnInit {
  private readonly bibleService = inject(BibleService);
  private readonly seoService = inject(SeoService);
  private readonly toast = inject(ToastService, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private booksLoadSub: Subscription | null = null;
  private passageLoadSub: Subscription | null = null;
  private trailsLoadSub: Subscription | null = null;

  readonly breadcrumbs: BreadcrumbItem[] = [
    { label: 'Início', url: '/' },
    { label: 'Guia de Estudos', url: '/guia-de-estudos' },
  ];

  readonly quickPassages = QUICK_PASSAGES;

  // Catálogo & Leitor Bíblico
  readonly books = signal<readonly NormalizedBibleBook[]>([]);
  readonly bookQuery = signal<string>('');
  readonly selectedBookName = signal<string>('');
  readonly selectedChapter = signal<number>(1);
  readonly selectedVerse = signal<number | null>(null);
  readonly maxChapterVerses = signal<number>(0);

  readonly passage = signal<NormalizedBiblePassage | null>(null);
  readonly readerLoading = signal<boolean>(true);
  readonly readerErrorCode = signal<number | string | null>(null);
  readonly readerErrorDetail = signal<string>('');

  // Trilhas de Estudo
  readonly allTrails = signal<readonly NormalizedStudyTrail[]>([]);
  readonly availableTrailPillars = signal<readonly string[]>([]);
  readonly availableTrailBooks = signal<readonly string[]>([]);
  readonly selectedTrailPillar = signal<string>('');
  readonly selectedTrailBook = signal<string>('');

  readonly trailsLoading = signal<boolean>(true);
  readonly trailsErrorCode = signal<number | string | null>(null);
  readonly trailsErrorDetail = signal<string>('');

  readonly filteredBooks = computed(() => {
    const all = this.books();
    const query = stripAccents(this.bookQuery());
    if (!query) {
      return all;
    }
    const matches = all.filter(
      (b) => stripAccents(b.name).includes(query) || stripAccents(b.abbr).includes(query),
    );
    return matches.length > 0 ? matches : all;
  });

  readonly activeBook = computed(() => {
    const name = this.selectedBookName();
    return this.books().find((b) => b.name === name) ?? this.books()[0] ?? null;
  });

  readonly chapterOptions = computed(() => {
    const count = this.activeBook()?.chapters ?? 1;
    return Array.from({ length: count }, (_, idx) => idx + 1);
  });

  readonly verseOptions = computed(() => {
    const count = Math.max(this.maxChapterVerses(), this.selectedVerse() ?? 0);
    return Array.from({ length: count }, (_, idx) => idx + 1);
  });

  readonly canGoPreviousChapter = computed(() => this.selectedChapter() > 1);
  readonly canGoNextChapter = computed(() => {
    const max = this.activeBook()?.chapters ?? 1;
    return this.selectedChapter() < max;
  });

  readonly activeReferenceLabel = computed(() => {
    const current = this.passage();
    if (current) {
      return current.reference;
    }
    const book = this.activeBook()?.name || 'Gênesis';
    const chapter = this.selectedChapter();
    const verse = this.selectedVerse();
    return verse ? `${book} ${chapter}:${verse}` : `${book} ${chapter}`;
  });

  readonly readerState = computed<ViewState>(() => {
    if (this.readerLoading()) {
      return 'loading';
    }
    if (this.readerErrorDetail()) {
      return 'error';
    }
    return this.passage() ? 'success' : 'empty';
  });

  readonly filteredTrails = computed(() => {
    const pillarFilter = this.selectedTrailPillar().trim().toLowerCase();
    const bookFilter = this.selectedTrailBook().trim().toLowerCase();

    return this.allTrails().filter((trail) => {
      if (pillarFilter && (trail.pillar ?? '').toLowerCase() !== pillarFilter) {
        return false;
      }
      if (
        bookFilter &&
        !trail.books.some((bookCode) => bookCode.toLowerCase() === bookFilter)
      ) {
        return false;
      }
      return true;
    });
  });

  readonly hasTrailFilters = computed(
    () =>
      this.selectedTrailPillar().trim().length > 0 ||
      this.selectedTrailBook().trim().length > 0,
  );

  readonly trailsState = computed<ViewState>(() => {
    if (this.trailsLoading()) {
      return 'loading';
    }
    if (this.trailsErrorDetail()) {
      return 'error';
    }
    return this.filteredTrails().length > 0 ? 'success' : 'empty';
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.booksLoadSub?.unsubscribe();
      this.passageLoadSub?.unsubscribe();
      this.trailsLoadSub?.unsubscribe();
    });
  }

  ngOnInit(): void {
    this.syncSeo([]);
    this.loadBooksAndInitialPassage();
    this.loadTrails();
  }

  onBookSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.bookQuery.set(value);
  }

  onBookSelectChange(event: Event): void {
    const bookName = (event.target as HTMLSelectElement).value.trim();
    if (!bookName || bookName === this.selectedBookName()) {
      return;
    }
    this.selectedBookName.set(bookName);
    this.selectedChapter.set(1);
    this.selectedVerse.set(null);
    this.maxChapterVerses.set(0);
    this.loadPassage();
  }

  onChapterSelectChange(event: Event): void {
    const parsed = Number.parseInt((event.target as HTMLSelectElement).value, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed === this.selectedChapter()) {
      return;
    }
    this.selectedChapter.set(parsed);
    this.selectedVerse.set(null);
    this.maxChapterVerses.set(0);
    this.loadPassage();
  }

  onVerseSelectChange(event: Event): void {
    const raw = (event.target as HTMLSelectElement).value.trim();
    if (!raw) {
      if (this.selectedVerse() !== null) {
        this.selectedVerse.set(null);
        this.loadPassage();
      }
      return;
    }
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      return;
    }
    this.selectedVerse.set(parsed);
    this.loadPassage();
  }

  previousChapter(): void {
    if (!this.canGoPreviousChapter()) {
      return;
    }
    this.selectedChapter.update((c) => Math.max(1, c - 1));
    this.selectedVerse.set(null);
    this.maxChapterVerses.set(0);
    this.loadPassage();
  }

  nextChapter(): void {
    const max = this.activeBook()?.chapters ?? 1;
    if (!this.canGoNextChapter()) {
      return;
    }
    this.selectedChapter.update((c) => Math.min(max, c + 1));
    this.selectedVerse.set(null);
    this.maxChapterVerses.set(0);
    this.loadPassage();
  }

  jumpToReference(bookQuery: string, chapter: number, verse: number | null): void {
    const catalog = this.books();
    const targetQuery = stripAccents(bookQuery);
    const matched = catalog.find(
      (b) => stripAccents(b.name) === targetQuery || stripAccents(b.abbr) === targetQuery,
    );
    const resolvedBook = matched?.name ?? bookQuery;
    const maxCap = matched?.chapters ?? chapter;
    const resolvedChapter = Math.max(1, Math.min(chapter, maxCap));

    this.selectedBookName.set(resolvedBook);
    this.selectedChapter.set(resolvedChapter);
    this.selectedVerse.set(verse);
    this.maxChapterVerses.set(0);
    this.loadPassage();
  }

  retryReader(): void {
    if (this.books().length === 0) {
      this.loadBooksAndInitialPassage();
      return;
    }
    this.loadPassage();
  }

  async copyCurrentReference(currentPassage: NormalizedBiblePassage): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const clipboard = this.document.defaultView?.navigator?.clipboard;
    if (!clipboard?.writeText) {
      this.toast?.danger('Não foi possível copiar a referência.');
      return;
    }

    const formatted = formatPassageForClipboard(currentPassage);
    try {
      await clipboard.writeText(formatted);
      this.toast?.success(`Referência ${currentPassage.reference} copiada!`);
    } catch {
      this.toast?.danger('Não foi possível copiar a referência.');
    }
  }

  onTrailPillarChange(event: Event): void {
    this.selectedTrailPillar.set((event.target as HTMLSelectElement).value.trim());
  }

  onTrailBookChange(event: Event): void {
    this.selectedTrailBook.set((event.target as HTMLSelectElement).value.trim());
  }

  resetTrailFilters(): void {
    this.selectedTrailPillar.set('');
    this.selectedTrailBook.set('');
  }

  pillarLabel(pillar: string | null | undefined): string {
    return formatPillarLabel(pillar);
  }

  trailEyebrow(trail: NormalizedStudyTrail): string {
    const pillar = formatPillarLabel(trail.pillar);
    const books = trail.books.slice(0, 3).join(' · ');
    return books ? `${pillar} · ${books}` : pillar;
  }

  primaryTrailLink(trail: NormalizedStudyTrail): string[] {
    const firstArticle = trail.articles[0];
    if (firstArticle) {
      return ['/article', firstArticle.slug ?? firstArticle.id];
    }
    return ['/artigos'];
  }

  primaryBundleLink(trail: NormalizedStudyTrail): string[] | null {
    const articleWithBundle = trail.articles.find((a) => Boolean(a.bundleId));
    return articleWithBundle?.bundleId ? ['/bundle', articleWithBundle.bundleId] : null;
  }

  loadTrails(): void {
    this.trailsLoadSub?.unsubscribe();
    this.trailsLoading.set(true);
    this.trailsErrorCode.set(null);
    this.trailsErrorDetail.set('');

    this.trailsLoadSub = this.bibleService
      .listStudyTrails()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.trailsLoading.set(false)),
      )
      .subscribe({
        next: (res) => {
          const normalized = normalizeStudyTrails(res);
          this.allTrails.set(normalized.trails);
          this.availableTrailPillars.set(normalized.availablePillars);
          this.availableTrailBooks.set(normalized.availableBooks);
          this.syncSeo(normalized.trails);
        },
        error: (err: unknown) => {
          const parsed = extractRfc9457Error(
            err,
            'As trilhas de estudo estão temporariamente indisponíveis.',
          );
          this.trailsErrorCode.set(parsed.code);
          this.trailsErrorDetail.set(parsed.detail);
        },
      });
  }

  private loadBooksAndInitialPassage(): void {
    this.booksLoadSub?.unsubscribe();
    this.readerLoading.set(true);
    this.readerErrorCode.set(null);
    this.readerErrorDetail.set('');

    this.booksLoadSub = this.bibleService
      .getBooks(DEFAULT_BIBLE_VERSION)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const catalog = normalizeBibleBooks(res);
          this.books.set(catalog);

          if (catalog.length === 0) {
            this.readerLoading.set(false);
            this.passage.set(null);
            return;
          }

          const qp = this.route?.snapshot.queryParams ?? {};
          const qpBook = typeof qp['book'] === 'string' ? stripAccents(qp['book']) : '';
          const matchedBook = qpBook
            ? catalog.find(
                (b) => stripAccents(b.name) === qpBook || stripAccents(b.abbr) === qpBook,
              )
            : undefined;
          const initialBook = matchedBook ?? catalog[0];

          const qpChapter = Number.parseInt(String(qp['chapter'] ?? ''), 10);
          const initialChapter =
            Number.isFinite(qpChapter) && qpChapter >= 1 && qpChapter <= initialBook.chapters
              ? qpChapter
              : 1;

          const qpVerse = Number.parseInt(String(qp['verse'] ?? ''), 10);
          const initialVerse = Number.isFinite(qpVerse) && qpVerse >= 1 ? qpVerse : null;

          this.selectedBookName.set(initialBook.name);
          this.selectedChapter.set(initialChapter);
          this.selectedVerse.set(initialVerse);
          this.loadPassage();
        },
        error: (err: unknown) => {
          this.readerLoading.set(false);
          const parsed = extractRfc9457Error(
            err,
            'Não foi possível carregar o catálogo dos 66 livros bíblicos.',
          );
          this.readerErrorCode.set(parsed.code);
          this.readerErrorDetail.set(parsed.detail);
        },
      });
  }

  private loadPassage(): void {
    const bookName = this.selectedBookName().trim();
    if (!bookName) {
      return;
    }
    const chapter = this.selectedChapter();
    const verse = this.selectedVerse();

    this.passageLoadSub?.unsubscribe();
    this.readerLoading.set(true);
    this.readerErrorCode.set(null);
    this.readerErrorDetail.set('');

    if (verse !== null) {
      this.passageLoadSub = this.bibleService
        .getVerse(bookName, chapter, verse, DEFAULT_BIBLE_VERSION)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.readerLoading.set(false)),
        )
        .subscribe({
          next: (res) => {
            const normalized = normalizeVersePassage(res);
            this.passage.set(normalized);
          },
          error: (err: unknown) => {
            const parsed = extractRfc9457Error(
              err,
              'Não foi possível carregar o versículo solicitado.',
            );
            this.readerErrorCode.set(parsed.code);
            this.readerErrorDetail.set(parsed.detail);
          },
        });
      return;
    }

    this.passageLoadSub = this.bibleService
      .getChapter(bookName, chapter, DEFAULT_BIBLE_VERSION)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.readerLoading.set(false)),
      )
      .subscribe({
        next: (res) => {
          const normalized = normalizeChapterPassage(res);
          this.passage.set(normalized);
          const highestVerse = normalized.verses.reduce((max, v) => Math.max(max, v.number), 0);
          this.maxChapterVerses.set(highestVerse);
        },
        error: (err: unknown) => {
          const parsed = extractRfc9457Error(
            err,
            'Não foi possível carregar o capítulo bíblico selecionado.',
          );
          this.readerErrorCode.set(parsed.code);
          this.readerErrorDetail.set(parsed.detail);
        },
      });
  }

  private syncSeo(trails: readonly NormalizedStudyTrail[]): void {
    this.seoService.update({
      title: 'Guia de Estudos & Leitor Bíblico — Lamed',
      description:
        'Consulte os 66 livros da Bíblia em português (BLIVRE) e navegue pelas trilhas de estudo temáticas da Lamed conectadas a artigos e kits de aula.',
      path: '/guia-de-estudos',
      keywords: [
        'Guia de Estudos',
        'Leitor Bíblico',
        'Trilhas de Estudo',
        'Bíblia BLIVRE',
        'Lamed148',
      ],
      jsonLd: buildGuiaJsonLd(trails),
    });
  }
}
