import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  RESPONSE_INIT,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AnalyticsService } from '../../core/analytics/analytics.service';
import type { Vertical } from '../../core/models/vertical.model';
import { JsonLdPayload, SeoService } from '../../core/seo/seo.service';
import {
  BundleDetail,
  BundleResource,
  BundleService,
} from '../../core/services/bundle.service';
import {
  ApoieCardComponent,
  BreadcrumbItem,
  BreadcrumbsComponent,
  ModalComponent,
  PillButtonComponent,
  ShareBarComponent,
  StateViewComponent,
  VideoFacadeComponent,
  ViewState,
} from '../../shared/ui';
import {
  BibleTextSegment,
  splitTextWithBibleReferences,
} from '../../shared/utils/bible-reference.utils';
import {
  formatBundleDate,
  getResourceTypeLabel,
  resolveBundleThumbnail,
  resolveAudioSource,
  resolveResourcePreview,
  splitTextWithLinks,
} from './bundle-ui.utils';

const SITE_ORIGIN = 'https://lamed148.com.br';
const GALLERY_TYPES = new Set(['infografico', 'mapa_mental']);

type ParagraphSegment =
  | BibleTextSegment
  | { readonly type: 'link'; readonly href: string; readonly label: string };

interface ArticleParagraph {
  readonly segments: readonly ParagraphSegment[];
}

@Component({
  selector: 'lmd-bundle-detail',
  standalone: true,
  imports: [
    RouterLink,
    BreadcrumbsComponent,
    VideoFacadeComponent,
    PillButtonComponent,
    ModalComponent,
    ShareBarComponent,
    StateViewComponent,
    ApoieCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:px-6 lg:px-8">
      <lmd-breadcrumbs [items]="breadcrumbs()" [currentPath]="currentPath()" />

      <lmd-state-view
        [state]="viewState()"
        skeletonVariant="reader"
        [skeletonCount]="1"
        errorTitle="Não foi possível carregar o kit da aula"
        [errorDetail]="errorMessage()"
        [errorCode]="errorCode()"
        (retry)="reloadCurrent()"
      >
        @if (bundle(); as current) {
          <article class="space-y-8">
            <header
              class="space-y-4 rounded-[44px_14px_46px_16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8"
            >
              @if (formatMeta(current); as meta) {
                <p data-bundle-meta class="tabular-nums text-sm text-[var(--text-body)]">
                  {{ meta }}
                </p>
              }

              <h1
                style="view-transition-name: lmd-item-title"
                class="text-balance font-extrabold tracking-tight text-[var(--text-primary)]"
              >
                {{ current.title }}
              </h1>

              <div class="flex flex-wrap items-center justify-between gap-4 pt-2">
                @if (current.zip_url) {
                  <lmd-pill-button
                    data-bundle-zip
                    variant="amber"
                    size="lg"
                    [href]="current.zip_url"
                    target="_blank"
                    ariaLabel="Baixar Tudo (.ZIP)"
                    (clicked)="trackZipDownload(current)"
                  >
                    Baixar Tudo (.ZIP)
                  </lmd-pill-button>
                } @else {
                  <p data-zip-fallback class="text-sm text-[var(--text-body)]">
                    Pacote .ZIP indisponível para este kit.
                    <a
                      [routerLink]="[]"
                      fragment="recursos-individuais"
                      class="inline-flex min-h-[44px] items-center font-bold text-[var(--brand-accent)] underline underline-offset-4"
                      >ver downloads individuais ↓</a
                    >
                  </p>
                }

                <lmd-share-bar
                  [compact]="true"
                  [title]="current.title"
                  [url]="canonicalUrl()"
                  [text]="current.description"
                />
              </div>
            </header>

            <div class="grid gap-6 lg:items-start lg:grid-cols-[1.6fr_1fr]">
              @if (current.video_id) {
                <section
                  aria-labelledby="bundle-video-heading"
                  class="space-y-3"
                  [class.lg:col-span-2]="audioResources().length === 0"
                >
                  <h2 id="bundle-video-heading" class="text-xl font-extrabold text-[var(--text-primary)]">
                    Videoaula do Kit
                  </h2>
                  <lmd-video-facade [videoId]="current.video_id" [title]="current.title" />
                </section>
              }

              @if (audioResources().length > 0) {
                <section aria-labelledby="bundle-audio-heading" class="space-y-4">
                  <h2
                    id="bundle-audio-heading"
                    class="text-xl font-extrabold text-[var(--text-primary)]"
                  >
                    Áudio &amp; Podcast de Estudo
                  </h2>
                  <div class="grid gap-4">
                    @for (audio of audioResources(); track audio.url) {
                      <div
                        class="space-y-3 rounded-[44px_14px_46px_16px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6"
                      >
                        <div class="flex flex-wrap items-center justify-between gap-3">
                          <div class="flex items-center gap-2.5">
                            <span
                              class="rounded-full bg-[var(--bg-surface-warm)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]"
                            >
                              Áudio
                            </span>
                            <h3 class="text-base font-bold text-[var(--text-primary)]">
                              {{ audio.title }}
                            </h3>
                          </div>

                          <a
                            [href]="resolveAudioSource(audio.url)"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
                          >
                            Baixar áudio
                          </a>
                        </div>

                        <audio
                          controls
                          preload="none"
                          [src]="resolveAudioSource(audio.url)"
                          [attr.aria-label]="'Ouvir áudio: ' + audio.title"
                          class="w-full"
                        >
                          Seu navegador não suporta o player de áudio embutido.
                        </audio>
                      </div>
                    }
                  </div>
                </section>
              }
            </div>

            <div id="recursos-individuais" class="space-y-8">
              @if (galleryResources().length > 0) {
                <section aria-labelledby="bundle-gallery-heading" class="space-y-4">
                  <h2
                    id="bundle-gallery-heading"
                    class="text-xl font-extrabold text-[var(--text-primary)]"
                  >
                    Infográficos &amp; Mapas Mentais
                  </h2>

                  <div class="grid items-start gap-5 sm:grid-cols-2">
                    @for (item of galleryResources(); track item.url; let idx = $index) {
                      <figure
                        data-gallery-item
                        [class]="galleryFigureClass(idx)"
                      >
                        <button
                          type="button"
                          (click)="openLightbox(item)"
                          [attr.aria-label]="'Ampliar imagem: ' + item.title"
                          class="group relative block w-full overflow-hidden bg-[var(--bg-surface-warm)] text-left"
                        >
                          <img
                            [src]="resolveGalleryImage(item)"
                            [alt]="item.title"
                            loading="lazy"
                            decoding="async"
                            class="w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                            [class]="galleryImageClass(idx)"
                          />
                          <span
                            class="absolute bottom-3 right-3 rounded-full bg-[var(--bg-sculpt)] px-3 py-1 text-xs font-bold text-[var(--text-on-sculpt)]"
                          >
                            Ampliar
                          </span>
                        </button>

                        <figcaption class="flex flex-wrap items-center justify-between gap-3 p-4">
                          <div class="space-y-1">
                            <span
                              class="inline-block rounded-full bg-[var(--bg-surface-warm)] px-2.5 py-0.5 text-xs font-bold text-[var(--brand-accent)]"
                            >
                              {{ getTypeLabel(item.type) }}
                            </span>
                            <p class="text-sm font-bold text-[var(--text-primary)]">
                              {{ item.title }}
                            </p>
                          </div>

                          <a
                            [href]="item.url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
                          >
                            Baixar imagem
                          </a>
                        </figcaption>
                      </figure>
                    }
                  </div>
                </section>
              }

              @if (documentResources().length > 0) {
                <section aria-labelledby="bundle-docs-heading" class="space-y-4">
                  <h2
                    id="bundle-docs-heading"
                    class="text-xl font-extrabold text-[var(--text-primary)]"
                  >
                    Documentos, Slides &amp; Guias
                  </h2>

                  <ul
                    data-documents-list
                    class="divide-y divide-[var(--border-subtle)] rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  >
                    @for (doc of documentResources(); track doc.url) {
                      <li class="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-6">
                        <div class="flex min-w-0 items-center gap-3">
                          <span
                            aria-hidden="true"
                            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface-warm)] text-[var(--brand-accent)]"
                          >
                            @switch (doc.type) {
                              @case ('slides') {
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                  <rect x="3" y="4" width="18" height="12" rx="2" />
                                  <path d="M12 16v4" />
                                  <path d="M8 20h8" />
                                </svg>
                              }
                              @case ('video') {
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                  <rect x="2" y="6" width="14" height="12" rx="2" />
                                  <path d="m22 8-6 4 6 4z" />
                                </svg>
                              }
                              @case ('guia') {
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                  <path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2z" />
                                  <path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z" />
                                </svg>
                              }
                              @default {
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                  <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
                                  <polyline points="14 3 14 9 20 9" />
                                  <line x1="8" y1="13" x2="16" y2="13" />
                                  <line x1="8" y1="17" x2="13" y2="17" />
                                </svg>
                              }
                            }
                          </span>
                          <div class="min-w-0">
                            <p class="font-bold text-[var(--text-primary)]">{{ doc.title }}</p>
                            <p class="text-xs text-[var(--text-muted)]">
                              {{ getTypeLabel(doc.type) }}
                            </p>
                          </div>
                        </div>

                        <a
                          [href]="doc.url"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-5 text-sm font-bold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] hover:text-[var(--text-on-sculpt)]"
                        >
                          Abrir / Baixar
                        </a>
                      </li>
                    }
                  </ul>
                </section>
              }

              @if (current.related_video_urls && current.related_video_urls.length > 0) {
                <section aria-labelledby="bundle-related-videos-heading" class="space-y-4">
                  <h2
                    id="bundle-related-videos-heading"
                    class="text-xl font-extrabold text-[var(--text-primary)]"
                  >
                    Vídeos Complementares
                  </h2>

                  <ul
                    data-related-videos
                    class="divide-y divide-[var(--border-subtle)] rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  >
                    @for (videoUrl of current.related_video_urls; track videoUrl; let idx = $index) {
                      <li class="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-6">
                        <div class="flex min-w-0 items-center gap-3">
                          <span
                            aria-hidden="true"
                            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface-warm)] text-xs font-extrabold text-[var(--brand-accent)]"
                          >
                            {{ idx + 1 }}
                          </span>
                          <p class="font-bold text-[var(--text-primary)]">
                            Vídeo complementar {{ idx + 1 }}
                          </p>
                        </div>

                        <a
                          [href]="videoUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-5 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
                        >
                          Assistir ↗
                        </a>
                      </li>
                    }
                  </ul>
                </section>
              }
            </div>

            @if (articleParagraphs().length > 0 || current.article_url) {
              <section
                aria-labelledby="bundle-notes-heading"
                class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8"
              >
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <h2
                    id="bundle-notes-heading"
                    class="text-xl font-extrabold text-[var(--text-primary)]"
                  >
                    Resumo &amp; Referências Bíblicas
                  </h2>

                  @if (current.article_url) {
                    @if (isInternalUrl(current.article_url)) {
                      <a
                        [routerLink]="current.article_url"
                        class="inline-flex min-h-[44px] items-center font-bold text-[var(--brand-accent)] underline underline-offset-4"
                      >
                        Ler artigo completo →
                      </a>
                    } @else {
                      <a
                        [href]="current.article_url"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex min-h-[44px] items-center font-bold text-[var(--brand-accent)] underline underline-offset-4"
                      >
                        Ler artigo completo ↗
                      </a>
                    }
                  }
                </div>

                @if (articleParagraphs().length > 0) {
                  <div class="reading-measure space-y-4 text-base leading-[1.75] text-[var(--text-body)]">
                    @for (paragraph of articleParagraphs(); track $index) {
                      <p>
                        @for (seg of paragraph.segments; track $index) {
                          @if (seg.type === 'link') {
                            <a
                              [href]="seg.href"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="font-semibold text-[var(--brand-accent)] underline underline-offset-2"
                              >{{ seg.label }}<span aria-hidden="true"> ↗</span
                              ><span class="sr-only"> (abre em nova aba)</span></a
                            >
                          } @else if (seg.type === 'reference' && seg.reference) {
                            <span
                              [attr.data-bible-ref]="seg.text"
                              class="inline rounded px-1 font-bold text-[var(--brand-accent)]"
                            >
                              {{ seg.text }}
                            </span>
                          } @else {
                            <span>{{ seg.text }}</span>
                          }
                        }
                      </p>
                    }
                  </div>
                }
              </section>
            }

            <div class="overflow-hidden rounded-[14px_44px_14px_44px]">
              <lmd-apoie-card compact />
            </div>
          </article>
        }
      </lmd-state-view>

      <lmd-modal
        [(open)]="lightboxOpen"
        [title]="activeGalleryItem()?.title ?? 'Visualizar material'"
        size="xl"
        (closed)="lightboxZoomed.set(false)"
      >
        @if (activeGalleryItem(); as activeItem) {
          <div class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                data-lightbox-zoom
                [attr.aria-pressed]="lightboxZoomed() ? 'true' : 'false'"
                (click)="toggleLightboxZoom()"
                class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                {{ lightboxZoomed() ? 'Ajustar à tela (100%)' : 'Aplicar zoom (150%)' }}
              </button>

              <a
                [href]="activeItem.url"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-5 text-sm font-bold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] hover:text-[var(--text-on-sculpt)]"
              >
                Baixar original
              </a>
            </div>

            <div class="max-h-[70dvh] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
              <img
                [src]="resolveGalleryImage(activeItem)"
                [alt]="activeItem.title"
                class="mx-auto block rounded-lg transition-transform duration-200"
                [class.max-w-full]="!lightboxZoomed()"
                [class.w-[150%]]="lightboxZoomed()"
                [class.max-w-none]="lightboxZoomed()"
              />
            </div>
          </div>
        }
      </lmd-modal>

    </div>
  `,
})
export class BundleDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly bundleService = inject(BundleService);
  private readonly seoService = inject(SeoService);
  private readonly analytics = inject(AnalyticsService);

  trackZipDownload(bundle: BundleDetail): void {
    this.analytics.trackEvent('bundle_zip_download', {
      bundle_id: bundle.id,
      bundle_title: bundle.title,
      lesson_key: bundle.lesson_key ?? '',
    });
  }
  private readonly destroyRef = inject(DestroyRef);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });
  private bundleLoadSub: Subscription | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.bundleLoadSub?.unsubscribe();
    });
  }

  readonly bundleId = signal<string>('');
  readonly bundle = signal<BundleDetail | null>(null);
  readonly viewState = signal<ViewState>('loading');
  readonly errorMessage = signal<string>('');
  readonly errorCode = signal<number | null>(null);

  readonly lightboxOpen = signal<boolean>(false);
  readonly lightboxZoomed = signal<boolean>(false);
  readonly activeGalleryItem = signal<BundleResource | null>(null);


  readonly currentPath = computed(() => {
    const prefix = this.getExpectedVertical() === 'exploradores' ? '/exploradores' : '';
    return this.bundleId() ? `${prefix}/bundle/${this.bundleId()}` : `${prefix}/bundle`;
  });

  readonly canonicalUrl = computed(() => `${SITE_ORIGIN}${this.currentPath()}`);

  readonly breadcrumbs = computed<BreadcrumbItem[]>(() => {
    const current = this.bundle();
    const prefix = this.getExpectedVertical() === 'exploradores' ? '/exploradores' : '';
    return [
      { label: 'Início', url: prefix || '/' },
      { label: 'Materiais Extras', url: `${prefix}/materiais-extras` },
      { label: current?.title ?? 'Kit da Aula' },
    ];
  });

  readonly audioResources = computed(() =>
    (this.bundle()?.resources ?? []).filter((item) => item.type === 'audio'),
  );

  readonly galleryResources = computed(() =>
    (this.bundle()?.resources ?? []).filter((item) => GALLERY_TYPES.has(item.type)),
  );

  readonly documentResources = computed(() =>
    (this.bundle()?.resources ?? []).filter(
      (item) => item.type !== 'audio' && !GALLERY_TYPES.has(item.type),
    ),
  );

  readonly articleParagraphs = computed<readonly ArticleParagraph[]>(() => {
    const content = this.bundle()?.article_content?.trim();
    if (!content) {
      return [];
    }
    return content
      .split(/\n{2,}|\r?\n/)
      .map((paragraph) => paragraph.trim())
      .filter((paragraph) => paragraph.length > 0)
      .map((paragraph) => ({
        segments: splitTextWithBibleReferences(paragraph).flatMap<ParagraphSegment>((seg) =>
          seg.type === 'text' ? splitTextWithLinks(seg.text) : [seg],
        ),
      }));
  });

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const id = params.get('id')?.trim() ?? '';
        this.bundleId.set(id);
        if (id) {
          this.loadBundle(id);
        } else {
          this.errorCode.set(404);
          this.errorMessage.set('Identificador do kit não informado.');
          this.viewState.set('error');
        }
      });
  }

  reloadCurrent(): void {
    const id = this.bundleId();
    if (id) {
      this.loadBundle(id);
    }
  }

  openLightbox(resource: BundleResource): void {
    this.activeGalleryItem.set(resource);
    this.lightboxZoomed.set(false);
    this.lightboxOpen.set(true);
  }

  toggleLightboxZoom(): void {
    this.lightboxZoomed.update((current) => !current);
  }

  resolveGalleryImage(resource: BundleResource): string {
    return resolveResourcePreview(resource);
  }

  galleryFigureClass(idx: number): string {
    const base =
      'flex flex-col justify-between overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)]';
    return idx % 2 === 1
      ? `${base} rounded-[40px_18px_18px_40px]`
      : `${base} rounded-[var(--card-radius)]`;
  }

  galleryImageClass(idx: number): string {
    return idx % 2 === 1 ? 'aspect-[4/5]' : 'aspect-[16/10]';
  }

  resolveAudioSource = resolveAudioSource;

  formatMeta(bundle: BundleDetail): string {
    const parts = [
      bundle.week_number ? `Semana ${bundle.week_number}` : '',
      formatBundleDate(bundle.published_at),
    ].filter((part) => part.length > 0);
    return parts.join(' · ');
  }

  getTypeLabel(type: string): string {
    return getResourceTypeLabel(type);
  }

  isInternalUrl(url: string): boolean {
    return url.startsWith('/') && !url.startsWith('//');
  }

  private loadBundle(id: string): void {
    this.bundleLoadSub?.unsubscribe();
    this.viewState.set('loading');
    this.errorMessage.set('');
    this.errorCode.set(null);

    this.bundleLoadSub = this.bundleService
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          const detailVertical: Vertical = detail.vertical ?? 'adolescentes';
          const expectedVertical = this.getExpectedVertical();
          if (detailVertical !== expectedVertical) {
            const identifier = encodeURIComponent(detail.id);
            const canonicalPath =
              detailVertical === 'exploradores'
                ? `/exploradores/bundle/${identifier}`
                : `/bundle/${identifier}`;
            if (this.responseInit) {
              this.responseInit.status = 301;
              const h = new Headers(this.responseInit.headers);
              h.set('Location', canonicalPath);
              h.set('Cache-Control', 'public, max-age=300');
              this.responseInit.headers = h;
              return;
            }
            void this.router.navigateByUrl(canonicalPath, { replaceUrl: true });
            return;
          }

          this.bundle.set(detail);
          this.viewState.set('success');
          this.updateSeo(detail);
        },
        error: (err: unknown) => {
          this.handleLoadError(err);
        },
      });
  }

  private getExpectedVertical(): Vertical {
    return (this.route.snapshot?.data?.['vertical'] as Vertical | undefined) ?? 'adolescentes';
  }

  private applySsr503(): void {
    if (this.responseInit) {
      this.responseInit.status = 503;
      const h = new Headers(this.responseInit.headers);
      h.set('Cache-Control', 'no-store');
      this.responseInit.headers = h;
    }
  }

  private handleLoadError(err: unknown): void {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 404) {
        this.errorCode.set(404);
        this.errorMessage.set('Este kit de materiais extras não foi encontrado.');
        if (this.responseInit) {
          this.responseInit.status = 404;
        }
      } else {
        this.errorCode.set(err.status || 503);
        this.errorMessage.set(
          'Serviço temporariamente indisponível ao carregar o kit da aula.',
        );
        this.applySsr503();
      }
    } else {
      this.errorCode.set(503);
      this.errorMessage.set('Falha inesperada ao carregar o kit da aula.');
      this.applySsr503();
    }

    this.viewState.set('error');
  }

  private updateSeo(detail: BundleDetail): void {
    const prefix = this.getExpectedVertical() === 'exploradores' ? '/exploradores' : '';
    const bundlePath = `${prefix}/bundle/${encodeURIComponent(detail.id)}`;
    const canonical = `${SITE_ORIGIN}${bundlePath}`;
    const thumb = resolveBundleThumbnail(detail.thumbnail_url, detail.video_id) || undefined;

    const learningResource: JsonLdPayload = {
      '@context': 'https://schema.org',
      '@type': 'LearningResource',
      name: detail.title,
      description: detail.description,
      url: canonical,
      inLanguage: 'pt-BR',
      datePublished: detail.published_at,
      dateModified: detail.updated_at ?? detail.published_at,
      learningResourceType: detail.resource_types,
      ...(detail.author
        ? {
            author: {
              '@type': 'Person',
              name: detail.author,
            },
          }
        : {}),
      ...(thumb ? { image: thumb } : {}),
    };

    const schemas: JsonLdPayload[] = [learningResource];

    if (detail.video_id) {
      schemas.push({
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: detail.title,
        description: detail.description,
        thumbnailUrl: `https://i.ytimg.com/vi/${detail.video_id}/maxresdefault.jpg`,
        embedUrl: `https://www.youtube-nocookie.com/embed/${detail.video_id}`,
        uploadDate: detail.published_at,
      });
    }

    this.seoService.update({
      title: `${detail.title} — Materiais Extras | Lamed`,
      description: detail.description,
      path: bundlePath,
      canonicalUrl: canonical,
      image: thumb,
      imageAlt: `Capa do kit ${detail.title}`,
      type: 'article',
      publishedTime: detail.published_at,
      modifiedTime: detail.updated_at ?? detail.published_at,
      author: detail.author ?? undefined,
      keywords: detail.resource_types,
      jsonLd: schemas,
    });
  }
}
