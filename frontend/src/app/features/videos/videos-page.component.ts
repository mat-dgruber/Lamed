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
import { JsonLdPayload, SeoService } from '../../core/seo/seo.service';
import { BundleService } from '../../core/services/bundle.service';
import {
  VideoItem,
  VideoListParams,
  VideoListResponse,
  VideoService,
} from '../../core/services/video.service';
import {
  BreadcrumbItem,
  BreadcrumbsComponent,
  ModalComponent,
  NotchedCardComponent,
  PaginationComponent,
  PillButtonComponent,
  SculptHeroComponent,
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
const YOUTUBE_CHANNEL_ID = 'UC2PYvVmcJBLt9ymvBpnXO9A';

@Component({
  selector: 'lmd-videos-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    BreadcrumbsComponent,
    SculptHeroComponent,
    NotchedCardComponent,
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
  template: `
    <div class="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 lg:px-8">
      <lmd-breadcrumbs [items]="breadcrumbs" currentPath="/videos" />

      <lmd-sculpt-hero
        title="Vídeos & Shorts — @Lamed148"
        subtitle="Aulas bíblicas completas e pílulas diárias do canal oficial @Lamed148, organizadas por trimestre e integradas aos kits de slides e PDFs."
        variant="sculpt"
      >
        <span
          sculpt-badge
          class="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[var(--text-on-sculpt)]"
        >
          Canal Oficial · {{ channelHandle }}
        </span>

        <div class="flex flex-wrap items-center gap-4 pt-1 text-sm text-[var(--text-on-sculpt)]/90">
          <span class="tabular-nums font-bold">
            {{ totalVideos() }} vídeo(s) nesta categoria
          </span>
          @if (availableQuarters().length > 0) {
            <span aria-hidden="true">·</span>
            <span class="tabular-nums font-bold">
              {{ availableQuarters().length }} trimestre(s) / playlist(s)
            </span>
          }
        </div>

        <div sculpt-actions class="flex flex-wrap items-center gap-3">
          <lmd-pill-button
            variant="amber"
            size="md"
            [href]="youtubeSubscribeUrl"
            target="_blank"
          >
            Inscrever-se no {{ channelHandle }}
          </lmd-pill-button>

          <lmd-pill-button
            variant="wine"
            size="md"
            [href]="socialLinks.youtubeJoin"
            target="_blank"
          >
            Clube de Membros
          </lmd-pill-button>
        </div>

        <aside
          sculpt-media
          aria-label="Resumo do acervo audiovisual"
          class="rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-[var(--text-body)] shadow-[var(--shadow-card)]"
        >
          <p class="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">
            Acervo YouTube
          </p>
          <p class="mt-1 text-lg font-extrabold text-[var(--text-primary)]">
            Aulas, Playlists &amp; Shorts
          </p>
          <dl class="mt-4 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
            <div>
              <dt class="text-[var(--text-muted)]">Canal</dt>
              <dd class="mt-0.5 font-bold text-[var(--text-primary)]">{{ channelHandle }}</dd>
            </div>
            <div>
              <dt class="text-[var(--text-muted)]">Playlists</dt>
              <dd class="tabular-nums mt-0.5 font-bold text-[var(--text-primary)]">
                {{ availableQuarters().length || '—' }}
              </dd>
            </div>
          </dl>
          <p class="mt-3 text-xs text-[var(--text-muted)]">
            ID do canal: <span class="font-mono">{{ channelId }}</span>
          </p>
        </aside>
      </lmd-sculpt-hero>

      <section aria-label="Filtros e galeria de vídeos" class="space-y-6">
        <div
          class="grid gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] md:grid-cols-[minmax(0,1fr)_16rem]"
        >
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
            <select
              id="videos-quarter-select"
              name="quarter_key"
              [value]="selectedQuarter()"
              (change)="onQuarterChange($event)"
              class="min-h-[48px] w-full rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-semibold text-[var(--text-primary)]"
            >
              <option value="">Todos os trimestres</option>
              @for (quarter of availableQuarters(); track quarter) {
                <option [value]="quarter">{{ formatQuarterLabel(quarter) }}</option>
              }
            </select>
          </div>
        </div>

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
            @if (activeTab() === 'aulas') {
              <ng-container *ngTemplateOutlet="videoCatalogContent" />
            }
          </lmd-tab-panel>

          <lmd-tab-panel
            id="shorts"
            label="Shorts / Pílulas"
            [badge]="activeTab() === 'shorts' ? totalVideos() : undefined"
          >
            @if (activeTab() === 'shorts') {
              <ng-container *ngTemplateOutlet="videoCatalogContent" />
            }
          </lmd-tab-panel>
        </lmd-tabs>
      </section>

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
            [attr.data-testid]="activeTab() === 'shorts' ? 'videos-grid-shorts' : 'videos-grid-aulas'"
            [class]="gridClasses()"
          >
            @for (video of videos(); track video.id) {
              <lmd-notched-card
                [title]="video.title"
                [eyebrow]="videoEyebrow(video)"
                variant="surface"
                [actionLabel]="'Assistir vídeo: ' + video.title"
                (actionClick)="openVideoModal(video)"
              >
                <div class="space-y-3">
                  <button
                    type="button"
                    (click)="openVideoModal(video)"
                    [attr.aria-label]="'Reproduzir: ' + video.title"
                    [class]="
                      video.is_short
                        ? 'group relative mx-auto block aspect-[9/16] w-full max-w-[14rem] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sculpt)]'
                        : 'group relative block aspect-video w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sculpt)]'
                    "
                  >
                    <img
                      [src]="thumbnailUrl(video.id)"
                      [alt]="'Miniatura do vídeo: ' + video.title"
                      loading="lazy"
                      decoding="async"
                      (error)="onThumbnailError(video.id)"
                      class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    <span
                      aria-hidden="true"
                      class="absolute inset-0 flex items-center justify-center bg-[var(--surface-overlay)]/30 transition-colors group-hover:bg-[var(--surface-overlay)]/45"
                    >
                      <span
                        class="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-action)] text-[var(--text-on-action)] shadow-[var(--shadow-elevated)]"
                      >
                        <svg
                          width="22"
                          height="22"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </span>
                    </span>
                  </button>

                  @if (video.playlist_title) {
                    <p class="text-xs font-medium text-[var(--text-muted)]">
                      {{ video.playlist_title }}
                    </p>
                  }
                </div>

                <div card-footer class="flex flex-wrap items-center justify-between gap-2">
                  <span class="tabular-nums text-[var(--text-muted)]">
                    {{ formatPublishedDate(video.published_at) }}
                  </span>
                  @if (video.lesson_key) {
                    <span
                      class="rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-primary)]"
                    >
                      Slides &amp; PDFs
                    </span>
                  }
                </div>
              </lmd-notched-card>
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
                    [routerLink]="linkedBundleId() ? ['/bundle', linkedBundleId()!] : '/materiais-extras'"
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
  readonly channelId = YOUTUBE_CHANNEL_ID;
  readonly youtubeSubscribeUrl = `${LAMED_SOCIAL_LINKS.youtube}?sub_confirmation=1`;

  readonly breadcrumbs: BreadcrumbItem[] = [
    { label: 'Início', url: '/' },
    { label: 'Vídeos & Shorts' },
  ];

  readonly activeTab = signal<VideoTabId>('aulas');
  readonly selectedQuarter = signal<string>('');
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
    () => this.selectedQuarter().length > 0 || this.searchTerm().trim().length > 0,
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
    if (this.isLoading()) {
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
          return this.bundleService.list({ lesson_key: lessonKey, limit: 1 }).pipe(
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
    const initialQuarter = this.route?.snapshot.queryParams['quarter_key'];
    if (typeof initialQuarter === 'string' && initialQuarter.trim().length > 0) {
      this.selectedQuarter.set(initialQuarter.trim());
    }

    const initialTab = this.route?.snapshot.queryParams['tab'];
    if (initialTab === 'shorts' || initialTab === 'aulas') {
      this.activeTab.set(initialTab);
    }

    const initialQuery = this.route?.snapshot.queryParams['q'];
    if (typeof initialQuery === 'string' && initialQuery.trim().length > 0) {
      this.searchTerm.set(initialQuery.trim());
    }

    this.syncSeo([]);
    this.loadTrigger$.next();
  }

  onTabChange(tabId: string): void {
    if (tabId !== 'aulas' && tabId !== 'shorts') {
      return;
    }
    if (this.activeTab() === tabId) {
      return;
    }
    this.activeTab.set(tabId);
    this.resetPagination();
    this.loadTrigger$.next();
  }

  onQuarterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value.trim();
    this.selectedQuarter.set(value);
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

  private buildListParams(): VideoListParams {
    const quarter = this.selectedQuarter();
    const query = this.searchTerm();
    const cursor = this.currentCursor();

    return {
      limit: PAGE_SIZE,
      only_active: true,
      is_short: this.activeTab() === 'shorts',
      ...(quarter ? { quarter_key: quarter } : {}),
      ...(query ? { q: query } : {}),
      ...(cursor ? { start_after_id: cursor } : {}),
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

    this.seoService.update({
      title: 'Vídeos & Shorts (@Lamed148) — Lamed Estudos Bíblicos',
      description:
        'Assista às aulas bíblicas completas e Shorts do canal @Lamed148 organizados por trimestre, com acesso direto aos slides e PDFs de cada lição.',
      path: '/videos',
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
      url: `${SITE_ORIGIN}/videos`,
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
