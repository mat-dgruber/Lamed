import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { LAMED_CONTACT_EMAIL, LAMED_SOCIAL_LINKS } from '../../core/layout/lamed-navigation.constants';
import { SeoService } from '../../core/seo/seo.service';
import type { ArticleSummary } from '../../core/services/article.service';
import type { BundleDetail, BundleSummary } from '../../core/services/bundle.service';
import {
  HomeService,
  type HomeSummary,
  type HomeVideoItem,
} from '../../core/services/home.service';
import { SkeletonComponent } from '../../shared/ui/state-view/skeleton.component';
import { VideoFacadeComponent } from '../../shared/ui/video-facade/video-facade.component';
import { ExploradoresPassportService } from './exploradores-passport.service';
import {
  EXPLORADORES_2027_Q1_LESSONS,
  EXPLORADORES_CURRENT_QUARTER,
  EXPLORADORES_DEFAULT_LESSON_FALLBACK,
  EXPLORADORES_WEEKLY_STAGES,
} from './exploradores-quarter.data';
import { resolveTodayExpedition, type TodayExpedition } from './exploradores-today.util';

export type ExploradoresWeeklyVideoState = 'loading' | 'error' | 'empty' | 'partial' | 'ready';

@Component({
  selector: 'lmd-exploradores-home',
  standalone: true,
  imports: [RouterLink, SkeletonComponent, VideoFacadeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .exploradores-map-grid {
      background-image:
        linear-gradient(to right, var(--border-subtle) 1px, transparent 1px),
        linear-gradient(to bottom, var(--border-subtle) 1px, transparent 1px);
      background-size: 32px 32px;
    }

    .exploradores-trail-line {
      height: 2px;
      background-image: repeating-linear-gradient(
        to right,
        var(--brand-accent) 0,
        var(--brand-accent) 8px,
        transparent 8px,
        transparent 16px
      );
    }

    .exploradores-bento-card {
      position: relative;
      border: 1px solid var(--border-subtle);
      border-radius: var(--card-radius, 1.5rem);
      background-color: var(--bg-surface);
      box-shadow: var(--shadow-card);
      transition:
        border-color var(--dur-base, 220ms) var(--ease-out),
        transform var(--dur-base, 220ms) var(--ease-out);
    }

    @media (hover: hover) {
      .exploradores-bento-card:hover {
        border-color: var(--brand-accent);
        transform: translateY(-2px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .exploradores-bento-card {
        transition-duration: 0.01ms;
        transform: none;
      }
      .exploradores-bento-card:hover {
        transform: none;
      }
    }
  `,
  template: `
    <div class="pb-16">
      <!-- Seção 1: Hero Cartográfico -->
      <section
        aria-labelledby="exploradores-hero-title"
        class="exploradores-map-grid border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
      >
        <div class="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div class="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
            <div class="space-y-5 lg:col-span-6">
              <span
                class="inline-flex items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 py-1 text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--brand-accent)]"
              >
                {{ quarter.label }} · {{ quarter.themeTitle }} · {{ quarter.ageRange }}
              </span>

              <h1
                id="exploradores-hero-title"
                class="font-extrabold tracking-tight text-[var(--text-primary)] [text-wrap:balance]"
              >
                Explore a Palavra de Deus com mapas, desafios e descobertas semanais
              </h1>

              <p class="reading-measure text-base leading-relaxed text-[var(--text-body)] sm:text-lg">
                Um roteiro feito especialmente para pré-adolescentes de
                <strong class="text-[var(--text-primary)]">10 a 12 anos</strong>, conectando o
                estudo diário da Escola Sabatina com vídeos curtos, materiais extras e missão
                prática.
              </p>

              <div class="flex flex-wrap items-center gap-3 pt-1">
                <a
                  routerLink="/exploradores/videos"
                  class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full bg-[var(--brand-action)] px-6 py-2.5 text-sm font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)]"
                >
                  Ver vídeo da semana
                </a>
                <a
                  routerLink="/exploradores/guia-de-estudos"
                  class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-2.5 text-sm font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)]"
                >
                  Abrir lição da semana
                </a>
              </div>

              <div class="pt-2">
                <div class="exploradores-trail-line w-full" aria-hidden="true"></div>
                <p class="mt-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Trilha ativa: 13 lições · 8 etapas semanais de sábado a sexta
                </p>
              </div>
            </div>

            <div class="lg:col-span-6">
              <div
                class="overflow-hidden rounded-[var(--hero-radius,1.75rem)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)]"
              >
                <img
                  src="/assets/exploradores/banner-lamed-exploradores-2048x1152.jpg"
                  alt="Banner ilustrado da expedição Lamed Exploradores para 10 a 12 anos"
                  width="2048"
                  height="1152"
                  fetchpriority="high"
                  decoding="async"
                  class="aspect-video w-full object-cover"
                />
                <div
                  class="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5"
                >
                  <span class="text-sm font-extrabold text-[var(--text-primary)]">
                    {{ quarter.label }}: "{{ quarter.themeTitle }}"
                  </span>
                  <a
                    routerLink="/exploradores/guia-de-estudos"
                    class="inline-flex min-h-[2.75rem] items-center text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)] underline underline-offset-4"
                  >
                    Ver trilha do trimestre →
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Seção 2: Vídeo da Semana (4 estados: Skeleton, Empty, Error + retry, Partial/Ready) -->
      <section
        aria-labelledby="exploradores-video-title"
        class="mx-auto mt-12 max-w-7xl px-4 sm:px-6 lg:mt-16 lg:px-8"
      >
        <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--brand-accent)]">
              Destaque da Semana
            </p>
            <h2 id="exploradores-video-title" class="mt-1 font-extrabold text-[var(--text-primary)]">
              Vídeo da Semana
            </h2>
          </div>

          <a
            routerLink="/exploradores/videos"
            class="inline-flex min-h-[2.75rem] items-center text-sm font-extrabold text-[var(--brand-accent)] underline underline-offset-4"
          >
            Todos os vídeos →
          </a>
        </div>

        @switch (weeklyVideoState()) {
          @case ('loading') {
            <div data-video-state="loading" role="status" aria-live="polite">
              <span class="sr-only">Carregando vídeo da semana dos Exploradores...</span>
              <lmd-skeleton variant="card" [count]="1" />
            </div>
          }

          @case ('error') {
            <div
              data-video-state="error"
              role="alert"
              class="rounded-[var(--card-radius)] border border-[var(--status-danger)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-lg font-extrabold text-[var(--text-primary)]">
                  Não foi possível carregar o vídeo da semana
                </h3>
                @if (errorStatus() !== null) {
                  <span
                    class="tabular-nums rounded-full border border-[var(--border-strong)] px-2.5 py-0.5 text-xs font-bold text-[var(--text-muted)]"
                  >
                    Código {{ errorStatus() }}
                  </span>
                }
              </div>
              <p class="mt-2 text-sm text-[var(--text-body)]">
                Verifique sua conexão e tente novamente ou acesse a lista completa de vídeos.
              </p>
              <div class="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  (click)="loadSummary()"
                  class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full bg-[var(--brand-action)] px-5 text-sm font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)]"
                >
                  Tentar novamente
                </button>
                <a
                  routerLink="/exploradores/videos"
                  class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] px-5 text-sm font-extrabold text-[var(--text-primary)]"
                >
                  Abrir página de vídeos
                </a>
              </div>
            </div>
          }

          @case ('empty') {
            <div
              data-video-state="empty"
              class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center shadow-[var(--shadow-card)]"
            >
              <h3 class="text-lg font-extrabold text-[var(--text-primary)]">
                Nenhum vídeo da semana publicado ainda
              </h3>
              <p class="mx-auto mt-2 max-w-lg text-sm text-[var(--text-muted)]">
                Enquanto preparamos os novos episódios dos Exploradores, confira a trilha completa
                de lições e os materiais de apoio.
              </p>
              <div class="mt-5 flex flex-wrap justify-center gap-3">
                <a
                  routerLink="/exploradores/guia-de-estudos"
                  class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full bg-[var(--brand-action)] px-6 text-sm font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)]"
                >
                  Explorar Guia de Estudos
                </a>
                <a
                  routerLink="/exploradores/videos"
                  class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full border border-[var(--border-strong)] px-6 text-sm font-extrabold text-[var(--text-primary)]"
                >
                  Ver arquivo de vídeos
                </a>
              </div>
            </div>
          }

          @case ('partial') {
            <div
              data-video-state="partial"
              class="grid gap-6 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-7 lg:grid-cols-12"
            >
              @if (featuredVideo(); as video) {
                <div class="space-y-3 lg:col-span-7">
                  <lmd-video-facade [videoId]="video.id" [title]="video.title" />
                  <h3 class="font-extrabold text-[var(--text-primary)]">{{ video.title }}</h3>
                </div>
                <div
                  class="flex flex-col justify-between gap-4 rounded-2xl bg-[var(--bg-surface-warm)] p-5 lg:col-span-5"
                >
                  <div class="space-y-2">
                    <span
                      class="inline-flex rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]"
                    >
                      Atualização parcial
                    </span>
                    <p class="text-sm leading-relaxed text-[var(--text-body)]">
                      O episódio desta semana já está disponível. Os materiais complementares desta
                      lição estão sendo finalizados.
                    </p>
                  </div>
                  <a
                    routerLink="/exploradores/guia-de-estudos"
                    class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full bg-[var(--brand-action)] px-5 text-sm font-extrabold text-[var(--text-on-action)] hover:bg-[var(--brand-action-hover)]"
                  >
                    Abrir guia da lição →
                  </a>
                </div>
              } @else {
                <div class="space-y-3 lg:col-span-7">
                  <span
                    class="inline-flex rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]"
                  >
                    Vídeo em preparação
                  </span>
                  <h3 class="font-extrabold text-[var(--text-primary)]">
                    {{ latestBundle()?.title || 'Conteúdo parcial da semana disponível' }}
                  </h3>
                  <p class="text-sm leading-relaxed text-[var(--text-body)]">
                    O vídeo da semana ainda não foi publicado, mas você já pode acessar o material
                    disponível para acompanhar a lição.
                  </p>
                </div>
                <div class="flex flex-col justify-center gap-3 lg:col-span-5">
                  @if (latestBundle(); as bundle) {
                    <a
                      [routerLink]="['/exploradores/bundle', bundle.id]"
                      class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full bg-[var(--brand-action)] px-5 text-sm font-extrabold text-[var(--text-on-action)] hover:bg-[var(--brand-action-hover)]"
                    >
                      Abrir kit da semana →
                    </a>
                  }
                  <a
                    routerLink="/exploradores/artigos"
                    class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] px-5 text-sm font-extrabold text-[var(--text-primary)]"
                  >
                    Ler artigos ({{ latestArticles().length }})
                  </a>
                </div>
              }
            </div>
          }

          @case ('ready') {
            @if (featuredVideo(); as video) {
              <div
                data-video-state="ready"
                class="grid gap-6 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] sm:p-7 lg:grid-cols-12"
              >
                <div class="space-y-3 lg:col-span-7">
                  <lmd-video-facade [videoId]="video.id" [title]="video.title" />
                  <h3 class="font-extrabold text-[var(--text-primary)]">{{ video.title }}</h3>
                </div>

                <div
                  class="flex flex-col justify-between gap-4 rounded-2xl bg-[var(--bg-surface-warm)] p-5 lg:col-span-5"
                >
                  @if (latestBundle(); as bundle) {
                    <div class="space-y-2">
                      <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                        Kit da Lição
                      </p>
                      <h4 class="text-lg font-extrabold text-[var(--text-primary)]">
                        {{ bundle.title }}
                      </h4>
                      <p class="text-sm leading-relaxed text-[var(--text-body)]">
                        {{ bundle.description }}
                      </p>
                    </div>
                    <div class="flex flex-wrap gap-2.5">
                      <a
                        [routerLink]="['/exploradores/bundle', bundle.id]"
                        class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full bg-[var(--brand-action)] px-5 text-sm font-extrabold text-[var(--text-on-action)] hover:bg-[var(--brand-action-hover)]"
                      >
                        Acessar kit da semana →
                      </a>
                      <a
                        routerLink="/exploradores/materiais-extras"
                        class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-sm font-extrabold text-[var(--text-primary)]"
                      >
                        Materiais Extras
                      </a>
                    </div>
                  }
                </div>
              </div>
            }
          }
        }
      </section>

      <!-- Seção 3: Roteiro da Semana (8 etapas + Passaporte Local) -->
      <section
        aria-labelledby="exploradores-bento-title"
        class="mx-auto mt-14 max-w-7xl px-4 sm:px-6 lg:mt-20 lg:px-8"
      >
        <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--brand-accent)]">
              Roteiro Diário de Estudo
            </p>
            <h2 id="exploradores-bento-title" class="mt-1 font-extrabold text-[var(--text-primary)]">
              Roteiro da Semana (8 Etapas)
            </h2>
            <p class="mt-1 text-xs text-[var(--text-muted)]">
              Lição {{ activeLesson().lessonKey }} · progresso salvo apenas neste aparelho
              ({{ passportCount() }}/8)
            </p>
          </div>

          <a
            routerLink="/exploradores/guia-de-estudos"
            class="inline-flex min-h-[2.75rem] items-center text-sm font-extrabold text-[var(--brand-accent)] underline underline-offset-4"
          >
            Ver 13 lições do 1º Tri 2027 →
          </a>
        </div>

        <div class="exploradores-trail-line mb-6 w-full" aria-hidden="true"></div>

        <ol class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          @for (stage of weeklyStages; track stage.order) {
            @let isToday = isTodayStage(stage.order);
            @let isDone = isStageDone(stage.order);
            <li>
              <button
                type="button"
                [attr.aria-pressed]="isDone"
                (click)="toggleStage(stage.order)"
                class="exploradores-bento-card flex h-full w-full flex-col justify-between gap-3 p-5 text-left"
                [class.border-[var(--brand-accent)]]="isToday"
                [class.bg-[var(--accent-success-tint)]]="isDone"
              >
                <div class="flex w-full items-center justify-between gap-2">
                  <span
                    class="tabular-nums inline-flex rounded-full bg-[var(--bg-surface-warm)] px-3 py-1 text-xs font-extrabold text-[var(--brand-accent)]"
                  >
                    {{ stage.dayLabel }}
                  </span>
                  @if (isToday && !isDone) {
                    <span
                      class="rounded-full bg-[var(--brand-action)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--text-on-action)]"
                      aria-label="Etapa de hoje"
                    >
                      Hoje
                    </span>
                  } @else if (isDone) {
                    <span class="text-xs font-extrabold text-[var(--status-success)]">
                      Concluída ✓
                    </span>
                  } @else {
                    <span class="tabular-nums text-xs font-bold text-[var(--text-muted)]">
                      {{ stage.badge }}
                    </span>
                  }
                </div>
                <div class="space-y-1.5">
                  <h3 class="text-base font-extrabold text-[var(--text-primary)]">
                    {{ stage.title }}
                  </h3>
                  <p class="text-sm leading-relaxed text-[var(--text-body)]">
                    {{ stage.description }}
                  </p>
                </div>
              </button>
            </li>
          }
        </ol>

        <!-- Cartão interativo Versículo para Guardar & Missão -->
        <div
          class="mt-8 rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]"
        >
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                Versículo para Guardar · {{ activeLesson().lessonKey }}
              </p>
              <h3 class="mt-1 text-lg font-extrabold text-[var(--text-primary)]">
                {{ activeLesson().title }}
              </h3>
            </div>
            <button
              type="button"
              [attr.aria-expanded]="verseRevealed()"
              aria-controls="exploradores-verse-panel"
              (click)="verseRevealed.set(!verseRevealed())"
              class="inline-flex min-h-[2.75rem] items-center rounded-full bg-[var(--brand-action)] px-5 text-xs font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)]"
            >
              {{ verseRevealed() ? 'Esconder versículo e missão' : 'Revelar versículo e missão' }}
            </button>
          </div>

          @if (verseRevealed()) {
            <div
              id="exploradores-verse-panel"
              class="mt-4 grid gap-4 border-t border-[var(--border-subtle)] pt-4 md:grid-cols-2"
            >
              @if (activeLesson().memoryVerse) {
                <div class="rounded-xl bg-[var(--bg-surface-warm)] p-4">
                  <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    Versículo da Semana
                  </p>
                  <p class="mt-2 text-sm leading-relaxed text-[var(--text-primary)]">
                    {{ activeLesson().memoryVerse }}
                  </p>
                </div>
                <div class="rounded-xl bg-[var(--bg-surface-warm)] p-4">
                  <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    Missão do Explorador (Qui)
                  </p>
                  <p class="mt-2 text-sm leading-relaxed text-[var(--text-primary)]">
                    {{ activeLesson().weeklyMission || activeLesson().summary }}
                  </p>
                </div>
              } @else {
                <p class="text-sm text-[var(--text-body)] md:col-span-2">
                  {{ defaultLessonFallback }}
                </p>
              }
            </div>
          }
        </div>
      </section>

      <!-- Seção 4: Para Pais, Professores e Líderes -->
      <section
        aria-labelledby="exploradores-leaders-title"
        class="mx-auto mt-14 max-w-7xl px-4 sm:px-6 lg:mt-20 lg:px-8"
      >
        <div
          class="rounded-[var(--hero-radius,1.75rem)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8 lg:p-10"
        >
          <div class="grid items-center gap-6 lg:grid-cols-12">
            <div class="space-y-3 lg:col-span-7">
              <p class="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--brand-accent)]">
                Apoio à Classe e à Família
              </p>
              <h2 id="exploradores-leaders-title" class="font-extrabold text-[var(--text-primary)]">
                Para Pais, Professores e Líderes
              </h2>
              <p class="reading-measure text-sm leading-relaxed text-[var(--text-body)] sm:text-base">
                Encontre roteiros didáticos, mapas mentais, slides editáveis e artigos de contexto
                bíblico para conduzir discussões vivas com os Exploradores em casa, nos pequenos
                grupos ou na Escola Sabatina.
              </p>
            </div>

            <div class="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
              <a
                routerLink="/exploradores/materiais-extras"
                class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full bg-[var(--brand-action)] px-5 text-sm font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)]"
              >
                Materiais Extras
              </a>
              <a
                routerLink="/exploradores/artigos"
                class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] px-5 text-sm font-extrabold text-[var(--text-primary)]"
              >
                Artigos de Apoio
              </a>
              <a
                routerLink="/exploradores/guia-de-estudos"
                class="inline-flex min-h-[2.75rem] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 text-sm font-extrabold text-[var(--text-primary)]"
              >
                Guia 1º Tri 2027
              </a>
            </div>
          </div>
        </div>
      </section>

      <!-- Seção 5: Banner de transição bidirecional -->
      <section
        aria-labelledby="exploradores-transition-title"
        class="mx-auto mt-14 max-w-7xl px-4 sm:px-6 lg:mt-20 lg:px-8"
      >
        <div
          class="flex flex-col justify-between gap-6 rounded-[var(--hero-radius,1.75rem)] bg-[var(--bg-sculpt)] p-6 text-[var(--text-on-sculpt)] shadow-[var(--shadow-elevated)] sm:p-8 lg:flex-row lg:items-center lg:p-10"
        >
          <div class="max-w-2xl space-y-2">
            <p class="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--link-on-dark)]">
              Próxima Etapa da Caminhada
            </p>
            <h2
              id="exploradores-transition-title"
              class="font-extrabold text-[var(--text-on-sculpt)] [text-wrap:balance]"
            >
              Já fez 13 anos? Continue a jornada no Lamed Adolescentes
            </h2>
            <p class="text-sm leading-relaxed text-[var(--text-on-sculpt)]/90 sm:text-base">
              Explore estudos exegéticos aprofundados, kits semanais completos e a comunidade
              Abraços Teen no portal principal do Lamed.
            </p>
          </div>

          <a
            routerLink="/"
            class="inline-flex min-h-[2.75rem] shrink-0 items-center justify-center rounded-full bg-[var(--brand-action)] px-6 py-2.5 text-sm font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link-on-dark)]"
          >
            Ir para Lamed Adolescentes →
          </a>
        </div>
      </section>
    </div>
  `,
})
export class ExploradoresHomeComponent implements OnInit {
  private readonly homeService = inject(HomeService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly passport = inject(ExploradoresPassportService);

  readonly quarter = EXPLORADORES_CURRENT_QUARTER;
  readonly weeklyStages = EXPLORADORES_WEEKLY_STAGES;
  readonly lessons = EXPLORADORES_2027_Q1_LESSONS;
  readonly defaultLessonFallback = EXPLORADORES_DEFAULT_LESSON_FALLBACK;

  readonly today = signal<TodayExpedition | null>(null);
  readonly activeLesson = computed(() => this.today()?.lesson ?? this.lessons[0]);
  readonly passportCount = computed(() =>
    this.passport.completedCount(this.activeLesson().lessonKey),
  );
  readonly verseRevealed = signal<boolean>(false);

  constructor() {
    afterNextRender(() => {
      this.passport.hydrateFromStorage();
      this.today.set(resolveTodayExpedition());
    });
  }

  isTodayStage(stageOrder: number): boolean {
    if (stageOrder === 8) {
      return false;
    }
    return this.today()?.stageOrder === stageOrder;
  }

  isStageDone(stageOrder: number): boolean {
    return this.passport.isCompleted(this.activeLesson().lessonKey, stageOrder);
  }

  toggleStage(stageOrder: number): void {
    this.passport.toggle(this.activeLesson().lessonKey, stageOrder);
  }

  readonly loading = signal<boolean>(true);
  readonly errorStatus = signal<number | string | null>(null);
  readonly summary = signal<HomeSummary | null>(null);

  readonly latestBundle = computed<BundleSummary | BundleDetail | null>(
    () => this.summary()?.latest_bundle ?? null,
  );

  readonly latestArticles = computed<readonly ArticleSummary[]>(
    () => this.summary()?.latest_articles ?? [],
  );

  readonly featuredVideo = computed<HomeVideoItem | null>(() => {
    const firstVideo = this.summary()?.latest_videos?.[0];
    if (firstVideo) {
      return firstVideo;
    }
    const bundle = this.latestBundle();
    if (bundle?.video_id) {
      return {
        id: bundle.video_id,
        video_id: bundle.video_id,
        title: bundle.title,
        is_short: false,
        is_active: true,
        published_at: bundle.published_at ?? '',
      };
    }
    return null;
  });

  readonly weeklyVideoState = computed<ExploradoresWeeklyVideoState>(() => {
    if (this.loading()) {
      return 'loading';
    }
    if (this.errorStatus() !== null && !this.summary()) {
      return 'error';
    }
    const hasVideo = Boolean(this.featuredVideo());
    const hasBundle = Boolean(this.latestBundle());
    const hasArticles = this.latestArticles().length > 0;

    if (!hasVideo && !hasBundle && !hasArticles) {
      return 'empty';
    }
    if (!hasVideo || !hasBundle) {
      return 'partial';
    }
    return 'ready';
  });

  ngOnInit(): void {
    this.configureSeo();
    this.loadSummary();
  }

  loadSummary(): void {
    this.loading.set(true);
    this.errorStatus.set(null);

    this.homeService
      .getSummary('exploradores')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.summary.set(data);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          const status = err instanceof HttpErrorResponse && err.status > 0 ? err.status : 503;
          this.errorStatus.set(status);
          this.loading.set(false);
        },
      });
  }

  private configureSeo(): void {
    const sameAs = LAMED_SOCIAL_LINKS.map((item) => item.url);

    this.seo.update({
      title: 'Lamed Exploradores (10–12 anos) — Expedição Bíblica Semanal',
      description:
        'Estudos bíblicos visuais, guia de 8 etapas semanais, vídeos e materiais extras para pré-adolescentes de 10 a 12 anos, pais e professores.',
      path: '/exploradores',
      type: 'website',
      image: 'https://lamed148.com.br/assets/exploradores/banner-lamed-exploradores-2048x1152.jpg',
      imageAlt: 'Banner da expedição Lamed Exploradores (10–12 anos)',
      keywords: [
        'Lamed Exploradores',
        '10 a 12 anos',
        'Escola Sabatina',
        'Graça que Salva',
        'Estudos Bíblicos',
      ],
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'Lamed Exploradores (10–12 anos)',
        url: 'https://lamed148.com.br/exploradores',
        inLanguage: 'pt-BR',
        isPartOf: {
          '@type': 'WebSite',
          name: 'Lamed — Estudos Bíblicos',
          url: 'https://lamed148.com.br/',
          email: LAMED_CONTACT_EMAIL,
          sameAs,
        },
      },
    });
  }
}
