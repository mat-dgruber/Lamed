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
import { SeoService } from '../../core/seo/seo.service';
import { BibleService, type StudyTrailItem } from '../../core/services/bible.service';
import { BreadcrumbItem, BreadcrumbsComponent } from '../../shared/ui';
import { ToastService } from '../../shared/ui/toast-region/toast.service';
import { ExploradoresPassportService } from './exploradores-passport.service';
import {
  EXPLORADORES_2027_Q1_LESSONS,
  EXPLORADORES_CURRENT_QUARTER,
  EXPLORADORES_DEFAULT_LESSON_FALLBACK,
  EXPLORADORES_WEEKLY_STAGES,
  type ExploradoresQuarterLesson,
} from './exploradores-quarter.data';
import { resolveTodayExpedition, type TodayExpedition } from './exploradores-today.util';

@Component({
  selector: 'lmd-exploradores-guia',
  standalone: true,
  imports: [RouterLink, BreadcrumbsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .exp-print-only {
      display: none;
    }

    @media print {
      :host {
        --bg-canvas: #ffffff !important;
        --bg-surface: #ffffff !important;
        --bg-surface-warm: #f5f5f5 !important;
        --text-primary: #000000 !important;
        --text-body: #111111 !important;
        --text-muted: #333333 !important;
        --border-subtle: #cccccc !important;
        --border-strong: #999999 !important;
        color: #000000 !important;
        background: #ffffff !important;
      }

      .exp-no-print,
      ::ng-deep lmd-breadcrumbs,
      ::ng-deep lmd-drawer,
      ::ng-deep lmd-video-facade,
      ::ng-deep header.exploradores-header,
      ::ng-deep footer.exploradores-footer {
        display: none !important;
      }

      .exp-print-only {
        display: block !important;
      }

      .exp-lesson-card:not([data-selected='true']) {
        display: none !important;
      }

      .exp-print-sheet {
        border: 1px solid #999999 !important;
        box-shadow: none !important;
        background: #ffffff !important;
        color: #000000 !important;
        page-break-inside: avoid;
      }
    }
  `,
  template: `
    <div class="space-y-10">
      <lmd-breadcrumbs
        class="exp-no-print"
        [items]="breadcrumbs"
        currentPath="/exploradores/guia-de-estudos"
      />

      <header
        class="exp-no-print rounded-[var(--hero-radius,1.75rem)] bg-[var(--bg-sculpt)] p-6 text-[var(--text-on-sculpt)] shadow-[var(--shadow-elevated)] sm:p-8 lg:p-10"
      >
        <p class="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--link-on-dark)]">
          {{ quarter.label }} · {{ quarter.ageRange }}
        </p>
        <h1 class="mt-2 font-extrabold text-[var(--text-on-sculpt)] [text-wrap:balance]">
          Guia de Estudos — "{{ quarter.themeTitle }}"
        </h1>
        <p class="reading-measure mt-3 text-sm leading-relaxed text-[var(--text-on-sculpt)] sm:text-base">
          Acompanhe as 13 lições do trimestre em sequência e percorra o roteiro semanal de 8 etapas
          para fixar cada história bíblica.
        </p>
      </header>

      <!-- Kit Pronto para Sábado (Lição ativa/selecionada + impressão A4) -->
      @if (selectedLesson(); as active) {
        <section
          aria-labelledby="exploradores-saturday-kit-heading"
          class="exp-print-sheet space-y-5 rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-7"
        >
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="space-y-1">
              <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                Kit Pronto para Sábado · {{ active.lessonKey }}
              </p>
              <h2
                id="exploradores-saturday-kit-heading"
                class="text-xl font-extrabold text-[var(--text-primary)]"
              >
                Lição {{ active.number.toString().padStart(2, '0') }} — {{ active.title }}
              </h2>
              <p class="text-sm text-[var(--text-body)]">{{ active.summary }}</p>
            </div>

            <div class="exp-no-print flex flex-wrap items-center gap-2">
              <span
                class="tabular-nums inline-flex min-h-[2.75rem] items-center rounded-full bg-[var(--bg-surface-warm)] px-3.5 text-xs font-extrabold text-[var(--text-primary)]"
              >
                Preparo: ~{{ active.prepMinutes ?? 15 }} min
              </span>
              <button
                type="button"
                (click)="printWeekGuide()"
                class="inline-flex min-h-[2.75rem] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)]"
              >
                Imprimir guia da semana
              </button>
            </div>
          </div>

          <p class="exp-print-only tabular-nums text-xs font-bold">
            Tempo estimado de preparo: {{ active.prepMinutes ?? 15 }} min · {{ quarter.label }} — "{{ quarter.themeTitle }}"
          </p>

          @if (active.memoryVerse || (active.familyQuestions && active.familyQuestions.length > 0)) {
            <div class="grid gap-4 md:grid-cols-2">
              @if (active.memoryVerse) {
                <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-4">
                  <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    Versículo para Guardar
                  </p>
                  <p class="mt-2 text-sm leading-relaxed text-[var(--text-primary)]">
                    {{ active.memoryVerse }}
                  </p>
                </div>
              }

              @if (active.familyQuestions && active.familyQuestions.length > 0) {
                <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-4">
                  <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    Perguntas para Família e Classe
                  </p>
                  <ol class="mt-2 list-decimal space-y-1.5 pl-4 text-sm text-[var(--text-primary)]">
                    @for (q of active.familyQuestions; track q) {
                      <li>{{ q }}</li>
                    }
                  </ol>
                </div>
              }
            </div>
          } @else {
            <p class="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-4 text-sm text-[var(--text-body)]">
              {{ defaultLessonFallback }}
            </p>
          }

          <div class="exp-no-print flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4">
            <a
              routerLink="/exploradores/materiais-extras"
              [queryParams]="{ lesson_key: active.lessonKey }"
              class="inline-flex min-h-[2.75rem] items-center rounded-full bg-[var(--brand-action)] px-5 text-xs font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)]"
            >
              Kit da Aula ({{ active.lessonKey }}) →
            </a>
            <a
              routerLink="/exploradores/videos"
              [queryParams]="{ lesson_key: active.lessonKey }"
              class="inline-flex min-h-[2.75rem] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-xs font-extrabold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
            >
              Vídeos da lição
            </a>
            <a
              routerLink="/exploradores/artigos"
              [queryParams]="{ lesson_key: active.lessonKey }"
              class="inline-flex min-h-[2.75rem] items-center px-3 text-xs font-extrabold text-[var(--brand-accent)] underline underline-offset-4"
            >
              Artigos de apoio
            </a>
          </div>
        </section>
      }

      <!-- Roteiro da Semana (8 Etapas com Passaporte Local) -->
      <section
        aria-labelledby="exploradores-stages-heading"
        class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]"
      >
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="exploradores-stages-heading" class="font-extrabold text-[var(--text-primary)]">
              Roteiro da Semana — {{ selectedLessonKey() }}
            </h2>
            <p class="mt-1 text-xs text-[var(--text-muted)]">
              Progresso salvo apenas neste aparelho ({{ passportCompletedCount() }}/8 etapas marcadas).
            </p>
          </div>

          <button
            type="button"
            (click)="resetCurrentLesson()"
            [disabled]="passportCompletedCount() === 0"
            class="exp-no-print inline-flex min-h-[2.75rem] items-center rounded-full border border-[var(--border-strong)] px-4 text-xs font-extrabold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Limpar marcações desta lição
          </button>
        </div>

        <ol class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          @for (stage of weeklyStages; track stage.order) {
            @let isToday = isTodayStage(stage.order);
            @let isDone = isStageDone(stage.order);
            <li>
              <button
                type="button"
                [attr.aria-pressed]="isDone"
                (click)="toggleStage(stage.order)"
                class="flex h-full min-h-[5.5rem] w-full flex-col justify-between gap-2 rounded-xl border p-4 text-left transition-colors"
                [class.border-[var(--border-strong)]]="isToday || isDone"
                [class.border-[var(--border-subtle)]]="!isToday && !isDone"
                [class.bg-[var(--bg-surface-warm)]]="!isDone"
                [class.bg-[var(--accent-success-tint)]]="isDone"
              >
                <div class="flex w-full items-center justify-between gap-2">
                  <span class="tabular-nums text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                    {{ stage.dayLabel }}
                  </span>
                  @if (isToday && !isDone) {
                    <span
                      class="rounded-full bg-[var(--brand-action)] px-2 py-0.5 text-xs font-extrabold text-[var(--text-on-action)]"
                      aria-label="Etapa de hoje"
                    >
                      Hoje
                    </span>
                  } @else if (isDone) {
                    <span class="text-xs font-extrabold text-[var(--status-success)]">
                      Concluída ✓
                    </span>
                  }
                </div>
                <div>
                  <p class="text-sm font-extrabold text-[var(--text-primary)]">
                    {{ stage.title }}
                  </p>
                  <p class="mt-1 text-xs leading-relaxed text-[var(--text-body)]">
                    {{ stage.description }}
                  </p>
                </div>
              </button>
            </li>
          }
        </ol>
      </section>

      <!-- Trilha das 13 lições do 1º Tri 2027 -->
      <section aria-labelledby="exploradores-lessons-heading" class="exp-no-print space-y-5">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
              {{ quarter.label }} · {{ lessons.length }} Lições
            </p>
            <h2 id="exploradores-lessons-heading" class="mt-1 font-extrabold text-[var(--text-primary)]">
              Trilha de Lições — {{ quarter.themeTitle }}
            </h2>
          </div>

          <a
            routerLink="/exploradores/materiais-extras"
            class="inline-flex min-h-[2.75rem] items-center rounded-full bg-[var(--brand-action)] px-5 text-sm font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)]"
          >
            Ver materiais extras →
          </a>
        </div>

        <ol class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          @for (lesson of lessons; track lesson.lessonKey) {
            @let selected = selectedLessonKey() === lesson.lessonKey;
            <li
              class="exp-lesson-card flex flex-col justify-between gap-4 rounded-[var(--card-radius)] border bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
              [attr.data-selected]="selected"
              [class.border-[var(--brand-accent)]]="selected"
              [class.border-[var(--border-subtle)]]="!selected"
            >
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span
                    class="tabular-nums inline-flex rounded-full bg-[var(--bg-surface-warm)] px-3 py-1 text-xs font-extrabold text-[var(--brand-accent)]"
                  >
                    Lição {{ lesson.number.toString().padStart(2, '0') }}
                  </span>
                  <span class="tabular-nums text-xs font-bold text-[var(--text-muted)]">
                    {{ lesson.lessonKey }}
                  </span>
                </div>
                <h3 class="text-lg font-extrabold text-[var(--text-primary)]">
                  {{ lesson.title }}
                </h3>
                <p class="text-sm leading-relaxed text-[var(--text-body)]">
                  {{ lesson.summary }}
                </p>
              </div>

              <div class="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  (click)="selectLesson(lesson.lessonKey)"
                  [attr.aria-pressed]="selected"
                  class="inline-flex min-h-[2.75rem] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] px-4 text-xs font-extrabold text-[var(--text-primary)] hover:opacity-90"
                >
                  {{ selected ? 'Selecionada' : 'Abrir no Kit' }}
                </button>
                <a
                  routerLink="/exploradores/videos"
                  [queryParams]="{ lesson_key: lesson.lessonKey }"
                  class="inline-flex min-h-[2.75rem] items-center px-2 text-xs font-extrabold text-[var(--brand-accent)] underline underline-offset-4"
                >
                  Vídeos
                </a>
                <a
                  routerLink="/exploradores/artigos"
                  [queryParams]="{ lesson_key: lesson.lessonKey }"
                  class="inline-flex min-h-[2.75rem] items-center px-2 text-xs font-extrabold text-[var(--brand-accent)] underline underline-offset-4"
                >
                  Artigos de apoio
                </a>
              </div>
            </li>
          }
        </ol>
      </section>

      <!-- Trilhas complementares vindas da API -->
      <section aria-labelledby="exploradores-api-trails-heading" class="exp-no-print space-y-4">
        <h2 id="exploradores-api-trails-heading" class="font-extrabold text-[var(--text-primary)]">
          Trilhas Temáticas Complementares
        </h2>

        @if (trailsLoading()) {
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2" aria-busy="true">
            <div class="h-28 animate-pulse rounded-[var(--card-radius)] bg-[var(--bg-surface-warm)]"></div>
            <div class="h-28 animate-pulse rounded-[var(--card-radius)] bg-[var(--bg-surface-warm)]"></div>
          </div>
        } @else if (trailsError()) {
          <div
            role="alert"
            class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5"
          >
            <p class="text-sm text-[var(--text-body)]">
              Não foi possível carregar as trilhas complementares agora.
            </p>
            <button
              type="button"
              (click)="loadTrails()"
              class="inline-flex min-h-[2.75rem] items-center rounded-full border border-[var(--border-strong)] px-4 text-xs font-extrabold text-[var(--text-primary)] hover:bg-[var(--bg-surface-warm)]"
            >
              Tentar novamente
            </button>
          </div>
        } @else if (apiTrails().length > 0) {
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            @for (trail of apiTrails(); track trail.id) {
              @let params = trailQueryParams(trail);
              @if (params) {
                <a
                  routerLink="/exploradores/artigos"
                  [queryParams]="params"
                  class="block rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--brand-accent)]"
                >
                  <h3 class="text-lg font-extrabold text-[var(--text-primary)]">
                    {{ trail.title }}
                  </h3>
                  @if (trail.description) {
                    <p class="mt-2 text-sm text-[var(--text-body)]">{{ trail.description }}</p>
                  }
                  <p class="tabular-nums mt-3 text-xs font-bold text-[var(--brand-accent)]">
                    {{ trail.articles_count }} artigo(s) associado(s) →
                  </p>
                </a>
              } @else {
                <article
                  class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
                >
                  <h3 class="text-lg font-extrabold text-[var(--text-primary)]">
                    {{ trail.title }}
                  </h3>
                  @if (trail.description) {
                    <p class="mt-2 text-sm text-[var(--text-body)]">{{ trail.description }}</p>
                  }
                  <p class="tabular-nums mt-3 text-xs font-bold text-[var(--brand-accent)]">
                    {{ trail.articles_count }} artigo(s) associado(s)
                  </p>
                </article>
              }
            }
          </div>
        }
      </section>
    </div>
  `,
})
export class ExploradoresGuiaComponent implements OnInit {
  private readonly bibleService = inject(BibleService, { optional: true });
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly passport = inject(ExploradoresPassportService);
  private readonly toast = inject(ToastService, { optional: true });

  readonly quarter = EXPLORADORES_CURRENT_QUARTER;
  readonly lessons = EXPLORADORES_2027_Q1_LESSONS;
  readonly weeklyStages = EXPLORADORES_WEEKLY_STAGES;
  readonly defaultLessonFallback = EXPLORADORES_DEFAULT_LESSON_FALLBACK;

  readonly breadcrumbs: BreadcrumbItem[] = [
    { label: 'Exploradores', url: '/exploradores' },
    { label: 'Guia de Estudos' },
  ];

  readonly today = signal<TodayExpedition | null>(null);
  readonly selectedLessonKey = signal<string>(this.lessons[0].lessonKey);
  readonly selectedLesson = computed<ExploradoresQuarterLesson | undefined>(
    () => this.lessons.find((l) => l.lessonKey === this.selectedLessonKey()) ?? this.lessons[0],
  );
  readonly passportCompletedCount = computed(() =>
    this.passport.completedCount(this.selectedLessonKey()),
  );

  readonly apiTrails = signal<readonly StudyTrailItem[]>([]);
  readonly trailsLoading = signal<boolean>(false);
  readonly trailsError = signal<boolean>(false);

  constructor() {
    afterNextRender(() => {
      this.passport.hydrateFromStorage();
      const resolved = resolveTodayExpedition();
      this.today.set(resolved);
      this.selectedLessonKey.set(resolved.lesson.lessonKey);
    });
  }

  ngOnInit(): void {
    this.seo.update({
      title: 'Guia de Estudos 1º Tri 2027 ("Graça que Salva") — Lamed Exploradores',
      description:
        'Trilha completa das 13 lições do 1º Trimestre de 2027 ("Graça que Salva") e roteiro semanal de 8 etapas para Exploradores de 10 a 12 anos.',
      path: '/exploradores/guia-de-estudos',
      type: 'website',
    });

    this.loadTrails();
  }

  selectLesson(lessonKey: string): void {
    this.selectedLessonKey.set(lessonKey);
  }

  isTodayStage(stageOrder: number): boolean {
    if (stageOrder === 8) {
      return false;
    }
    const t = this.today();
    return Boolean(t && t.lesson.lessonKey === this.selectedLessonKey() && t.stageOrder === stageOrder);
  }

  isStageDone(stageOrder: number): boolean {
    return this.passport.isCompleted(this.selectedLessonKey(), stageOrder);
  }

  toggleStage(stageOrder: number): void {
    this.passport.toggle(this.selectedLessonKey(), stageOrder);
  }

  resetCurrentLesson(): void {
    const key = this.selectedLessonKey();
    this.passport.resetLesson(key);
    this.toast?.info(`Marcações de ${key} limpas neste aparelho.`);
  }

  printWeekGuide(): void {
    globalThis.print?.();
  }

  trailQueryParams(trail: StudyTrailItem): Record<string, string> | null {
    if (trail.pillar) {
      return { pillar: trail.pillar };
    }
    if (trail.books && trail.books.length > 0) {
      return { book: trail.books[0] };
    }
    return null;
  }

  loadTrails(): void {
    if (!this.bibleService) {
      return;
    }
    this.trailsLoading.set(true);
    this.trailsError.set(false);
    this.bibleService
      .listStudyTrails('exploradores')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.apiTrails.set(res.items ?? []);
          this.trailsLoading.set(false);
        },
        error: () => {
          this.apiTrails.set([]);
          this.trailsError.set(true);
          this.trailsLoading.set(false);
        },
      });
  }
}
