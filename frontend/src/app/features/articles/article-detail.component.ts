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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of, Subscription } from 'rxjs';
import type { Vertical } from '../../core/models/vertical.model';
import { SeoService } from '../../core/seo/seo.service';
import {
  ArticleDetail,
  ArticleService,
  ArticleSummary,
} from '../../core/services/article.service';
import { BundleService, BundleSummary } from '../../core/services/bundle.service';
import { VideoItem, VideoService } from '../../core/services/video.service';
import { extractGoogleDriveFileId, GoogleDriveImagePipe } from '../../shared/pipes/google-drive-image.pipe';
import {
  ApoieCardComponent,
  BreadcrumbItem,
  BreadcrumbsComponent,
  ModalComponent,
  PillButtonComponent,
  ShareBarComponent,
  StateViewComponent,
  ViewState,
} from '../../shared/ui';
import {
  ArticleTocItem,
  calculateReadingTimeMinutes,
  extractArticleToc,
  formatArticleDate,
  getAuthorAvatar,
  getAuthorInitials,
  getAuthorProfile,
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
    ModalComponent,
    PillButtonComponent,
    ShareBarComponent,
    StateViewComponent,
    ArticleRichTextComponent,
    ApoieCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-related-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 1px solid var(--border-subtle);
      border-radius: 1rem;
      background: var(--bg-surface);
      padding: 1.25rem;
      transition: border-color 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @media (hover: hover) {
      .lmd-related-card:hover {
        border-color: var(--brand-action);
        transform: translateY(-2px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-related-card {
        transition-duration: 0.01ms;
      }

      .lmd-related-card:hover {
        transform: none;
      }
    }

    .lmd-reading-progress-track {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      z-index: 120;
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

    .lmd-article-shell {
      transition:
        background-color 220ms cubic-bezier(0.22, 1, 0.36, 1),
        padding 220ms cubic-bezier(0.22, 1, 0.36, 1),
        border-color 220ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .lmd-article-shell[data-reading-mode='true'] {
      background-color: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-radius: 1rem;
      padding: 1.5rem;
    }

    @media (min-width: 768px) {
      .lmd-article-shell[data-reading-mode='true'] {
        padding: 2.5rem 3rem;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-reading-progress-bar,
      .lmd-article-shell {
        transition: none;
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
      class="w-full space-y-6"
      [attr.data-reading-mode]="readingMode() ? 'true' : 'false'"
    >
      @if (!readingMode()) {
        <lmd-breadcrumbs [items]="breadcrumbs()" [currentPath]="currentArticlePath()" />
      }

      @if (errorKind() === 'not-found') {
        <section
          aria-labelledby="article-404-heading"
          class="mx-auto max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center"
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
            <lmd-pill-button [routerLink]="verticalPrefix() + '/artigos'" variant="amber">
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
            <div
              [class]="
                !readingMode() && tocItems().length >= 2
                  ? 'w-full grid grid-cols-1 items-start gap-10 xl:grid-cols-[minmax(0,1fr)_18.5rem] xl:gap-12'
                  : 'mx-auto max-w-4xl'
              "
            >
            <article
              #articleBody
              class="lmd-article-shell w-full space-y-8"
              [attr.data-reading-mode]="readingMode() ? 'true' : 'false'"
            >
              <header class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="flex flex-wrap items-center gap-2">
                    @if (art.pillar) {
                      <a
                        [routerLink]="[verticalPrefix() + '/artigos']"
                        [queryParams]="{ pillar: art.pillar }"
                        class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] bg-[var(--bg-surface-warm)] px-3.5 text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)] hover:underline"
                      >
                        {{ pillarLabel(art.pillar) }}
                      </a>
                    }
                    @if (art.series_id) {
                      <a
                        [routerLink]="[verticalPrefix() + '/artigos']"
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
                    class="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
                  >
                    <button
                      type="button"
                      data-font-decrease
                      aria-label="Diminuir tamanho da fonte"
                      [disabled]="!canDecreaseFont()"
                      (click)="decreaseFont()"
                      class="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full px-2.5 text-sm font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      A-
                    </button>

                    <span
                      class="tabular-nums min-w-[3rem] text-center text-xs font-bold text-[var(--text-muted)]"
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
                      class="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full px-2.5 text-sm font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      A+
                    </button>

                    <button
                      type="button"
                      data-reading-mode-toggle
                      [attr.aria-pressed]="readingMode()"
                      (click)="toggleReadingMode()"
                      class="inline-flex min-h-[40px] items-center gap-2 rounded-full px-3.5 text-xs font-extrabold transition-colors sm:text-sm"
                      [class.bg-[var(--brand-action)]]="readingMode()"
                      [class.text-[var(--text-on-action)]]="readingMode()"
                      [class.bg-[var(--bg-surface-warm)]]="!readingMode()"
                      [class.text-[var(--text-primary)]]="!readingMode()"
                    >
                      {{ readingMode() ? 'Sair do Modo Leitura' : 'Modo Leitura' }}
                    </button>

                    @if (!readingMode()) {
                      <button
                        type="button"
                        aria-label="Ir para opções de compartilhamento"
                        (click)="scrollToShare()"
                        class="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-xs font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                        </svg>
                        <span class="hidden sm:inline">Compartilhar</span>
                      </button>
                    }
                  </div>
                </div>

                <h1
                  style="view-transition-name: lmd-item-title"
                  class="font-serif text-[clamp(2rem,3.4vw,3rem)] font-extrabold leading-[1.12] tracking-[-0.02em] text-[var(--text-primary)] [text-wrap:balance]"
                >
                  {{ art.title }}
                </h1>

                @if (art.subtitle) {
                  <p class="reading-measure text-lg leading-relaxed text-[var(--text-muted)] [text-wrap:pretty] sm:text-xl">
                    {{ art.subtitle }}
                  </p>
                }

                <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-[var(--border-subtle)] py-3 text-sm text-[var(--text-muted)]">
                  <button
                    type="button"
                    data-author-profile-open
                    (click)="authorProfileOpen.set(true)"
                    class="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] py-1 pl-1 pr-3 font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                  >
                    @if (authorAvatar(art.author); as avatarUrl) {
                      <img
                        [src]="avatarUrl"
                        [alt]="''"
                        width="32"
                        height="32"
                        class="h-8 w-8 rounded-full object-cover"
                      />
                    } @else {
                      <span
                        class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--lamed-wine-800)] text-xs font-extrabold text-[#fffaf2]"
                      >
                        {{ authorInitials(art.author) }}
                      </span>
                    }
                    <span>{{ art.author }}</span>
                    <span class="text-[var(--brand-accent)]">Sobre quem escreveu</span>
                  </button>

                  @if (formatDate(art.published_at); as publishedLabel) {
                    <time [attr.datetime]="art.published_at" class="tabular-nums font-medium">
                      {{ publishedLabel }}
                    </time>
                  }

                  <span aria-hidden="true">·</span>
                  <span class="tabular-nums font-medium">
                    {{ readingTime(art) }} min de leitura
                  </span>
                </div>
              </header>

              @if (art.cover_image && !readingMode()) {
                <figure class="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]">
                  <img
                    data-cover-image
                    [src]="art.cover_image | googleDriveImage"
                    [alt]="art.title"
                    fetchpriority="high"
                    decoding="async"
                    (error)="onCoverError($event)"
                    class="aspect-[16/9] w-full object-cover"
                  />
                </figure>
              }

              @if ((art.highlights?.length ?? 0) > 0) {
                <aside
                  aria-label="Destaques do estudo"
                  class="reading-measure rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-5"
                >
                  <h2 class="text-sm font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    Destaques do estudo
                  </h2>
                  <ul class="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 pl-5 text-sm leading-relaxed text-[var(--text-primary)] sm:grid-cols-2">
                    @for (item of art.highlights ?? []; track $index) {
                      <li class="list-disc">{{ item }}</li>
                    }
                  </ul>
                </aside>
              }

              <lmd-article-rich-text
                [content]="art.content"
                [fontSizeRem]="fontSizeRem()"
              />

              @if (((art.books?.length ?? 0) > 0 || art.tags.length > 0) && !readingMode()) {
                <div class="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-5">
                  @for (book of art.books ?? []; track book) {
                    <a
                      [routerLink]="[verticalPrefix() + '/artigos']"
                      [queryParams]="{ book: book }"
                      class="inline-flex min-h-[36px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3 text-xs font-bold text-[var(--text-primary)] hover:underline"
                    >
                      {{ book }}
                    </a>
                  }
                  @for (tag of art.tags; track tag) {
                    <span
                      class="inline-flex items-center rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]"
                    >
                      #{{ tag }}
                    </span>
                  }
                </div>
              }

              @if (art.lesson_key && !readingMode()) {
                <section
                  data-lesson-cross-link
                  aria-label="Materiais da lição vinculada"
                  class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-6"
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
                      [routerLink]="[verticalPrefix() + '/videos']"
                      [queryParams]="videoQueryParams()"
                      class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-canvas)]"
                    >
                      {{ resolvedVideo() ? 'Assistir Aula: ' + resolvedVideo()!.title : 'Assistir Aula em Vídeo' }}
                    </a>
                  </div>
                </section>
              }

              <section
                id="article-share-section"
                aria-labelledby="article-share-heading"
                class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-5 sm:p-6"
              >
                <div class="flex flex-wrap items-start justify-between gap-4">
                  <div class="max-w-md space-y-1">
                    <h2 id="article-share-heading" class="text-lg font-extrabold text-[var(--text-primary)]">
                      Compartilhe este estudo
                    </h2>
                    <p class="text-sm leading-relaxed text-[var(--text-muted)]">
                      Envie a reflexão para alguém que também gostaria de estudar este tema.
                    </p>
                  </div>
                  <lmd-share-bar
                    [title]="art.title"
                    [url]="canonicalArticleUrl()"
                    [text]="art.summary"
                  />
                </div>
              </section>

              <lmd-apoie-card compact />
            </article>

            @if (!readingMode() && tocItems().length >= 2) {
              <aside
                aria-label="Sumário e progresso do estudo"
                class="hidden xl:sticky xl:top-24 xl:block xl:space-y-4 xl:rounded-2xl xl:border xl:border-[var(--border-subtle)] xl:bg-[var(--bg-surface)] xl:p-5"
              >
                <div class="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3 text-xs">
                  <span class="font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    Neste estudo
                  </span>
                  <span class="tabular-nums font-bold text-[var(--text-muted)]">
                    {{ progressPercent() }}% · {{ remainingMinutes() }} min
                  </span>
                </div>

                <nav aria-label="Tópicos do artigo" class="space-y-1">
                  @for (item of tocItems(); track item.id) {
                    <a
                      [routerLink]="currentArticlePath()"
                      [fragment]="item.id"
                      [queryParamsHandling]="'preserve'"
                      [class]="
                        item.level === 3
                          ? 'block rounded-lg py-1.5 pl-4 pr-2 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-warm)] hover:text-[var(--text-primary)]'
                          : 'block rounded-lg px-2 py-1.5 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] hover:text-[var(--brand-accent)]'
                      "
                    >
                      {{ item.text }}
                    </a>
                  }
                </nav>

                <div class="border-t border-[var(--border-subtle)] pt-3">
                  <button
                    type="button"
                    (click)="scrollToShare()"
                    class="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-full bg-[var(--brand-action)] px-4 text-xs font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)]"
                  >
                    Compartilhar estudo →
                  </button>
                </div>
              </aside>
            }
            </div>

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
                    <article class="lmd-related-card group h-full">
                      <div class="space-y-3">
                        <div class="pr-2">
                          <p class="text-[11px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                            {{ pillarLabel(rel.pillar) }}
                          </p>
                          <h3 class="mt-1 font-serif text-lg font-extrabold leading-snug text-[var(--text-primary)]">
                            <a
                              [routerLink]="[verticalPrefix() + '/article', rel.slug || rel.id]"
                              class="transition-colors group-hover:text-[var(--brand-accent)]"
                            >
                              {{ rel.title }}
                            </a>
                          </h3>
                        </div>
                        <a
                          [routerLink]="[verticalPrefix() + '/article', rel.slug || rel.id]"
                          class="block aspect-[16/9] w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]"
                          [attr.aria-label]="'Ler artigo relacionado: ' + rel.title"
                        >
                          <img
                            [src]="(rel.cover_image | googleDriveImage) || '/assets/brand/Fundo_Lamed-total.png'"
                            [alt]="'Capa do artigo: ' + rel.title"
                            loading="lazy"
                            decoding="async"
                            (error)="onCoverError($event)"
                            class="h-full w-full object-cover"
                          />
                        </a>
                        <p class="line-clamp-3 text-sm leading-relaxed text-[var(--text-body)]">
                          {{ rel.summary }}
                        </p>
                      </div>
                      <div class="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
                        <span class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] py-0.5 pl-0.5 pr-2.5 font-bold text-[var(--text-primary)]">
                          @if (authorAvatar(rel.author); as avatarUrl) {
                            <img [src]="avatarUrl" [alt]="''" width="20" height="20" loading="lazy" class="h-5 w-5 rounded-full object-cover" />
                          } @else {
                            <span class="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--lamed-wine-800)] text-[9px] font-extrabold text-[#fffaf2]">
                              {{ authorInitials(rel.author) }}
                            </span>
                          }
                          <span>{{ rel.author }}</span>
                        </span>
                        <div class="tabular-nums flex items-center gap-2">
                          <span>{{ readingTime(rel) }} min</span>
                          @if (formatDate(rel.published_at); as formattedDate) {
                            <span aria-hidden="true">·</span>
                            <time [attr.datetime]="rel.published_at">{{ formattedDate }}</time>
                          }
                        </div>
                      </div>
                    </article>
                  }
                </div>
              </section>
            }
          }
        </lmd-state-view>
      }
    </div>

    @if (article(); as art) {
      <lmd-modal
        [(open)]="authorProfileOpen"
        [title]="authorProfile(art.author).name"
        [description]="authorProfile(art.author).role"
        size="md"
      >
        <div data-author-profile class="space-y-4">
          <div class="flex items-center gap-4">
            @if (authorProfile(art.author).photoUrl; as photoUrl) {
              <img
                [src]="photoUrl"
                [alt]="''"
                width="72"
                height="72"
                class="h-[72px] w-[72px] rounded-full object-cover"
              />
            } @else {
              <span class="inline-flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[var(--lamed-wine-800)] text-lg font-extrabold text-[#fffaf2]">
                {{ authorInitials(art.author) }}
              </span>
            }
            <div>
              <p class="text-lg font-extrabold text-[var(--text-primary)]">
                {{ authorProfile(art.author).name }}
              </p>
              <p class="text-sm text-[var(--text-muted)]">{{ authorProfile(art.author).role }}</p>
            </div>
          </div>
          <p class="leading-relaxed text-[var(--text-body)]">{{ authorProfile(art.author).bio }}</p>
          @if (authorProfile(art.author).verseExcerpt; as verse) {
            <blockquote class="rounded-xl border-l-4 border-[var(--brand-action)] bg-[var(--bg-surface-warm)] p-4 text-sm italic leading-relaxed text-[var(--text-primary)]">
              “{{ verse }}”
              @if (authorProfile(art.author).verseRef; as reference) {
                <cite class="mt-2 block not-italic font-bold">{{ reference }}</cite>
              }
            </blockquote>
          }
          <a
            [routerLink]="[verticalPrefix() + '/artigos']"
            [queryParams]="{ author: art.author }"
            (click)="authorProfileOpen.set(false)"
            class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-strong)] px-4 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
          >
            Ver artigos de {{ authorProfile(art.author).name }}
          </a>
        </div>
      </lmd-modal>
    }
  `,
})
export class ArticleDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly articleService = inject(ArticleService);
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
  readonly authorAvatar = getAuthorAvatar;
  readonly authorInitials = getAuthorInitials;
  readonly authorProfile = getAuthorProfile;
  readonly authorProfileOpen = signal(false);

  onCoverError(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && !img.src.endsWith('/assets/brand/Fundo_Lamed-total.png')) {
      img.src = '/assets/brand/Fundo_Lamed-total.png';
    }
  }
  readonly readProgress = signal<number>(0);

  readonly tocItems = computed<readonly ArticleTocItem[]>(() => {
    const content = this.article()?.content;
    return content ? extractArticleToc(content) : [];
  });

  readonly remainingMinutes = computed<number>(() => {
    const art = this.article();
    if (!art) {
      return 1;
    }
    const total = this.readingTime(art);
    const remaining = Math.ceil(total * (1 - this.readProgress()));
    return Math.max(0, remaining);
  });

  scrollToShare(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    this.document.getElementById('article-share-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  }

  private currentArticleId = '';
  private articleLoadSub: Subscription | null = null;
  private companionSub: Subscription | null = null;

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
    const prefix = this.verticalPrefix();
    return [
      { label: 'Início', url: prefix || '/' },
      { label: 'Artigos', url: `${prefix}/artigos` },
      { label: art?.title ?? 'Artigo' },
    ];
  });

  readonly currentArticlePath = computed(() => {
    const art = this.article();
    const prefix = this.verticalPrefix();
    const identifier = art?.slug || art?.id || this.currentArticleId;
    return identifier ? `${prefix}/article/${identifier}` : `${prefix}/artigos`;
  });

  readonly canonicalArticleUrl = computed(() => `${SITE_ORIGIN}${this.currentArticlePath()}`);

  readonly canDecreaseFont = computed(() => this.fontSizeRem() > MIN_FONT_REM + 0.001);
  readonly canIncreaseFont = computed(() => this.fontSizeRem() < MAX_FONT_REM - 0.001);
  readonly fontScalePercent = computed(() =>
    Math.round((this.fontSizeRem() / DEFAULT_FONT_REM) * 100),
  );
  readonly progressPercent = computed(() => Math.round(this.readProgress() * 100));

  readonly bundleRouterLink = computed<unknown[]>(() => {
    const bundle = this.resolvedBundle();
    const prefix = this.verticalPrefix();
    return bundle ? [prefix + '/bundle', bundle.id] : [prefix + '/materiais-extras'];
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
      this.companionSub?.unsubscribe();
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

  private loadArticle(idOrSlug: string): void {
    this.articleLoadSub?.unsubscribe();
    this.companionSub?.unsubscribe();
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
          const detailVertical: Vertical = detail.vertical ?? 'adolescentes';
          const expectedVertical = this.getExpectedVertical();
          if (detailVertical !== expectedVertical) {
            const identifier = encodeURIComponent(detail.slug || detail.id);
            const canonicalPath =
              detailVertical === 'exploradores'
                ? `/exploradores/article/${identifier}`
                : `/article/${identifier}`;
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

  verticalPrefix(): string {
    return this.getExpectedVertical() === 'exploradores' ? '/exploradores' : '';
  }

  private getExpectedVertical(): Vertical {
    return (this.route.snapshot?.data?.['vertical'] as Vertical | undefined) ?? 'adolescentes';
  }

  private loadCompanionContent(detail: ArticleDetail): void {
    this.companionSub?.unsubscribe();
    const vertical: Vertical = detail.vertical ?? 'adolescentes';
    const lessonKey = detail.lesson_key?.trim();
    const bundle$ = lessonKey
      ? this.bundleService
          .list({ lesson_key: lessonKey, limit: 1, vertical })
          .pipe(catchError(() => of(null)))
      : of(null);
    const video$ = lessonKey
      ? this.videoService
          .list({
            lesson_key: lessonKey,
            limit: 1,
            vertical,
            is_short: false,
            only_active: true,
          })
          .pipe(catchError(() => of(null)))
      : of(null);
    const related$ = this.articleService
      .list({ pillar: detail.pillar || undefined, limit: 4, vertical })
      .pipe(catchError(() => of(null)));

    this.companionSub = forkJoin([bundle$, video$, related$])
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
      path: `${this.verticalPrefix()}/article/${this.currentArticleId || 'nao-encontrado'}`,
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
      const h = new Headers(this.responseInit.headers);
      h.set('Cache-Control', 'no-store');
      this.responseInit.headers = h;
    }

    this.seoService.update({
      title: 'Serviço temporariamente indisponível — Lamed',
      description: 'Não foi possível carregar o artigo neste momento.',
      path: `${this.verticalPrefix()}/article/${this.currentArticleId || ''}`,
      noindex: true,
      jsonLd: null,
    });
  }

  private updateSeo(detail: ArticleDetail): void {
    const resolvedCover = this.resolveCoverImageUrl(detail.cover_image);
    const prefix = this.verticalPrefix();
    const articlePath = `${prefix}/article/${encodeURIComponent(detail.slug || detail.id)}`;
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
