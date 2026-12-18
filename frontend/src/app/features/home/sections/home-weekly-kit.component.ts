import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { BundleDetail, BundleSummary } from '../../../core/services/bundle.service';
import { RevealDirective, VideoFacadeComponent } from '../../../shared/ui';
import { bundleBadgeLabel, bundleResourceLabels, formatHomeDate } from '../home-formatters.utils';

@Component({
  selector: 'lmd-home-weekly-kit',
  standalone: true,
  imports: [RouterLink, VideoFacadeComponent, RevealDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-kit-container {
      container-type: inline-size;
    }

    @container (min-width: 720px) {
      .lmd-kit-grid {
        grid-template-columns: repeat(12, minmax(0, 1fr));
      }
      .lmd-kit-copy {
        grid-column: span 6 / span 6;
      }
      .lmd-kit-media {
        grid-column: span 6 / span 6;
      }
    }
  `,
  template: `
    <section lmdReveal aria-labelledby="home-weekly-kit-title" class="lmd-kit-container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
      @if (bundle(); as item) {
        <div
          class="lmd-kit-grid grid grid-cols-1 items-center gap-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8"
        >
          <div class="lmd-kit-copy min-w-0 space-y-5">
            <span
              class="inline-flex items-center rounded-full bg-[var(--bg-surface-warm)] px-3.5 py-1 text-xs font-extrabold text-[var(--brand-accent)]"
            >
              {{ badgeLabel(item) }}
            </span>

            <h2
              id="home-weekly-kit-title"
              class="font-serif text-2xl font-extrabold leading-tight tracking-[-0.02em] text-[var(--text-primary)] [text-wrap:balance] sm:text-3xl"
            >
              {{ item.title }}
            </h2>

            <p class="reading-measure text-sm leading-relaxed text-[var(--text-body)] [text-wrap:pretty] sm:text-base">
              {{ item.description }}
            </p>

            @if (resourceLabels(item).length > 0) {
              <ul aria-label="Recursos inclusos no kit da semana" class="flex flex-wrap gap-2">
                @for (resource of resourceLabels(item); track resource) {
                  <li
                    class="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3 py-1 text-xs font-bold text-[var(--text-body)]"
                  >
                    {{ resource }}
                  </li>
                }
              </ul>
            }

            <div class="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
              <a
                [routerLink]="['/bundle', item.id]"
                class="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-[var(--brand-action)] px-6 py-2.5 text-sm font-extrabold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] active:opacity-85 sm:w-auto"
              >
                Abrir Kit Completo →
              </a>

              @if (item.zip_url) {
                <a
                  [href]="item.zip_url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-[var(--border-strong)] px-5 py-2.5 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-warm)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-action)] active:opacity-85 sm:w-auto"
                >
                  Baixar Tudo (.ZIP)
                </a>
              }
            </div>
          </div>

          <div class="lmd-kit-media min-w-0 space-y-3">
            <div class="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)]">
              @if (item.video_id) {
                <lmd-video-facade [videoId]="item.video_id" [title]="item.title" />
              } @else if (item.thumbnail_url) {
                <img
                  [src]="item.thumbnail_url"
                  alt=""
                  loading="lazy"
                  decoding="async"
                  class="aspect-video w-full object-cover"
                />
              } @else {
                <div class="flex aspect-video items-center justify-center p-6 text-center">
                  <p class="text-sm font-bold text-[var(--text-primary)]">
                    Kit completo com slides, PDFs e materiais de apoio para a classe.
                  </p>
                </div>
              }
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span class="font-bold">{{ item.author || 'Equipe Lamed' }}</span>
              <time class="tabular-nums" [attr.datetime]="item.published_at">
                {{ formatDate(item.published_at) }}
              </time>
            </div>
          </div>
        </div>
      } @else {
        <div
          class="flex flex-col justify-between gap-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:p-8"
        >
          <div class="space-y-2">
            <h2 id="home-weekly-kit-title" class="font-serif text-2xl font-extrabold text-[var(--text-primary)]">
              Próximo kit em preparação
            </h2>
            <p class="reading-measure text-sm text-[var(--text-body)] sm:text-base">
              Enquanto o próximo estudo semanal é publicado, explore toda a biblioteca gratuita de
              slides, PDFs e infográficos.
            </p>
          </div>
          <a
            routerLink="/materiais-extras"
            class="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center rounded-full bg-[var(--brand-action)] px-6 py-2.5 text-sm font-extrabold text-[var(--text-on-action)] hover:bg-[var(--brand-action-hover)] sm:w-auto"
          >
            Ver todos os bundles →
          </a>
        </div>
      }
    </section>
  `,
})
export class HomeWeeklyKitComponent {
  readonly bundle = input<BundleSummary | BundleDetail | null>(null);

  readonly badgeLabel = bundleBadgeLabel;
  readonly resourceLabels = bundleResourceLabels;
  readonly formatDate = formatHomeDate;
}
