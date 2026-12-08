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
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { SeoService } from '../../core/seo/seo.service';
import type { BundleDetail, BundleSummary } from '../../core/services/bundle.service';
import { HomeService } from '../../core/services/home.service';
import { PillButtonComponent, SkeletonComponent } from '../../shared/ui';

interface LinkInBioAction {
  readonly label: string;
  readonly subtitle: string;
  readonly href?: string;
  readonly routerLink?: string;
  readonly external?: boolean;
  readonly highlight?: boolean;
}

const BIO_ACTIONS: readonly LinkInBioAction[] = [
  {
    label: 'YouTube (@Lamed148)',
    subtitle: 'Aulas semanais & Shorts',
    href: LAMED_SOCIAL_LINKS.youtube,
    external: true,
    highlight: true,
  },
  {
    label: 'Instagram (@lamed148)',
    subtitle: 'Bastidores, avisos & reflexões',
    href: LAMED_SOCIAL_LINKS.instagram,
    external: true,
  },
  {
    label: 'TikTok (@lamed148)',
    subtitle: 'Vídeos curtos dinâmicos',
    href: LAMED_SOCIAL_LINKS.tiktok,
    external: true,
  },
  {
    label: 'Mapa & Ranking de Abraços',
    subtitle: 'Veja sua Base Teen no Ranking',
    routerLink: '/abracos',
  },
  {
    label: 'Apoie o Lamed',
    subtitle: 'Clube de Membros YouTube (55% social/missionário)',
    routerLink: '/apoie',
  },
  {
    label: 'Fale Conosco / Pedido de Oração',
    subtitle: 'Atendimento e oração diária pela equipe',
    routerLink: '/contato',
  },
  {
    label: 'Artigos & Site Completo',
    subtitle: 'Explore todo o acervo bíblico gratuito',
    routerLink: '/',
  },
];

@Component({
  selector: 'lmd-siga-nos',
  standalone: true,
  imports: [RouterLink, PillButtonComponent, SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mx-auto max-w-xl space-y-8">
      <!-- 1. Topo Compacto da Marca -->
      <header class="flex flex-col items-center space-y-3 text-center">
        <img
          src="/assets/brand/lamed-logo.png"
          alt="Logo oficial do Ministério Lamed"
          width="88"
          height="88"
          class="h-22 w-22 rounded-full border-2 border-[var(--brand-action)] bg-[var(--bg-surface)] object-cover shadow-[var(--shadow-card)]"
        />
        <div class="space-y-1">
          <h1 class="text-2xl font-extrabold text-[var(--text-primary)]">
            Lamed (&#64;Lamed148)
          </h1>
          <p class="reading-measure text-sm text-[var(--text-body)]">
            Estudo bíblico profundo para adolescentes, jovens e professores
          </p>
        </div>
      </header>

      <!-- 2. Card Dinâmico em Destaque: Bundle da Semana -->
      <section aria-labelledby="siga-bundle-heading" data-siga-bundle>
        @if (loading()) {
          <lmd-skeleton variant="card" [count]="1" />
        } @else {
          @if (latestBundle(); as bundle) {
            <div
              class="space-y-4 rounded-[var(--hero-radius)] border border-[var(--border-strong)] bg-[var(--bg-sculpt)] p-5 text-[var(--text-on-sculpt)] shadow-[var(--shadow-elevated)] sm:p-6"
            >
              <div class="space-y-1.5">
                <span
                  class="inline-flex rounded-full border border-[#f8941b]/40 bg-[#41301f] px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[#f8941b]"
                >
                  Material da Semana
                </span>
                <h2 id="siga-bundle-heading" class="text-xl font-extrabold text-[#fffaf2]">
                  {{ bundle.title }}
                </h2>
                <p class="text-sm leading-relaxed text-[#e8d9c7]">
                  {{ bundle.description }}
                </p>
              </div>

              <div class="flex flex-wrap gap-2.5">
                <lmd-pill-button [routerLink]="['/bundle', bundle.id]" variant="amber" size="md">
                  Abrir Bundle
                </lmd-pill-button>

                @if (bundle.zip_url) {
                  <lmd-pill-button
                    [href]="bundle.zip_url"
                    target="_blank"
                    variant="wine"
                    size="md"
                  >
                    Baixar .ZIP
                  </lmd-pill-button>
                }

                @if (bundle.video_id) {
                  <lmd-pill-button
                    [href]="'https://www.youtube.com/watch?v=' + bundle.video_id"
                    target="_blank"
                    variant="ghost"
                    size="md"
                  >
                    <span class="text-[#fffaf2]">Assistir Aula ↗</span>
                  </lmd-pill-button>
                }
              </div>
            </div>
          } @else {
            <div
              class="flex flex-col items-start justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-5 sm:flex-row sm:items-center"
            >
              <div class="space-y-1">
                <h2 id="siga-bundle-heading" class="text-base font-extrabold text-[var(--text-primary)]">
                  Biblioteca de Kits Semanais
                </h2>
                <p class="text-xs text-[var(--text-body)]">
                  Slides, PDFs e infográficos gratuitos para sua classe.
                </p>
              </div>
              <lmd-pill-button routerLink="/materiais-extras" variant="amber" size="md">
                Materiais Extras ↗
              </lmd-pill-button>
            </div>
          }
        }
      </section>

      <!-- 3. Pilha de Botões (>= 52px de altura para ergonomia mobile) -->
      <nav aria-label="Links principais do Lamed">
        <ul class="space-y-3">
          @for (action of actions; track action.label) {
            <li>
              @if (action.href) {
                <a
                  data-siga-link
                  [href]="action.href"
                  [attr.target]="action.external ? '_blank' : null"
                  [attr.rel]="action.external ? 'noopener noreferrer' : null"
                  [class.border-[var(--brand-action)]]="action.highlight"
                  [class.bg-[var(--bg-surface-warm)]]="action.highlight"
                  class="flex min-h-[52px] w-full items-center justify-between gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-0.5"
                >
                  <span class="min-w-0">
                    <span class="block text-sm font-extrabold text-[var(--text-primary)]">
                      {{ action.label }}
                    </span>
                    <span class="block text-xs text-[var(--text-muted)]">
                      {{ action.subtitle }}
                    </span>
                  </span>
                  <span aria-hidden="true" class="text-base font-extrabold text-[var(--brand-accent)]">
                    ↗
                  </span>
                </a>
              } @else if (action.routerLink) {
                <a
                  data-siga-link
                  [routerLink]="action.routerLink"
                  class="flex min-h-[52px] w-full items-center justify-between gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-0.5"
                >
                  <span class="min-w-0">
                    <span class="block text-sm font-extrabold text-[var(--text-primary)]">
                      {{ action.label }}
                    </span>
                    <span class="block text-xs text-[var(--text-muted)]">
                      {{ action.subtitle }}
                    </span>
                  </span>
                  <span aria-hidden="true" class="text-base font-extrabold text-[var(--brand-accent)]">
                    →
                  </span>
                </a>
              }
            </li>
          }
        </ul>
      </nav>
    </div>
  `,
})
export class SigaNosComponent implements OnInit {
  private readonly homeService = inject(HomeService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly actions = BIO_ACTIONS;
  readonly loading = signal<boolean>(true);
  readonly latestBundle = signal<BundleSummary | BundleDetail | null>(null);

  ngOnInit(): void {
    this.seo.update({
      title: 'Siga-nos — Links Oficiais do Lamed (@Lamed148)',
      description:
        'Acesse em um toque o Bundle da Semana, YouTube @Lamed148, Instagram, TikTok, Mapa de Abraços e apoio oficial do Ministério Lamed.',
      path: '/siga-nos',
      type: 'website',
    });

    this.homeService
      .getSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (summary) => {
          this.latestBundle.set(summary.latest_bundle);
          this.loading.set(false);
        },
        error: () => {
          this.latestBundle.set(null);
          this.loading.set(false);
        },
      });
  }
}
