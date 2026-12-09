import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  PLATFORM_ID,
  RESPONSE_INIT,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of, Subscription } from 'rxjs';
import { SeoService } from '../../core/seo/seo.service';
import {
  ArticleDetail,
  ArticleService,
  ArticleSummary,
} from '../../core/services/article.service';
import { BibleService } from '../../core/services/bible.service';
import { BundleService, BundleSummary } from '../../core/services/bundle.service';
import { VideoItem, VideoService } from '../../core/services/video.service';
import { extractGoogleDriveFileId, GoogleDriveImagePipe } from '../../shared/pipes/google-drive-image.pipe';
import {
  BibleDrawerComponent,
  BiblePassageData,
  BreadcrumbItem,
  BreadcrumbsComponent,
  NotchedCardComponent,
  PillButtonComponent,
  ShareBarComponent,
  StateViewComponent,
  ViewState,
} from '../../shared/ui';
import { BibleReference } from '../../shared/utils/bible-reference.utils';
import {
  calculateReadingTimeMinutes,
  formatArticleDate,
  getPillarLabel,
} from './article-content.utils';
import { ArticleRichTextComponent } from './article-rich-text.component';

const SITE_ORIGIN = 'https://lamed148.com.br';
const MIN_FONT_REM = 0.875;
const MAX_FONT_REM = 1.375;
const DEFAULT_FONT_REM = 1.0625;
const FONT_STEP_REM = 0.125;

type ArticleErrorKind = 'not-found' | 'server' | null;

@Component({
  selector: 'lmd-article-detail',
  standalone: true,
  imports: [
    RouterLink,
    GoogleDriveImagePipe,
    BreadcrumbsComponent,
    PillButtonComponent,
    NotchedCardComponent,
    ShareBarComponent,
    BibleDrawerComponent,
    StateViewComponent,
    ArticleRichTextComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-reading-progress-track {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 4px;
      z-index: var(--z-sticky, 100);
      background-color: transparent;
      pointer-events: none;
    }

    .lmd-reading-progress-bar {
      width: 100%;
      height: 100%;
      transform-origin: left center;
      background-color: var(--brand-action);
      will-change: transform;
      transition: transform 80ms linear;
    }

    .lmd-article-shell[data-reading-mode='true'] {
      background-color: var(--bg-surface);
      border-radius: var(--card-radius, 1.5rem);
      padding: 1.5rem;
      box-shadow: var(--shadow-elevated);
    }

    @media (min-width: 768px) {
      .lmd-article-shell[data-reading-mode='true'] {
        padding: 2.5rem 3rem;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-reading-progress-bar {
        transition: none;
      }
    }
  `,
  template: `
    <div class="lmd-reading-progress-track">
      <div
        role="progressbar"
        aria-label="Progresso de leitura do artigo"
        aria-valuemin="0"
        aria-valuemax="100"
        [attr.aria-valuenow]="progressPercent()"
        class="lmd-reading-progress-bar"
        [style.transform]="'scaleX(' + readProgress() + ')'"
      ></div>
    </div>

    <div
      class="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8"
      [attr.data-reading-mode]="readingMode() ? 'true' : 'false'"
    >
      @if (!readingMode()) {
        <lmd-breadcrumbs [items]="breadcrumbs()" [currentPath]="currentArticlePath()" />
      }

      @if (errorKind() === 'not-found') {
        <section
          aria-labelledby="article-404-heading"
          class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center shadow-[var(--shadow-card)]"
        >
          <p class="tabular-nums text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
            Erro 404
          </p>
          <h1 id="article-404-heading" class="mt-2 font-extrabold text-[var(--text-primary)]">
            Artigo não encontrado
          </h1>
          <p class="mx-auto mt-3 max-w-md text-base text-[var(--text-body)]">
            O estudo solicitado não existe, foi arquivado ou teve seu endereço alterado.
          </p>
          <div class="mt-6 flex justify-center">
            <lmd-pill-button routerLink="/artigos" variant="amber">
              Explorar todos os artigos
            </lmd-pill-button>
          </div>
        </section>
      } @else {
        <lmd-state-view
          [state]="viewState()"
          skeletonVariant="reader"
          [skeletonCount]="1"
          errorTitle="Não foi possível carregar o artigo"
          [errorDetail]="errorDetail()"
          [errorCode]="errorCode()"
          (retry)="retryLoad()"
        >
          @if (article(); as art) {
            <article
              #articleBody
              class="lmd-article-shell mx-auto max-w-4xl space-y-8"
              [attr.data-reading-mode]="readingMode() ? 'true' : 'false'"
            >
              <header class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="flex flex-wrap items-center gap-2">
                    @if (art.pillar) {
                      <a
                        [routerLink]="['/artigos']"
                        [queryParams]="{ pillar: art.pillar }"
                        class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] bg-[var(--bg-surface-warm)] px-3.5 text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)] hover:underline"
                      >
                        {{ pillarLabel(art.pillar) }}
                      </a>
                    }
                    @if (art.series_id) {
                      <a
                        [routerLink]="['/artigos']"
                        [queryParams]="{ series_id: art.series_id }"
                        class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-subtle)] px-3 text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Série: {{ art.series_id }}
                      </a>
                    }
                  </div>

                  <div
                    role="group"
                    aria-label="Controles de leitura"
                    class="flex flex-wrap items-center gap-2"
                  >
                    <button
                      type="button"
                      data-font-decrease
                      aria-label="Diminuir tamanho da fonte"
                      [disabled]="!canDecreaseFont()"
                      (click)="decreaseFont()"
                      class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      A-
                    </button>

                    <span
                      class="tabular-nums min-w-[3.25rem] text-center text-xs font-bold text-[var(--text-muted)]"
                      aria-live="polite"
                    >
                      {{ fontScalePercent() }}%
                    </span>

                    <button
                      type="button"
                      data-font-increase
                      aria-label="Aumentar tamanho da fonte"
                      [disabled]="!canIncreaseFont()"
                      (click)="increaseFont()"
                      class="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      A+
                    </button>

                    <button
                      type="button"
                      data-reading-mode-toggle
                      [attr.aria-pressed]="readingMode()"
                      (click)="toggleReadingMode()"
                      class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] border px-4 text-sm font-bold transition-colors"
                      [class.bg-[var(--brand-action)]]="readingMode()"
                      [class.text-[var(--text-on-action)]]="readingMode()"
                      [class.border-[var(--brand-action)]]="readingMode()"
                      [class.bg-[var(--bg-surface)]]="!readingMode()"
                      [class.text-[var(--text-primary)]]="!readingMode()"
                      [class.border-[var(--border-strong)]]="!readingMode()"
                    >
                      {{ readingMode() ? 'Sair do Modo Leitura' : 'Modo Leitura' }}
                    </button>
                  </div>
                </div>

                <h1 class="font-extrabold tracking-tight text-[var(--text-primary)]">
                  {{ art.title }}
                </h1>

                @if (art.subtitle) {
                  <p class="reading-measure text-lg leading-relaxed text-[var(--text-muted)] sm:text-xl">
                    {{ art.subtitle }}
                  </p>
                }

                <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-[var(--border-subtle)] py-3 text-sm text-[var(--text-muted)]">
                  <a
                    [routerLink]="['/artigos']"
                    [queryParams]="{ author: art.author }"
                    class="font-bold text-[var(--text-primary)] hover:underline"
                  >
                    {{ art.author }}
                  </a>

                  @if (formatDate(art.published_at); as publishedLabel) {
                    <span aria-hidden="true">·</span>
                    <time [attr.datetime]="art.published_at" class="tabular-nums">
                      {{ publishedLabel }}
                    </time>
                  }

                  <span aria-hidden="true">·</span>
                  <span class="tabular-nums font-medium">
                    {{ readingTime(art) }} min de leitura
                  </span>
                </div>

                @if ((art.books?.length ?? 0) > 0 || art.tags.length > 0) {
                  <div class="flex flex-wrap items-center gap-2">
                    @for (book of art.books ?? []; track book) {
                      <a
                        [routerLink]="['/artigos']"
                        [queryParams]="{ book: book }"
                        class="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3 text-xs font-bold text-[var(--text-primary)] hover:underline"
                      >
                        {{ book }}
                      </a>
                    }
                    @for (tag of art.tags; track tag) {
                      <span
                        class="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-muted)]"
                      >
                        #{{ tag }}
                      </span>
                    }
                  </div>
                }
              </header>

              @if (art.cover_image && !readingMode()) {
                <figure class="overflow-hidden rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]">
                  <img
                    data-cover-image
                    [src]="art.cover_image | googleDriveImage"
                    [alt]="art.title"
                    fetchpriority="high"
                    decoding="async"
                    class="aspect-video w-full object-cover"
                  />
                </figure>
              }

              @if ((art.highlights?.length ?? 0) > 0) {
                <aside
                  aria-label="Destaques do estudo"
                  class="reading-measure rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-5"
                >
                  <h2 class="text-base font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    Destaques do estudo
                  </h2>
                  <ul class="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--text-primary)]">
                    @for (item of art.highlights ?? []; track $index) {
                      <li>{{ item }}</li>
                    }
                  </ul>
                </aside>
              }

              <lmd-article-rich-text
                [content]="art.content"
                [fontSizeRem]="fontSizeRem()"
                (bibleReferenceClick)="openBibleReference($event)"
              />

              @if (art.lesson_key && !readingMode()) {
                <section
                  data-lesson-cross-link
                  aria-label="Materiais da lição vinculada"
                  class="rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] p-6 shadow-[var(--shadow-card)]"
                >
                  <p class="tabular-nums text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    Lição {{ art.lesson_key }} · Estudo Integrado
                  </p>
                  <h2 class="mt-1 text-xl font-extrabold text-[var(--text-primary)]">
                    Continue estudando esta lição
                  </h2>
                  <p class="mt-1 text-sm text-[var(--text-body)]">
                    Acesse a aula em vídeo e o pacote de slides, infográficos e PDFs correspondentes.
                  </p>

                  <div class="mt-4 flex flex-wrap items-center gap-3">
                    <lmd-pill-button
                      [routerLink]="bundleRouterLink()"
                      [attr.data-bundle-link]="resolvedBundle()?.id ?? null"
                      variant="amber"
                      size="md"
                    >
                      {{ resolvedBundle() ? 'Abrir Slides & PDFs (' + resolvedBundle()!.title + ')' : 'Slides & PDFs da Lição' }}
                    </lmd-pill-button>

                    <a
                      [routerLink]="['/videos']"
                      [queryParams]="videoQueryParams()"
                      class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-canvas)]"
                    >
                      {{ resolvedVideo() ? 'Assistir Aula: ' + resolvedVideo()!.title : 'Assistir Aula em Vídeo' }}
                    </a>
                  </div>
                </section>
              }

              <section
                aria-label="Compartilhar este artigo"
                class="space-y-3 border-t border-[var(--border-subtle)] pt-6"
              >
                <h2 class="text-base font-extrabold text-[var(--text-primary)]">
                  Compartilhe este estudo
                </h2>
                <lmd-share-bar
                  [title]="art.title"
                  [url]="canonicalArticleUrl()"
                  [text]="art.summary"
                />
              </section>
            </article>

            @if (relatedArticles().length > 0 && !readingMode()) {
              <section
                data-related-articles
                aria-labelledby="related-articles-heading"
                class="mt-12 space-y-5 border-t border-[var(--border-subtle)] pt-8"
              >
                <h2 id="related-articles-heading" class="text-2xl font-extrabold text-[var(--text-primary)]">
                  Artigos relacionados
                </h2>
                <div class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  @for (rel of relatedArticles(); track rel.id) {
                    <lmd-notched-card
                      variant="surface"
                      [eyebrow]="pillarLabel(rel.pillar)"
                      [title]="rel.title"
                      [actionRouterLink]="['/article', rel.slug || rel.id]"
                      [actionLabel]="'Ler artigo relacionado: ' + rel.title"
                    >
                      <p class="line-clamp-3 text-[var(--text-body)]">{{ rel.summary }}</p>
                      <div card-footer class="tabular-nums text-xs text-[var(--text-muted)]">
                        {{ rel.author }} · {{ readingTime(rel) }} min de leitura
                      </div>
                    </lmd-notched-card>
                  }
                </div>
              </section>
            }
          }
        </lmd-state-view>
      }
    </div>

    <lmd-bible-drawer
      [(open)]="bibleDrawerOpen"
      [reference]="selectedReferenceLabel()"
      [passage]="biblePassage()"
      [loading]="bibleLoading()"
      [error]="bibleError()"
      (retry)="retryBiblePassage()"
    />
  `,
})
export class ArticleDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly articleService = inject(ArticleService);
  private readonly bibleService = inject(BibleService);
  private readonly bundleService = inject(BundleService);
  private readonly videoService = inject(VideoService);
  private readonly seoService = inject(SeoService);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  private readonly articleBodyRef = viewChild<ElementRef<HTMLElement>>('articleBody');

  readonly article = signal<ArticleDetail | null>(null);
  readonly relatedArticles = signal<readonly ArticleSummary[]>([]);
  readonly resolvedBundle = signal<BundleSummary | null>(null);
  readonly resolvedVideo = signal<VideoItem | null>(null);

  readonly loading = signal<boolean>(true);
  readonly errorKind = signal<ArticleErrorKind>(null);
  readonly errorCode = signal<number | string | null>(null);
  readonly errorDetail = signal<string>('');

  readonly readingMode = signal<boolean>(false);
  readonly fontSizeRem = signal<number>(DEFAULT_FONT_REM);
  readonly readProgress = signal<number>(0);

  readonly bibleDrawerOpen = signal<boolean>(false);
  readonly selectedReference = signal<BibleReference | null>(null);
  readonly biblePassage = signal<BiblePassageData | null>(null);
  readonly bibleLoading = signal<boolean>(false);
  readonly bibleError = signal<string | null>(null);

  private currentArticleId = '';
  private articleLoadSub: Subscription | null = null;
  private bibleLoadSub: Subscription | null = null;

  readonly viewState = computed<ViewState>(() => {
    if (this.loading() && !this.article()) {
      return 'loading';
    }
    if (this.errorKind() === 'server') {
      return 'error';
    }
    if (!this.article()) {
      return 'empty';
    }
    return 'success';
  });

  readonly breadcrumbs = computed<BreadcrumbItem[]>(() => {
    const art = this.article();
    return [
      { label: 'Início', url: '/' },
      { label: 'Artigos', url: '/artigos' },
      { label: art?.title ?? 'Artigo' },
    ];
  });

  readonly currentArticlePath = computed(() => {
    const art = this.article();
    const identifier = art?.slug || art?.id || this.currentArticleId;
    return identifier ? `/article/${identifier}` : '/artigos';
  });

  readonly canonicalArticleUrl = computed(() => `${SITE_ORIGIN}${this.currentArticlePath()}`);

  readonly canDecreaseFont = computed(() => this.fontSizeRem() > MIN_FONT_REM + 0.001);
  readonly canIncreaseFont = computed(() => this.fontSizeRem() < MAX_FONT_REM - 0.001);
  readonly fontScalePercent = computed(() =>
    Math.round((this.fontSizeRem() / DEFAULT_FONT_REM) * 100),
  );
  readonly progressPercent = computed(() => Math.round(this.readProgress() * 100));

  readonly selectedReferenceLabel = computed(() => this.selectedReference()?.raw ?? '');

  readonly bundleRouterLink = computed<unknown[]>(() => {
    const bundle = this.resolvedBundle();
    return bundle ? ['/bundle', bundle.id] : ['/materiais-extras'];
  });

  readonly videoQueryParams = computed<Record<string, string>>(() => {
    const lessonKey = this.article()?.lesson_key ?? '';
    const video = this.resolvedVideo();
    const params: Record<string, string> = { lesson_key: lessonKey };
    if (video) {
      params['video'] = video.id;
    }
    return params;
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.articleLoadSub?.unsubscribe();
      this.bibleLoadSub?.unsubscribe();
    });
  }

  ngOnInit(): void {
    this.setupScrollProgress();

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id')?.trim() ?? '';
      if (!id) {
        this.applyNotFoundState();
        return;
      }
      this.currentArticleId = id;
      this.loadArticle(id);
    });
  }

  pillarLabel(pillar: string | null | undefined): string {
    return getPillarLabel(pillar);
  }

  readingTime(art: ArticleSummary & { content?: string }): number {
    return calculateReadingTimeMinutes(art.content ?? art.summary, art.reading_time_minutes);
  }

  formatDate(isoDate: string | null | undefined): string {
    return formatArticleDate(isoDate);
  }

  toggleReadingMode(): void {
    this.readingMode.update((active) => !active);
  }

  decreaseFont(): void {
    if (!this.canDecreaseFont()) {
      return;
    }
    this.fontSizeRem.update((size) => Math.max(MIN_FONT_REM, Number((size - FONT_STEP_REM).toFixed(4))));
  }

  increaseFont(): void {
    if (!this.canIncreaseFont()) {
      return;
    }
    this.fontSizeRem.update((size) => Math.min(MAX_FONT_REM, Number((size + FONT_STEP_REM).toFixed(4))));
  }

  retryLoad(): void {
    if (this.currentArticleId) {
      this.loadArticle(this.currentArticleId);
    }
  }

  openBibleReference(ref: BibleReference): void {
    this.selectedReference.set(ref);
    this.bibleDrawerOpen.set(true);
    this.fetchBiblePassage(ref);
  }

  retryBiblePassage(): void {
    const current = this.selectedReference();
    if (current) {
      this.fetchBiblePassage(current);
    }
  }

  private fetchBiblePassage(ref: BibleReference): void {
    this.bibleLoadSub?.unsubscribe();
    this.bibleLoading.set(true);
    this.bibleError.set(null);
    this.biblePassage.set(null);

    if (ref.verseEnd === null) {
      this.bibleLoadSub = this.bibleService
        .getVerse(ref.book, ref.chapter, ref.verseStart)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.bibleLoading.set(false)),
        )
        .subscribe({
          next: (res) => {
            this.biblePassage.set({
              reference: ref.raw,
              version: res.version,
              verses: [{ number: res.verse, text: res.text }],
            });
          },
          error: () => {
            this.bibleError.set(
              'Não foi possível carregar este versículo. Verifique a conexão e tente novamente.',
            );
          },
        });
      return;
    }

    const endVerse = ref.verseEnd;
    this.bibleLoadSub = this.bibleService
      .getChapter(ref.book, ref.chapter)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.bibleLoading.set(false)),
      )
      .subscribe({
        next: (res) => {
          const filtered = res.verses.filter(
            (v) => v.verse >= ref.verseStart && v.verse <= endVerse,
          );
          const versesToDisplay = filtered.length > 0 ? filtered : res.verses;
          this.biblePassage.set({
            reference: ref.raw,
            version: res.version,
            verses: versesToDisplay.map((v) => ({ number: v.verse, text: v.text })),
          });
        },
        error: () => {
          this.bibleError.set(
            'Não foi possível carregar esta passagem bíblica. Tente novamente em instantes.',
          );
        },
      });
  }

  private loadArticle(idOrSlug: string): void {
    this.articleLoadSub?.unsubscribe();
    this.loading.set(true);
    this.errorKind.set(null);
    this.errorCode.set(null);
    this.errorDetail.set('');
    this.article.set(null);
    this.relatedArticles.set([]);
    this.resolvedBundle.set(null);
    this.resolvedVideo.set(null);
    this.readProgress.set(0);

    this.articleLoadSub = this.articleService
      .getById(idOrSlug)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (detail) => {
          this.article.set(detail);
          this.updateSeo(detail);
          this.loadCompanionContent(detail);
        },
        error: (err: unknown) => {
          const status = err instanceof HttpErrorResponse ? err.status : 503;
          if (status === 404) {
            this.applyNotFoundState();
            return;
          }
          this.applyServerErrorState(status || 503);
        },
      });
  }

  private loadCompanionContent(detail: ArticleDetail): void {
    const lessonKey = detail.lesson_key?.trim();
    const bundle$ = lessonKey
      ? this.bundleService
          .list({ lesson_key: lessonKey, limit: 1 })
          .pipe(catchError(() => of(null)))
      : of(null);
    const video$ = lessonKey
      ? this.videoService
          .list({ lesson_key: lessonKey, limit: 1 })
          .pipe(catchError(() => of(null)))
      : of(null);
    const related$ = this.articleService
      .list({ pillar: detail.pillar || undefined, limit: 4 })
      .pipe(catchError(() => of(null)));

    forkJoin([bundle$, video$, related$])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([bundleRes, videoRes, relatedRes]) => {
        this.resolvedBundle.set(bundleRes?.items?.[0] ?? null);
        this.resolvedVideo.set(videoRes?.items?.[0] ?? null);
        const filteredRelated = (relatedRes?.items ?? [])
          .filter((item) => item.id !== detail.id)
          .slice(0, 3);
        this.relatedArticles.set(filteredRelated);
      });
  }

  private applyNotFoundState(): void {
    this.loading.set(false);
    this.errorKind.set('not-found');
    this.errorCode.set(404);
    this.article.set(null);

    if (this.responseInit) {
      this.responseInit.status = 404;
    }

    this.seoService.update({
      title: 'Artigo não encontrado — Lamed',
      description: 'O artigo solicitado não foi encontrado no acervo do Lamed.',
      path: `/article/${this.currentArticleId || 'nao-encontrado'}`,
      noindex: true,
      jsonLd: null,
    });
  }

  private applyServerErrorState(status: number): void {
    this.loading.set(false);
    this.errorKind.set('server');
    this.errorCode.set(status);
    this.errorDetail.set(
      'Ocorreu uma instabilidade temporária ao carregar este estudo. Tente novamente em instantes.',
    );

    if (this.responseInit) {
      this.responseInit.status = 503;
      this.responseInit.headers = {
        ...(this.responseInit.headers as Record<string, string> | undefined),
        'Cache-Control': 'no-store',
      };
    }

    this.seoService.update({
      title: 'Serviço temporariamente indisponível — Lamed',
      description: 'Não foi possível carregar o artigo neste momento.',
      path: `/article/${this.currentArticleId || ''}`,
      noindex: true,
      jsonLd: null,
    });
  }

  private updateSeo(detail: ArticleDetail): void {
    const resolvedCover = this.resolveCoverImageUrl(detail.cover_image);
    const articlePath = `/article/${encodeURIComponent(detail.slug || detail.id)}`;
    const canonicalUrl = `${SITE_ORIGIN}${articlePath}`;
    const keywords = Array.from(new Set([...(detail.tags ?? []), ...(detail.books ?? [])]));

    const articleSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: detail.title,
      description: detail.summary || detail.subtitle || detail.title,
      datePublished: detail.published_at,
      dateModified: detail.updated_at ?? detail.published_at,
      author: {
        '@type': 'Person',
        name: detail.author,
      },
      publisher: {
        '@type': 'Organization',
        name: 'Lamed — Estudos Bíblicos',
        url: SITE_ORIGIN,
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
    };

    if (resolvedCover) {
      articleSchema['image'] = [resolvedCover];
    }
    if (keywords.length > 0) {
      articleSchema['keywords'] = keywords.join(', ');
    }

    this.seoService.update({
      title: `${detail.title} — Lamed`,
      description: detail.summary || detail.subtitle || detail.title,
      path: articlePath,
      type: 'article',
      image: resolvedCover ?? undefined,
      imageAlt: detail.title,
      publishedTime: detail.published_at,
      modifiedTime: detail.updated_at ?? detail.published_at,
      author: detail.author,
      keywords,
      twitterCard: 'summary_large_image',
      jsonLd: articleSchema,
    });
  }

  private resolveCoverImageUrl(raw: string | null | undefined): string | null {
    if (!raw?.trim()) {
      return null;
    }
    const driveId = extractGoogleDriveFileId(raw.trim());
    return driveId ? `https://lh3.googleusercontent.com/d/${driveId}` : raw.trim();
  }

  private setupScrollProgress(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const win = this.document.defaultView;
    if (!win) {
      return;
    }

    const updateProgress = () => {
      const el = this.articleBodyRef()?.nativeElement;
      if (!el) {
        const docEl = this.document.documentElement;
        const maxScroll = Math.max(1, docEl.scrollHeight - win.innerHeight);
        this.readProgress.set(Math.min(1, Math.max(0, win.scrollY / maxScroll)));
        return;
      }

      const rect = el.getBoundingClientRect();
      const totalScrollable = Math.max(1, el.offsetHeight - win.innerHeight);
      const consumed = Math.max(0, -rect.top);
      this.readProgress.set(Math.min(1, Math.max(0, consumed / totalScrollable)));
    };

    win.addEventListener('scroll', updateProgress, { passive: true });
    this.destroyRef.onDestroy(() => {
      win.removeEventListener('scroll', updateProgress);
    });
  }
}
