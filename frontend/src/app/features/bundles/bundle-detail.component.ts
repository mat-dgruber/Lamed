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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { JsonLdPayload, SeoService } from '../../core/seo/seo.service';
import { BibleService } from '../../core/services/bible.service';
import {
  BundleDetail,
  BundleResource,
  BundleService,
} from '../../core/services/bundle.service';
import {
  BibleDrawerComponent,
  BiblePassageData,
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
  BibleReference,
  BibleTextSegment,
  splitTextWithBibleReferences,
} from '../../shared/utils/bible-reference.utils';
import {
  formatBundleDate,
  formatBundleEyebrow,
  getResourceTypeLabel,
  resolveBundleThumbnail,
  resolveResourcePreview,
} from './bundle-ui.utils';

const SITE_ORIGIN = 'https://lamed148.com.br';
const GALLERY_TYPES = new Set(['infografico', 'mapa_mental']);

interface ArticleParagraph {
  readonly segments: readonly BibleTextSegment[];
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
    BibleDrawerComponent,
    ShareBarComponent,
    StateViewComponent,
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
              class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8"
            >
              <div class="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span
                  class="tabular-nums rounded-full bg-[var(--bg-surface-warm)] px-3 py-1 uppercase tracking-wider text-[var(--brand-accent)]"
                >
                  {{ formatEyebrow(current) }}
                </span>

                @if (current.week_number) {
                  <span
                    class="tabular-nums rounded-full border border-[var(--border-subtle)] px-3 py-1 text-[var(--text-muted)]"
                  >
                    Semana {{ current.week_number }}
                  </span>
                }

                @if (formatDate(current.published_at); as dateText) {
                  <span class="text-[var(--text-muted)]">{{ dateText }}</span>
                }
              </div>

              <h1 class="text-balance font-extrabold tracking-tight text-[var(--text-primary)]">
                {{ current.title }}
              </h1>

              <p class="reading-measure text-base leading-relaxed text-[var(--text-body)] sm:text-lg">
                {{ current.description }}
              </p>

              @if (current.author) {
                <p class="text-sm font-bold text-[var(--text-muted)]">
                  Por {{ current.author }}
                </p>
              }

              <div class="flex flex-wrap items-center justify-between gap-4 pt-2">
                @if (current.zip_url) {
                  <lmd-pill-button
                    data-bundle-zip
                    variant="amber"
                    size="lg"
                    [href]="current.zip_url"
                    target="_blank"
                    ariaLabel="Baixar Tudo (.ZIP)"
                  >
                    Baixar Tudo (.ZIP)
                  </lmd-pill-button>
                } @else {
                  <div
                    data-zip-fallback
                    class="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] p-4 text-sm text-[var(--text-body)]"
                  >
                    <p class="font-bold text-[var(--text-primary)]">
                      Pacote único .ZIP indisponível para este kit legado
                    </p>
                    <p class="mt-1">
                      Você pode baixar todos os arquivos individuais diretamente nas seções
                      abaixo.
                    </p>
                    <a
                      href="#recursos-individuais"
                      class="mt-2 inline-flex min-h-[44px] items-center font-bold text-[var(--brand-accent)] underline underline-offset-4"
                    >
                      Ir para downloads individuais ↓
                    </a>
                  </div>
                }

                <lmd-share-bar
                  [title]="current.title"
                  [url]="canonicalUrl()"
                  [text]="current.description"
                />
              </div>
            </header>

            @if (current.video_id) {
              <section aria-labelledby="bundle-video-heading" class="space-y-3">
                <h2 id="bundle-video-heading" class="text-xl font-extrabold text-[var(--text-primary)]">
                  Videoaula do Kit
                </h2>
                <lmd-video-facade [videoId]="current.video_id" [title]="current.title" />
              </section>
            }

            <div id="recursos-individuais" class="space-y-8">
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
                        class="space-y-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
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
                            [href]="audio.url"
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
                          [src]="audio.url"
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

              @if (galleryResources().length > 0) {
                <section aria-labelledby="bundle-gallery-heading" class="space-y-4">
                  <h2
                    id="bundle-gallery-heading"
                    class="text-xl font-extrabold text-[var(--text-primary)]"
                  >
                    Infográficos &amp; Mapas Mentais
                  </h2>

                  <div class="grid gap-5 sm:grid-cols-2">
                    @for (item of galleryResources(); track item.url) {
                      <figure
                        data-gallery-item
                        class="flex flex-col justify-between overflow-hidden rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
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
                            class="aspect-[16/10] w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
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
                            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface-warm)] text-xs font-extrabold uppercase text-[var(--brand-accent)]"
                          >
                            {{ getTypeLabel(doc.type) }}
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
                          @if (seg.type === 'reference' && seg.reference) {
                            <button
                              type="button"
                              [attr.data-bible-ref]="seg.text"
                              [attr.aria-label]="'Ler referência bíblica ' + seg.text"
                              (click)="openBibleReference(seg.reference)"
                              class="inline rounded px-1 font-bold text-[var(--brand-accent)] underline decoration-2 underline-offset-4 transition-colors hover:bg-[var(--bg-surface-warm)]"
                            >
                              {{ seg.text }}
                            </button>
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

            @if (current.related_video_urls && current.related_video_urls.length > 0) {
              <section aria-labelledby="bundle-related-videos-heading" class="space-y-3">
                <h2
                  id="bundle-related-videos-heading"
                  class="text-lg font-extrabold text-[var(--text-primary)]"
                >
                  Vídeos Complementares
                </h2>
                <ul class="flex flex-wrap gap-3">
                  @for (videoUrl of current.related_video_urls; track videoUrl; let idx = $index) {
                    <li>
                      <a
                        [href]="videoUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
                      >
                        Assistir vídeo complementar {{ idx + 1 }} ↗
                      </a>
                    </li>
                  }
                </ul>
              </section>
            }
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

      <lmd-bible-drawer
        [(open)]="bibleDrawerOpen"
        [reference]="selectedBibleLabel()"
        [passage]="biblePassage()"
        [loading]="bibleLoading()"
        [error]="bibleError()"
        (retry)="retryBibleLookup()"
      />
    </div>
  `,
})
export class BundleDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly bundleService = inject(BundleService);
  private readonly bibleService = inject(BibleService);
  private readonly seoService = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  readonly bundleId = signal<string>('');
  readonly bundle = signal<BundleDetail | null>(null);
  readonly viewState = signal<ViewState>('loading');
  readonly errorMessage = signal<string>('');
  readonly errorCode = signal<number | null>(null);

  readonly lightboxOpen = signal<boolean>(false);
  readonly lightboxZoomed = signal<boolean>(false);
  readonly activeGalleryItem = signal<BundleResource | null>(null);

  readonly bibleDrawerOpen = signal<boolean>(false);
  readonly selectedBibleRef = signal<BibleReference | null>(null);
  readonly biblePassage = signal<BiblePassageData | null>(null);
  readonly bibleLoading = signal<boolean>(false);
  readonly bibleError = signal<string | null>(null);

  readonly currentPath = computed(() =>
    this.bundleId() ? `/bundle/${this.bundleId()}` : '/bundle',
  );

  readonly canonicalUrl = computed(() => `${SITE_ORIGIN}${this.currentPath()}`);

  readonly breadcrumbs = computed<BreadcrumbItem[]>(() => {
    const current = this.bundle();
    return [
      { label: 'Início', url: '/' },
      { label: 'Materiais Extras', url: '/materiais-extras' },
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
        segments: splitTextWithBibleReferences(paragraph),
      }));
  });

  readonly selectedBibleLabel = computed(() => this.selectedBibleRef()?.raw ?? '');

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

  openBibleReference(ref: BibleReference): void {
    this.selectedBibleRef.set(ref);
    this.bibleDrawerOpen.set(true);
    this.fetchBiblePassage(ref);
  }

  retryBibleLookup(): void {
    const ref = this.selectedBibleRef();
    if (ref) {
      this.fetchBiblePassage(ref);
    }
  }

  formatEyebrow(bundle: BundleDetail): string {
    return formatBundleEyebrow(bundle);
  }

  formatDate(isoDate: string): string {
    return formatBundleDate(isoDate);
  }

  getTypeLabel(type: string): string {
    return getResourceTypeLabel(type);
  }

  isInternalUrl(url: string): boolean {
    return url.startsWith('/');
  }

  private loadBundle(id: string): void {
    this.viewState.set('loading');
    this.errorMessage.set('');
    this.errorCode.set(null);

    this.bundleService
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.bundle.set(detail);
          this.viewState.set('success');
          this.updateSeo(detail);
        },
        error: (err: unknown) => {
          this.handleLoadError(err);
        },
      });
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
        if (this.responseInit) {
          this.responseInit.status = 503;
          this.responseInit.headers = {
            ...(this.responseInit.headers as Record<string, string> | undefined),
            'Cache-Control': 'no-store',
          };
        }
      }
    } else {
      this.errorCode.set(503);
      this.errorMessage.set('Falha inesperada ao carregar o kit da aula.');
      if (this.responseInit) {
        this.responseInit.status = 503;
        this.responseInit.headers = {
          ...(this.responseInit.headers as Record<string, string> | undefined),
          'Cache-Control': 'no-store',
        };
      }
    }

    this.viewState.set('error');
  }

  private fetchBiblePassage(ref: BibleReference): void {
    this.bibleLoading.set(true);
    this.bibleError.set(null);
    this.biblePassage.set(null);

    if (ref.verseEnd === null) {
      this.bibleService
        .getVerse(ref.book, ref.chapter, ref.verseStart)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (res) => {
            this.biblePassage.set({
              reference: ref.raw,
              version: res.version,
              verses: [{ number: res.verse, text: res.text }],
            });
            this.bibleLoading.set(false);
          },
          error: () => {
            this.bibleError.set('Não foi possível localizar esta passagem bíblica.');
            this.bibleLoading.set(false);
          },
        });
      return;
    }

    this.bibleService
      .getChapter(ref.book, ref.chapter)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          const endVerse = ref.verseEnd ?? ref.verseStart;
          const filtered = res.verses
            .filter((v) => v.verse >= ref.verseStart && v.verse <= endVerse)
            .map((v) => ({ number: v.verse, text: v.text }));

          this.biblePassage.set({
            reference: ref.raw,
            version: res.version,
            verses: filtered,
          });
          this.bibleLoading.set(false);
        },
        error: () => {
          this.bibleError.set('Não foi possível localizar esta passagem bíblica.');
          this.bibleLoading.set(false);
        },
      });
  }

  private updateSeo(detail: BundleDetail): void {
    const canonical = `${SITE_ORIGIN}/bundle/${encodeURIComponent(detail.id)}`;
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
      path: `/bundle/${detail.id}`,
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
