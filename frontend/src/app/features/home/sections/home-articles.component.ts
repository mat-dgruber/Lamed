import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ArticleSummary } from '../../../core/services/article.service';
import { RevealDirective } from '../../../shared/ui';
import { articleCoverUrl, articlePrimaryTag, formatHomeDate } from '../home-formatters.utils';

@Component({
  selector: 'lmd-home-articles',
  standalone: true,
  imports: [RouterLink, RevealDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* Exceção documentada (spec v4 §2): cantos assimétricos só em capas de mídia. */
    .lmd-article-cover-lead {
      border-radius: 24px 4px 24px 4px;
    }

    .lmd-article-cover-side {
      border-radius: 4px 24px 4px 24px;
    }
  `,
  template: `
    <section lmdReveal aria-labelledby="home-articles-title" class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
      <div class="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <h2
          id="home-articles-title"
          class="font-serif text-2xl font-extrabold tracking-[-0.02em] text-[var(--text-primary)] [text-wrap:balance] sm:text-4xl"
        >
          Últimos Artigos
        </h2>
        <a
          routerLink="/artigos"
          class="inline-flex min-h-[44px] items-center rounded-sm text-sm font-extrabold text-[var(--brand-accent)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-action)]"
        >
          Ver todos{{ totalArticles() ? ' os ' + totalArticles() : '' }} artigos →
        </a>
      </div>

      @if (leadArticle(); as lead) {
        <div class="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <!-- Destaque: capa em cima, texto embaixo (7 cols com secundários; 12 sem) -->
          <article
            [class]="
              secondaryArticles().length > 0
                ? 'flex min-w-0 flex-col gap-6 lg:col-span-7'
                : 'flex min-w-0 flex-col gap-6 lg:col-span-12 lg:flex-row lg:items-center lg:gap-10'
            "
          >
            <img
              [src]="coverUrl(lead)"
              alt=""
              loading="lazy"
              decoding="async"
              class="lmd-article-cover-lead aspect-[16/9] w-full object-cover lg:flex-1"
            />

            <div class="flex min-w-0 flex-col justify-between gap-6" [class.lg:flex-1]="secondaryArticles().length === 0">
              <div class="space-y-4">
                <div class="flex flex-wrap items-baseline gap-2.5 text-xs font-bold text-[var(--text-muted)]">
                  <span class="text-[var(--brand-accent)]">{{ primaryTag(lead) }}</span>
                  <span aria-hidden="true">·</span>
                  <time class="tabular-nums" [attr.datetime]="lead.published_at">
                    {{ formatDate(lead.published_at) }}
                  </time>
                  @if (lead.reading_time_minutes) {
                    <span aria-hidden="true">·</span>
                    <span class="tabular-nums">{{ lead.reading_time_minutes }} min</span>
                  }
                </div>

                <h3 class="font-serif text-2xl font-extrabold leading-tight text-[var(--text-primary)] [text-wrap:balance] sm:text-3xl">
                  <a
                    [routerLink]="['/article', lead.slug || lead.id]"
                    class="rounded-sm transition-colors hover:text-[var(--brand-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-action)]"
                  >
                    {{ lead.title }}
                  </a>
                </h3>

                <p class="reading-measure text-sm leading-relaxed text-[var(--text-body)] [text-wrap:pretty] sm:text-base">
                  {{ lead.summary }}
                </p>
              </div>

              <div class="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span
                  class="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-4 text-xs font-bold text-[var(--text-body)]"
                >
                  Por {{ lead.author }}
                </span>
                <a
                  [routerLink]="['/article', lead.slug || lead.id]"
                  class="inline-flex min-h-[44px] items-center rounded-full border border-[var(--brand-accent)] px-5 text-sm font-extrabold text-[var(--brand-accent)] transition-colors hover:bg-[var(--bg-surface-warm)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-action)]"
                >
                  Ler artigo →
                </a>
              </div>
            </div>
          </article>

          <!-- Secundários: lista com miniatura à esquerda e hairlines entre itens -->
          @if (secondaryArticles().length > 0) {
            <div class="divide-y divide-[var(--border-subtle)] lg:col-span-5">
              @for (article of secondaryArticles(); track article.id) {
                <article class="group py-5 first:pt-0 last:pb-0">
                  <a
                    [routerLink]="['/article', article.slug || article.id]"
                    class="flex min-h-[48px] items-start gap-4 rounded-sm active:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-action)]"
                  >
                    <img
                      [src]="coverUrl(article)"
                      alt=""
                      loading="lazy"
                      decoding="async"
                      class="lmd-article-cover-side aspect-[4/3] w-28 shrink-0 object-cover sm:w-32"
                    />
                    <div class="min-w-0 flex-1 space-y-1.5">
                      <div class="flex flex-wrap items-baseline gap-2 text-xs font-bold text-[var(--text-muted)]">
                        <span class="text-[var(--brand-accent)]">{{ primaryTag(article) }}</span>
                        <span aria-hidden="true">·</span>
                        <time class="tabular-nums" [attr.datetime]="article.published_at">
                          {{ formatDate(article.published_at) }}
                        </time>
                      </div>
                      <h3 class="font-serif text-lg font-extrabold leading-snug text-[var(--text-primary)] transition-colors group-hover:text-[var(--brand-accent)]">
                        {{ article.title }}
                      </h3>
                      <p class="line-clamp-2 text-sm text-[var(--text-body)]">
                        {{ article.summary }}
                      </p>
                    </div>
                  </a>
                </article>
              }
            </div>
          }
        </div>
      } @else {
        <p data-home-articles-empty class="text-sm text-[var(--text-muted)]">
          Novos artigos exegéticos estão sendo preparados. Explore o acervo completo em
          <a routerLink="/artigos" class="font-bold text-[var(--brand-accent)] underline">Artigos</a>.
        </p>
      }
    </section>
  `,
})
export class HomeArticlesComponent {
  readonly articles = input<readonly ArticleSummary[]>([]);
  readonly totalArticles = input<number | null>(null);

  readonly leadArticle = computed(() => this.articles()[0] ?? null);
  readonly secondaryArticles = computed(() => this.articles().slice(1, 5));

  readonly primaryTag = articlePrimaryTag;
  readonly formatDate = formatHomeDate;
  readonly coverUrl = articleCoverUrl;
}
