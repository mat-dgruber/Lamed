import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { catchError, EMPTY, of, Subject, switchMap, tap } from 'rxjs';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { DEFAULT_VERTICAL, type Vertical } from '../../core/models/vertical.model';
import { JsonLdPayload, SeoService } from '../../core/seo/seo.service';
import { BundleService } from '../../core/services/bundle.service';
import {
  VideoItem,
  VideoListParams,
  VideoListResponse,
  VideoService,
} from '../../core/services/video.service';
import {
  ApoieCardComponent,
  BreadcrumbItem,
  BreadcrumbsComponent,
  LmdSelectComponent,
  type LmdSelectOption,
  ModalComponent,
  PaginationComponent,
  PillButtonComponent,
  SearchBarComponent,
  StateViewComponent,
  TabPanelComponent,
  TabsComponent,
  VideoFacadeComponent,
  ViewState,
} from '../../shared/ui';

type VideoTabId = 'aulas' | 'shorts';

interface VideoListApiResponse extends VideoListResponse {
  readonly available_quarters?: readonly string[];
}

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{6,20}$/;
const PAGE_SIZE = 12;
const SITE_ORIGIN = 'https://lamed148.com.br';
const YOUTUBE_CHANNEL_HANDLE = '@Lamed148';

@Component({
  selector: 'lmd-videos-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    ApoieCardComponent,
    BreadcrumbsComponent,
    LmdSelectComponent,
    TabsComponent,
    TabPanelComponent,
    SearchBarComponent,
    VideoFacadeComponent,
    ModalComponent,
    PillButtonComponent,
    StateViewComponent,
    PaginationComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host { --videos-sticky-top: var(--app-header-height, 4.25rem); }

      .lmd-video-card {
        --check: 2.75rem;
        --gap: 0.45rem;
        --r: calc(var(--check) / 2 + var(--gap));
        --c: calc(var(--r) * 1.41421356);
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 100%;
        border: 1px solid var(--border-subtle);
        border-radius: 1rem;
        background-color: var(--bg-surface);
        padding: 1.25rem;
        transition: border-color 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
      }

      .lmd-video-card-action {
        position: absolute;
        top: 0.75rem;
        right: 0.75rem;
        z-index: 2;
        display: grid;
        place-items: center;
        width: 2.75rem;
        height: 2.75rem;
        border: 1px solid var(--border-subtle);
        border-radius: 9999px;
        background-color: var(--bg-surface-warm);
        color: var(--brand-accent);
      }

      .lmd-video-card-action:focus-visible {
        outline: 2px solid var(--brand-accent);
        outline-offset: 2px;
      }

      @supports (border-shape: polygon(0 0, 100% 0, 100% 100%)) {
        .lmd-video-card {
          border: 1.5px solid var(--border-strong);
          border-shape: polygon(round var(--r), 0 0, calc(100% - var(--c)) 0, calc(100% - var(--c) * 2) var(--c), calc(100% - var(--c)) calc(var(--c) * 2), 100% var(--c), 100% 100%, 0 100%);
        }

        .lmd-video-card-action {
          top: 0;
          right: 0;
          transform: translate(calc(50% - var(--c)), calc(var(--c) - 50%));
          background-color: var(--brand-action);
          border-color: var(--brand-action);
          color: var(--text-on-action);
        }
      }

      @media (hover: hover) {
        .lmd-video-card:hover { border-color: var(--brand-action); transform: translateY(-2px); }
        .lmd-video-card:hover .lmd-video-card-action { background-color: var(--brand-action); border-color: var(--brand-action); color: var(--text-on-action); }
      }

      .lmd-video-card button:focus-visible {
        outline: 2px solid var(--brand-accent);
        outline-offset: 2px;
      }

      .lmd-video-card-overlay { transition: background-color 180ms cubic-bezier(0.22, 1, 0.36, 1); }

      .lmd-featured .lmd-video-card-body { display: grid; gap: 1.5rem; align-items: center; }

      @media (min-width: 768px) {
        .lmd-featured .lmd-video-card-body { grid-template-columns: 1fr 1fr; }
      }

      @media (prefers-reduced-motion: reduce) {
        .lmd-video-card,
        .lmd-video-card-action,
        .lmd-video-card-overlay {
          transition-duration: 0.01ms;
        }

        .lmd-video-card:hover { transform: none; }
      }
    `,
  ],
  template: `
    <div class="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 lg:px-8">
      <lmd-breadcrumbs [items]="breadcrumbs" [currentPath]="basePath + '/videos'" />

      <header class="mx-auto max-w-2xl space-y-4 text-center">
        <p class="text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
          Canal oficial · {{ channelHandle }}
        </p>
        <h1
          class="font-serif text-4xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)] [text-wrap:balance] sm:text-5xl"
        >
          Vídeos &amp; Shorts
        </h1>
        <p class="mx-auto max-w-[56ch] text-base leading-relaxed text-[var(--text-body)] [text-wrap:pretty] sm:text-lg">
          Aulas bíblicas completas e pílulas diárias do canal oficial {{ channelHandle }}, organizadas por trimestre e integradas aos kits de slides e PDFs.
        </p>
        <p class="tabular-nums text-sm font-bold text-[var(--text-muted)]">
          {{ totalVideos() }} vídeo(s)
          @if (availableQuarters().length > 0) {
            · {{ availableQuarters().length }} trimestre(s)
          }
        </p>
        <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-3" data-testid="videos-social-cta">
          <lmd-pill-button
            variant="amber"
            size="lg"
            [href]="youtubeSubscribeUrl"
            target="_blank"
            [ariaLabel]="'Inscrever-se no canal ' + channelHandle + ' no YouTube (abre em nova aba)'"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6z" />
            </svg>
            Inscrever-se no canal
          </lmd-pill-button>

          <span class="flex flex-wrap items-center gap-2">
            <span class="text-sm font-bold text-[var(--text-muted)]">Siga também:</span>
            <lmd-pill-button
              variant="ghost"
              size="sm"
              [href]="socialLinks.instagram"
              target="_blank"
              ariaLabel="Instagram @lamed148 (abre em nova aba)"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
              </svg>
              Instagram
            </lmd-pill-button>
            <lmd-pill-button
              variant="ghost"
              size="sm"
              [href]="socialLinks.tiktok"
              target="_blank"
              ariaLabel="TikTok @lamed148 (abre em nova aba)"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
              </svg>
              TikTok
            </lmd-pill-button>
          </span>
        </div>
      </header>

      <section aria-label="Filtros e galeria de vídeos" class="space-y-6">
        @if (featuredVideo(); as featured) {
          <section aria-labelledby="videos-featured-heading" class="space-y-4">
            <div class="flex items-center justify-between gap-4">
              <h2
                id="videos-featured-heading"
                class="font-serif text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl"
              >
                Vídeo da semana em destaque
              </h2>
              <span
                class="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]"
              >
                Novidade
              </span>
            </div>
            <ng-container *ngTemplateOutlet="videoCard; context: { $implicit: featured, featured: true }" />
          </section>
        }

        <div
          data-testid="videos-toolbar"
          class="sticky top-[var(--videos-sticky-top,4.25rem)] z-[var(--z-sticky,100)] py-3"
        >
          <div class="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <lmd-tabs
              [activeTab]="activeTab()"
              ariaLabel="Categorias de vídeos do @Lamed148"
              (tabChange)="onTabChange($event)"
            >
              <lmd-tab-panel
                id="aulas"
                label="Aulas Completas"
                [badge]="activeTab() === 'aulas' ? totalVideos() : undefined"
              >
              </lmd-tab-panel>

              <lmd-tab-panel
                id="shorts"
                label="Shorts"
                [badge]="activeTab() === 'shorts' ? totalVideos() : undefined"
              >
              </lmd-tab-panel>
            </lmd-tabs>

            <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem] md:items-end">
              <lmd-search-bar
              label="Buscar vídeos por título ou lição"
              placeholder="Buscar aula, tema ou código da lição..."
              [value]="searchTerm()"
              (searchChange)="onSearchChange($event)"
              (submitted)="onSearchChange($event)"
            />

            <div class="flex flex-col justify-center gap-1">
              <label
                for="videos-quarter-select"
                class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Trimestre / Playlist
              </label>
              <lmd-select
                controlId="videos-quarter-select"
                label="Trimestre / Playlist"
                placeholder="Todos os trimestres"
                [options]="quarterSelectOptions()"
                [value]="selectedQuarter()"
                (valueChange)="onQuarterChange($event)"
              />
            </div>
            </div>
          </div>
        </div>

        <ng-container *ngTemplateOutlet="videoCatalogContent" />
      </section>

      <lmd-apoie-card data-testid="videos-apoie" />

      <ng-template #videoCatalogContent>
        <lmd-state-view
          [state]="viewState()"
          skeletonVariant="card"
          [skeletonCount]="activeTab() === 'shorts' ? 4 : 3"
          [emptyTitle]="emptyTitle()"
          [emptyDescription]="emptyDescription()"
          [emptyActionLabel]="hasActiveFilters() ? 'Limpar filtros' : null"
          errorTitle="Não foi possível carregar os vídeos"
          [errorDetail]="errorDetail()"
          [errorCode]="errorCode()"
          (emptyAction)="resetFilters()"
          (retry)="reload()"
        >
          <div
            data-videos-grid
            [attr.data-testid]="activeTab() === 'shorts' ? 'videos-grid-shorts' : 'videos-grid-aulas'"
            [class]="gridClasses()"
            [class.lmd-refreshing]="isLoading() && videos().length > 0"
            [attr.aria-busy]="isLoading() ? 'true' : null"
          >
            @for (video of gridVideos(); track video.id) {
              <ng-container *ngTemplateOutlet="videoCard; context: { $implicit: video, featured: false }" />
            }
          </div>

          @if (hasPreviousPage() || hasNextPage()) {
            <lmd-pagination
              [hasPrevious]="hasPreviousPage()"
              [hasNext]="hasNextPage()"
              [loading]="isLoading()"
              label="Paginação de vídeos"
              [pageInfo]="pageInfoLabel()"
              (previous)="goToPreviousPage()"
              (next)="goToNextPage()"
            />
          }
        </lmd-state-view>
      </ng-template>

      <ng-template #videoCard let-video let-featured="featured">
        <article
          class="lmd-video-card group h-full"
          [class.lmd-featured]="featured"
          [attr.data-testid]="featured ? 'videos-featured' : null"
        >
          <button
            type="button"
            class="lmd-video-card-action"
            [attr.aria-label]="'Assistir vídeo: ' + video.title"
            (click)="openVideoModal(video)"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="7" y1="17" x2="17" y2="7" />
              <polyline points="7 7 17 7 17 17" />
            </svg>
          </button>

          <div class="lmd-video-card-body space-y-3">
            <div class="pr-14">
              <p class="text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                {{ videoEyebrow(video) }}
              </p>
              <h3 class="mt-1 font-serif text-lg font-extrabold leading-snug text-[var(--text-primary)]">
                {{ video.title }}
              </h3>
            </div>

            <div class="space-y-3">
              <button
                type="button"
                (click)="openVideoModal(video)"
                [attr.aria-label]="'Reproduzir: ' + video.title"
                [class]="
                  video.is_short
                    ? 'group relative block aspect-[9/16] w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sculpt)]'
                    : 'group relative block aspect-video w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sculpt)]'
                "
              >
                <img
                  [src]="thumbnailUrl(video.id)"
                  [alt]="'Miniatura do vídeo: ' + video.title"
                  loading="lazy"
                  decoding="async"
                  (error)="onThumbnailError(video.id)"
                  class="h-full w-full object-cover"
                />
              <span
                  aria-hidden="true"
                  class="lmd-video-card-overlay absolute inset-0 flex items-center justify-center bg-[var(--surface-overlay)]/30 transition-colors group-hover:bg-[var(--surface-overlay)]/45"
                >
                  <span class="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-action)] text-[var(--text-on-action)] shadow-[var(--shadow-elevated)]">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </span>
                </span>
              </button>
              @if (video.playlist_title) {
                <p class="text-xs font-medium text-[var(--text-muted)]">{{ video.playlist_title }}</p>
              }
            </div>
          </div>

          <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-sm">
            <span class="tabular-nums text-[var(--text-muted)]">
              {{ formatPublishedDate(video.published_at) }}
            </span>
            @if (video.lesson_key) {
              <span class="rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-primary)]">
                Slides &amp; PDFs
              </span>
            }
          </div>
        </article>
      </ng-template>

      <lmd-modal
        [(open)]="modalOpen"
        [title]="selectedVideo()?.title ?? ''"
        [description]="modalDescription()"
        size="lg"
        (closed)="onModalClosed()"
      >
        @if (selectedVideo(); as activeVideo) {
          <div class="space-y-5">
            <lmd-video-facade
              #modalFacade
              [videoId]="activeVideo.id"
              [title]="activeVideo.title"
              [isShort]="activeVideo.is_short"
              [autoplay]="true"
            />

            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
              <div class="flex flex-wrap items-center gap-3">
                <lmd-pill-button
                  variant="amber"
                  size="md"
                  [href]="youtubeWatchUrl(activeVideo)"
                  target="_blank"
                >
                  Assistir no YouTube
                </lmd-pill-button>

                @if (activeVideo.lesson_key) {
                  <lmd-pill-button
                    variant="wine"
                    size="md"
                    [routerLink]="linkedBundleId() ? [basePath + '/bundle', linkedBundleId()!] : basePath + '/materiais-extras'"
                  >
                    Baixar Slides &amp; PDFs desta Lição ↗
                  </lmd-pill-button>
                }
              </div>

              <span class="tabular-nums text-xs text-[var(--text-muted)]">
                {{ formatPublishedDate(activeVideo.published_at) }}
              </span>
            </div>
          </div>
        }
      </lmd-modal>
    </div>
  `,
})
export class VideosPageComponent implements OnInit {
  private readonly videoService = inject(VideoService);
  private readonly bundleService = inject(BundleService);
  private readonly seoService = inject(SeoService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);

  private readonly modalFacade = viewChild<VideoFacadeComponent>('modalFacade');

  private readonly loadTrigger$ = new Subject<void>();
  private readonly lessonLookup$ = new Subject<string | null>();

  readonly socialLinks = LAMED_SOCIAL_LINKS;
  readonly channelHandle = YOUTUBE_CHANNEL_HANDLE;
  readonly youtubeSubscribeUrl = `${LAMED_SOCIAL_LINKS.youtube}?sub_confirmation=1`;

  readonly vertical: Vertical =
    (this.route?.snapshot?.data?.['vertical'] as Vertical | undefined) ?? DEFAULT_VERTICAL;
  readonly basePath = this.vertical === 'exploradores' ? '/exploradores' : '';
  readonly isExploradores = this.vertical === 'exploradores';

  readonly breadcrumbs: BreadcrumbItem[] = [
    {
      label: this.isExploradores ? 'Exploradores' : 'Início',
      url: this.isExploradores ? '/exploradores' : '/',
    },
    { label: 'Vídeos & Shorts' },
  ];

  readonly activeTab = signal<VideoTabId>('aulas');
  readonly selectedQuarter = signal<string>('');
  readonly lessonKeyFilter = signal<string>('');
  readonly searchTerm = signal<string>('');

  readonly videos = signal<readonly VideoItem[]>([]);
  readonly availableQuarters = signal<readonly string[]>([]);
  readonly totalVideos = signal<number>(0);

  readonly isLoading = signal<boolean>(true);
  readonly errorCode = signal<number | string | null>(null);
  readonly errorDetail = signal<string>('');

  readonly currentCursor = signal<string | undefined>(undefined);
  readonly nextCursor = signal<string | null>(null);
  readonly cursorHistory = signal<readonly (string | undefined)[]>([]);
  readonly pageIndex = signal<number>(0);

  readonly selectedVideo = signal<VideoItem | null>(null);
  readonly modalOpen = signal<boolean>(false);
  readonly linkedBundleId = signal<string | null>(null);

  private readonly fallbackThumbIds = signal<ReadonlySet<string>>(new Set());

  readonly hasPreviousPage = computed(() => this.pageIndex() > 0);
  readonly hasNextPage = computed(() => Boolean(this.nextCursor()));
  readonly hasActiveFilters = computed(
    () =>
      this.selectedQuarter().length > 0 ||
      this.lessonKeyFilter().length > 0 ||
      this.searchTerm().trim().length > 0,
  );

  readonly isFirstUnfilteredAulasPage = computed(
    () => this.activeTab() === 'aulas' && this.pageIndex() === 0 && !this.hasActiveFilters(),
  );

  readonly featuredVideo = computed<VideoItem | null>(() =>
    this.isFirstUnfilteredAulasPage() ? (this.videos()[0] ?? null) : null,
  );

  readonly gridVideos = computed<readonly VideoItem[]>(() =>
    this.featuredVideo() ? this.videos().slice(1) : this.videos(),
  );

  readonly pageInfoLabel = computed(
    () => `Página ${this.pageIndex() + 1} · ${this.totalVideos()} vídeo(s)`,
  );

  readonly gridClasses = computed(() =>
    this.activeTab() === 'shorts'
      ? 'grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4'
      : 'grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3',
  );

  readonly viewState = computed<ViewState>(() => {
    if (this.isLoading() && this.videos().length === 0) {
      return 'loading';
    }
    if (this.errorCode() !== null || this.errorDetail().length > 0) {
      return 'error';
    }
    if (this.videos().length === 0) {
      return 'empty';
    }
    return 'success';
  });

  readonly emptyTitle = computed(() =>
    this.activeTab() === 'shorts'
      ? 'Nenhum Short encontrado'
      : 'Nenhuma aula encontrada',
  );

  readonly emptyDescription = computed(() =>
    this.hasActiveFilters()
      ? 'Tente ajustar o trimestre selecionado ou limpar o termo de busca.'
      : 'Novos vídeos sincronizados do canal @Lamed148 aparecerão aqui em breve.',
  );

  readonly modalDescription = computed(() => {
    const video = this.selectedVideo();
    if (!video) {
      return '';
    }
    const parts: string[] = [];
    if (video.quarter_key) {
      parts.push(this.formatQuarterLabel(video.quarter_key));
    }
    if (video.playlist_title) {
      parts.push(video.playlist_title);
    }
    return parts.join(' · ');
  });

  constructor() {
    effect(() => {
      const isOpen = this.modalOpen();
      const video = this.selectedVideo();
      const facade = this.modalFacade();
      if (isOpen && video && facade && !facade.activated()) {
        facade.activate();
      }
    });

    this.loadTrigger$
      .pipe(
        tap(() => {
          this.isLoading.set(true);
          this.errorCode.set(null);
          this.errorDetail.set('');
        }),
        switchMap(() =>
          this.videoService.list(this.buildListParams()).pipe(
            catchError((err: unknown) => {
              this.handleLoadError(err);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.applyVideoResponse(res as VideoListApiResponse);
      });

    this.lessonLookup$
      .pipe(
        switchMap((lessonKey) => {
          if (!lessonKey) {
            return of(null);
          }
          return this.bundleService
            .list({ lesson_key: lessonKey, limit: 1, vertical: this.vertical })
            .pipe(
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.linkedBundleId.set(res?.items[0]?.id ?? null);
      });
  }

  ngOnInit(): void {
    this.syncSeo([]);

    if (this.route?.queryParamMap) {
      this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
        this.applyQueryParams(
          params.get('tab'),
          params.get('quarter_key'),
          params.get('lesson_key'),
          params.get('q'),
        );
      });
      return;
    }

    const qp = this.route?.snapshot?.queryParams ?? {};
    this.applyQueryParams(qp['tab'], qp['quarter_key'], qp['lesson_key'], qp['q']);
  }

  onTabChange(tabId: string): void {
    if (tabId !== 'aulas' && tabId !== 'shorts') {
      return;
    }
    if (this.activeTab() === tabId) {
      return;
    }
    this.videos.set([]);
    this.activeTab.set(tabId);
    this.resetPagination();
    this.loadTrigger$.next();
  }

  readonly quarterSelectOptions = computed<readonly LmdSelectOption[]>(() => [
    { value: '', label: 'Todos os trimestres' },
    ...this.availableQuarters().map((q) => ({
      value: q,
      label: this.formatQuarterLabel(q),
    })),
  ]);

  onQuarterChange(rawValue: string): void {
    this.selectedQuarter.set(rawValue.trim());
    this.resetPagination();
    this.loadTrigger$.next();
  }

  onSearchChange(term: string): void {
    const normalized = term.trim();
    if (this.searchTerm() === normalized) {
      return;
    }
    this.searchTerm.set(normalized);
    this.resetPagination();
    this.loadTrigger$.next();
  }

  resetFilters(): void {
    this.selectedQuarter.set('');
    this.lessonKeyFilter.set('');
    this.searchTerm.set('');
    this.resetPagination();
    this.loadTrigger$.next();
  }

  reload(): void {
    this.loadTrigger$.next();
  }

  goToNextPage(): void {
    const next = this.nextCursor();
    if (!next || this.isLoading()) {
      return;
    }
    this.cursorHistory.update((history) => [...history, this.currentCursor()]);
    this.currentCursor.set(next);
    this.pageIndex.update((p) => p + 1);
    this.loadTrigger$.next();
  }

  goToPreviousPage(): void {
    if (!this.hasPreviousPage() || this.isLoading()) {
      return;
    }
    const history = this.cursorHistory();
    const prevCursor = history[history.length - 1];
    this.cursorHistory.set(history.slice(0, -1));
    this.currentCursor.set(prevCursor);
    this.pageIndex.update((p) => Math.max(0, p - 1));
    this.loadTrigger$.next();
  }

  openVideoModal(video: VideoItem): void {
    this.selectedVideo.set(video);
    this.linkedBundleId.set(null);
    this.modalOpen.set(true);
    this.lessonLookup$.next(video.lesson_key ?? null);
  }

  onModalClosed(): void {
    this.modalOpen.set(false);
    this.selectedVideo.set(null);
    this.linkedBundleId.set(null);
    this.lessonLookup$.next(null);
  }

  thumbnailUrl(videoId: string): string {
    const safeId = this.sanitizeVideoId(videoId);
    if (!safeId) {
      return '';
    }
    const quality = this.fallbackThumbIds().has(safeId) ? 'sddefault.jpg' : 'maxresdefault.jpg';
    return `https://i.ytimg.com/vi/${safeId}/${quality}`;
  }

  onThumbnailError(videoId: string): void {
    const safeId = this.sanitizeVideoId(videoId);
    if (!safeId || this.fallbackThumbIds().has(safeId)) {
      return;
    }
    this.fallbackThumbIds.update((prev) => {
      const next = new Set(prev);
      next.add(safeId);
      return next;
    });
  }

  youtubeWatchUrl(video: VideoItem): string {
    const safeId = this.sanitizeVideoId(video.id);
    if (!safeId) {
      return this.socialLinks.youtube;
    }
    return video.is_short
      ? `https://www.youtube.com/shorts/${safeId}`
      : `https://www.youtube.com/watch?v=${safeId}`;
  }

  videoEyebrow(video: VideoItem): string {
    const parts: string[] = [video.is_short ? 'Short' : 'Aula'];
    if (video.quarter_key) {
      parts.push(video.quarter_key);
    }
    return parts.join(' · ');
  }

  formatQuarterLabel(quarterKey: string): string {
    const match = /^(\d{4})-Q([1-4])$/i.exec(quarterKey.trim());
    if (!match) {
      return quarterKey;
    }
    return `${quarterKey.toUpperCase()} (${match[2]}º Trimestre ${match[1]})`;
  }

  formatPublishedDate(isoDate: string): string {
    const parsed = new Date(isoDate);
    if (Number.isNaN(parsed.getTime())) {
      return isoDate;
    }
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(parsed);
  }

  private applyQueryParams(
    rawTab: unknown,
    rawQuarter: unknown,
    rawLessonKey: unknown,
    rawQuery: unknown,
  ): void {
    const nextTab: VideoTabId =
      rawTab === 'shorts' || rawTab === 'aulas' ? rawTab : 'aulas';
    const nextQuarter = typeof rawQuarter === 'string' ? rawQuarter.trim() : '';
    const nextLessonKey = typeof rawLessonKey === 'string' ? rawLessonKey.trim() : '';
    const nextSearch = typeof rawQuery === 'string' ? rawQuery.trim() : '';

    if (this.activeTab() !== nextTab) {
      this.videos.set([]);
      this.activeTab.set(nextTab);
    }
    this.selectedQuarter.set(nextQuarter);
    this.lessonKeyFilter.set(nextLessonKey);
    this.searchTerm.set(nextSearch);
    this.resetPagination();
    this.loadTrigger$.next();
  }

  private buildListParams(): VideoListParams {
    const quarter = this.selectedQuarter();
    const lessonKey = this.lessonKeyFilter();
    const query = this.searchTerm();
    const cursor = this.currentCursor();

    return {
      limit: PAGE_SIZE,
      only_active: true,
      is_short: this.activeTab() === 'shorts',
      ...(quarter ? { quarter_key: quarter } : {}),
      ...(lessonKey ? { lesson_key: lessonKey } : {}),
      ...(query ? { q: query } : {}),
      ...(cursor ? { start_after_id: cursor } : {}),
      vertical: this.vertical,
    };
  }

  private applyVideoResponse(res: VideoListApiResponse): void {
    const items = res.items ?? [];
    this.videos.set(items);
    this.nextCursor.set(res.next_cursor ?? null);
    this.totalVideos.set(typeof res.total === 'number' ? res.total : items.length);

    if (Array.isArray(res.available_quarters) && res.available_quarters.length > 0) {
      this.availableQuarters.set(res.available_quarters);
    } else if (this.availableQuarters().length === 0) {
      const derived = Array.from(
        new Set(
          items
            .map((v) => v.quarter_key?.trim() ?? '')
            .filter((q) => q.length > 0),
        ),
      ).sort((a, b) => b.localeCompare(a));
      if (derived.length > 0) {
        this.availableQuarters.set(derived);
      }
    }

    this.isLoading.set(false);
    this.syncSeo(items);
  }

  private handleLoadError(err: unknown): void {
    this.isLoading.set(false);
    this.videos.set([]);
    this.totalVideos.set(0);
    if (err instanceof HttpErrorResponse) {
      this.errorCode.set(err.status || 503);
      this.errorDetail.set(
        err.status === 0
          ? 'Falha de conexão com o servidor. Verifique sua internet e tente novamente.'
          : 'O catálogo de vídeos está temporariamente indisponível.',
      );
      return;
    }
    this.errorCode.set('500');
    this.errorDetail.set('Ocorreu um erro inesperado ao carregar os vídeos.');
  }

  private resetPagination(): void {
    this.currentCursor.set(undefined);
    this.nextCursor.set(null);
    this.cursorHistory.set([]);
    this.pageIndex.set(0);
  }

  private sanitizeVideoId(videoId: string): string {
    const trimmed = videoId.trim();
    return YOUTUBE_ID_PATTERN.test(trimmed) ? trimmed : '';
  }

  private syncSeo(items: readonly VideoItem[]): void {
    const firstSafeId = items.length > 0 ? this.sanitizeVideoId(items[0].id) : '';
    const ogImage = firstSafeId
      ? `https://i.ytimg.com/vi/${firstSafeId}/maxresdefault.jpg`
      : undefined;

    const brandLabel = this.isExploradores ? 'Lamed Exploradores' : 'Lamed Estudos Bíblicos';
    const videosPath = `${this.basePath}/videos`;
    this.seoService.update({
      title: `Vídeos & Shorts (@Lamed148) — ${brandLabel}`,
      description:
        'Assista às aulas bíblicas completas e Shorts do canal @Lamed148 organizados por trimestre, com acesso direto aos slides e PDFs de cada lição.',
      path: videosPath,
      image: ogImage,
      imageAlt: items[0]?.title ?? 'Canal Lamed — Estudos Bíblicos no YouTube',
      keywords: ['Lamed148', 'Estudos Bíblicos', 'Vídeos', 'Shorts', 'Escola Sabatina'],
      jsonLd: this.buildJsonLd(items),
    });
  }

  private buildJsonLd(items: readonly VideoItem[]): JsonLdPayload {
    const videoListElements = items
      .map((video, index) => {
        const safeId = this.sanitizeVideoId(video.id);
        if (!safeId) {
          return null;
        }
        return {
          '@type': 'ListItem',
          position: index + 1,
          item: {
            '@type': 'VideoObject',
            name: video.title,
            description: video.playlist_title
              ? `${video.title} — ${video.playlist_title} (@Lamed148)`
              : `${video.title} — Canal @Lamed148`,
            thumbnailUrl: [
              `https://i.ytimg.com/vi/${safeId}/maxresdefault.jpg`,
              `https://i.ytimg.com/vi/${safeId}/sddefault.jpg`,
            ],
            uploadDate: video.published_at,
            embedUrl: `https://www.youtube-nocookie.com/embed/${safeId}`,
            contentUrl: this.youtubeWatchUrl(video),
          },
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    return {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Vídeos & Shorts — Lamed (@Lamed148)',
      description:
        'Acervo audiovisual oficial do canal @Lamed148 com aulas completas e pílulas bíblicas.',
      url: `${SITE_ORIGIN}${this.basePath}/videos`,
      isPartOf: {
        '@type': 'WebSite',
        name: 'Lamed — Estudos Bíblicos',
        url: SITE_ORIGIN,
      },
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: videoListElements.length,
        itemListElement: videoListElements,
      },
    };
  }
}
