import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { SeoService } from '../../core/seo/seo.service';
import { BibleService, type StudyTrailItem } from '../../core/services/bible.service';
import { BreadcrumbItem, BreadcrumbsComponent } from '../../shared/ui';
import {
  EXPLORADORES_2027_Q1_LESSONS,
  EXPLORADORES_CURRENT_QUARTER,
  EXPLORADORES_WEEKLY_STAGES,
} from './exploradores-quarter.data';

@Component({
  selector: 'lmd-exploradores-guia',
  standalone: true,
  imports: [RouterLink, BreadcrumbsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-10">
      <lmd-breadcrumbs [items]="breadcrumbs" currentPath="/exploradores/guia-de-estudos" />

      <header
        class="rounded-[var(--hero-radius,1.75rem)] bg-[var(--bg-sculpt)] p-6 text-[var(--text-on-sculpt)] shadow-[var(--shadow-elevated)] sm:p-8 lg:p-10"
      >
        <p class="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--link-on-dark)]">
          {{ quarter.label }} · {{ quarter.ageRange }}
        </p>
        <h1 class="mt-2 font-extrabold text-[var(--text-on-sculpt)] [text-wrap:balance]">
          Guia de Estudos — "{{ quarter.themeTitle }}"
        </h1>
        <p class="reading-measure mt-3 text-sm leading-relaxed text-[var(--text-on-sculpt)]/90 sm:text-base">
          Acompanhe as 13 lições do trimestre em sequência e percorra as 8 etapas semanais da
          expedição para fixar cada história bíblica.
        </p>
      </header>

      <!-- Trilha das 13 lições do 1º Tri 2027 -->
      <section aria-labelledby="exploradores-lessons-heading" class="space-y-5">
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
            <li
              class="flex flex-col justify-between gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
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
                <a
                  routerLink="/exploradores/videos"
                  [queryParams]="{ lesson_key: lesson.lessonKey }"
                  class="inline-flex min-h-[2.75rem] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface-warm)] px-4 text-xs font-extrabold text-[var(--text-primary)] hover:opacity-90"
                >
                  Vídeos da lição
                </a>
                <a
                  routerLink="/exploradores/artigos"
                  class="inline-flex min-h-[2.75rem] items-center px-2 text-xs font-extrabold text-[var(--brand-accent)] underline underline-offset-4"
                >
                  Artigos de apoio
                </a>
              </div>
            </li>
          }
        </ol>
      </section>

      <!-- 8 Etapas Semanais -->
      <section
        aria-labelledby="exploradores-stages-heading"
        class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]"
      >
        <h2 id="exploradores-stages-heading" class="font-extrabold text-[var(--text-primary)]">
          Estrutura Semanal de 8 Etapas
        </h2>
        <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          @for (stage of weeklyStages; track stage.order) {
            <div class="rounded-xl bg-[var(--bg-surface-warm)] p-4">
              <p class="tabular-nums text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                {{ stage.dayLabel }}
              </p>
              <p class="mt-1 text-sm font-extrabold text-[var(--text-primary)]">
                {{ stage.title }}
              </p>
            </div>
          }
        </div>
      </section>

      <!-- Trilhas complementares vindas da API (leitura opcional) -->
      @if (apiTrails().length > 0) {
        <section aria-labelledby="exploradores-api-trails-heading" class="space-y-4">
          <h2 id="exploradores-api-trails-heading" class="font-extrabold text-[var(--text-primary)]">
            Trilhas Temáticas Complementares
          </h2>
          <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
            @for (trail of apiTrails(); track trail.id) {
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
          </div>
        </section>
      }
    </div>
  `,
})
export class ExploradoresGuiaComponent implements OnInit {
  private readonly bibleService = inject(BibleService, { optional: true });
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly quarter = EXPLORADORES_CURRENT_QUARTER;
  readonly lessons = EXPLORADORES_2027_Q1_LESSONS;
  readonly weeklyStages = EXPLORADORES_WEEKLY_STAGES;

  readonly breadcrumbs: BreadcrumbItem[] = [
    { label: 'Exploradores', url: '/exploradores' },
    { label: 'Guia de Estudos' },
  ];

  readonly apiTrails = signal<readonly StudyTrailItem[]>([]);

  ngOnInit(): void {
    this.seo.update({
      title: 'Guia de Estudos 1º Tri 2027 ("Graça que Salva") — Lamed Exploradores',
      description:
        'Trilha completa das 13 lições do 1º Trimestre de 2027 ("Graça que Salva") e 8 etapas semanais para Exploradores de 10 a 12 anos.',
      path: '/exploradores/guia-de-estudos',
      type: 'website',
    });

    if (this.bibleService) {
      this.bibleService
        .listStudyTrails('exploradores')
        .pipe(
          catchError(() => of({ items: [] })),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((res) => {
          this.apiTrails.set(res.items ?? []);
        });
    }
  }
}
