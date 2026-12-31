import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { DEFAULT_VERTICAL, type Vertical } from '../../core/models/vertical.model';
import { SeoService } from '../../core/seo/seo.service';
import {
  CountUpComponent,
  KpiAbracosComponent,
  NotchedCardComponent,
  PillButtonComponent,
  RevealDirective,
  SculptHeroComponent,
  ShareBarComponent,
} from '../../shared/ui';

type ChartSlice = 'social' | 'operacao';

interface BreakdownDestination {
  readonly id: string;
  readonly label: string;
  readonly percent: number;
  readonly barWidth: string;
  readonly barClass: string;
  readonly description: string;
}

const BREAKDOWN_DESTINATIONS: readonly BreakdownDestination[] = [
  {
    id: 'missao',
    label: 'Missão Global',
    percent: 20,
    barWidth: '36.36%',
    barClass: 'bg-[var(--status-warning)]',
    description:
      'Apoio a missionários dedicados que levam a mensagem bíblica a diversas regiões do mundo.',
  },
  {
    id: 'adra',
    label: 'Projetos Sociais (ADRA)',
    percent: 20,
    barWidth: '36.36%',
    barClass: 'bg-[var(--status-success)]',
    description:
      'Assistência comunitária e humanitária a famílias em situação de vulnerabilidade.',
  },
  {
    id: 'dizimo',
    label: 'Dízimo',
    percent: 10,
    barWidth: '18.18%',
    barClass: 'bg-[var(--brand-accent)]',
    description: 'Contribuição bíblica que suporta a estrutura ministerial e pastoral mais ampla.',
  },
  {
    id: 'oferta',
    label: 'Oferta (IASD)',
    percent: 5,
    barWidth: '9.09%',
    barClass: 'bg-[var(--status-info)]',
    description: 'Subsidia frentes de atuação e projetos da Igreja Adventista do Sétimo Dia.',
  },
];

@Component({
  selector: 'lmd-apoie',
  standalone: true,
  imports: [
    CountUpComponent,
    SculptHeroComponent,
    NotchedCardComponent,
    PillButtonComponent,
    RevealDirective,
    ShareBarComponent,
    KpiAbracosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-motion': 'lively' },
  styles: `
    .lmd-donut-arc {
      transition:
        stroke-width var(--dur-fast) var(--ease-out),
        opacity var(--dur-fast) var(--ease-out);
      cursor: pointer;
    }

    .lmd-donut-arc--social {
      animation: lmd-donut-social 700ms var(--ease-out) backwards;
    }

    .lmd-donut-arc--operacao {
      animation: lmd-donut-operacao 700ms var(--ease-out) 120ms backwards;
    }

    .lmd-bar-fill {
      transform-origin: left center;
      transition: filter var(--dur-fast) var(--ease-out), transform var(--dur-fast) var(--ease-out);
    }

    [data-breakdown-item]:not(.lmd-reveal) .lmd-bar-fill,
    [data-breakdown-item].is-in .lmd-bar-fill {
      animation: lmd-bar-fill 600ms var(--ease-out) backwards;
    }

    @keyframes lmd-donut-social {
      from {
        stroke-dashoffset: 138.23;
      }
      to {
        stroke-dashoffset: 0;
      }
    }

    @keyframes lmd-donut-operacao {
      from {
        stroke-dashoffset: 113.1;
      }
      to {
        stroke-dashoffset: 0;
      }
    }

    @keyframes lmd-bar-fill {
      from {
        transform: scaleX(0);
      }
      to {
        transform: scaleX(1);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-donut-arc--social,
      .lmd-donut-arc--operacao,
      [data-breakdown-item]:not(.lmd-reveal) .lmd-bar-fill,
      [data-breakdown-item].is-in .lmd-bar-fill {
        animation: none;
      }
    }
  `,
  template: `
    <div class="space-y-12">
      <!-- Dobra 1 — Transparência: protagonista da página -->
      <section
        aria-labelledby="apoie-hero-title"
        class="rounded-[var(--hero-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-elevated)] sm:p-10"
      >
        <div class="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-center">
          <div class="space-y-5">
            <p data-eyebrow class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
              Prestação de contas
            </p>
            <h1
              id="apoie-hero-title"
              class="text-balance text-4xl font-extrabold leading-tight tracking-tight text-[var(--text-primary)] sm:text-5xl"
            >
              Transparência e Impacto
            </h1>
            <p class="max-w-[65ch] text-pretty text-base leading-relaxed text-[var(--text-body)]">
              Todo o acervo do Lamed permanece 100% gratuito. Quem apoia financeiramente ajuda a
              multiplicar estudos bíblicos e projetos missionários com prestação de contas clara.
            </p>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div
                class="rounded-[var(--card-radius)] border bg-[var(--bg-surface-warm)] p-5 transition-all duration-[var(--dur-fast)]"
                [class.border-[var(--brand-accent)]]="activeSlice() === 'social'"
                [class.ring-2]="activeSlice() === 'social'"
                [class.ring-[var(--brand-accent)]]="activeSlice() === 'social'"
                [class.border-[var(--border-subtle)]]="activeSlice() !== 'social'"
                (mouseenter)="hoveredSlice.set('social')"
                (mouseleave)="hoveredSlice.set(null)"
              >
                <p class="tabular-nums text-4xl font-extrabold text-[var(--brand-accent)]">
                  <lmd-count-up [value]="55" suffix="%" />
                </p>
                <p class="mt-1 text-sm font-bold text-[var(--text-primary)]">Social e Missionário</p>
                <p class="mt-1 text-sm text-[var(--text-body)]">
                  Ações sociais, doações missionárias e apoio a projetos comunitários.
                </p>
              </div>

              <div
                class="rounded-[var(--card-radius)] border bg-[var(--bg-surface-warm)] p-5 transition-all duration-[var(--dur-fast)]"
                [class.border-[var(--status-warning)]]="activeSlice() === 'operacao'"
                [class.ring-2]="activeSlice() === 'operacao'"
                [class.ring-[var(--status-warning)]]="activeSlice() === 'operacao'"
                [class.border-[var(--border-subtle)]]="activeSlice() !== 'operacao'"
                (mouseenter)="hoveredSlice.set('operacao')"
                (mouseleave)="hoveredSlice.set(null)"
              >
                <p class="tabular-nums text-4xl font-extrabold text-[var(--text-primary)]">
                  <lmd-count-up [value]="45" suffix="%" />
                </p>
                <p class="mt-1 text-sm font-bold text-[var(--text-primary)]">Operação e Produção</p>
                <p class="mt-1 text-sm text-[var(--text-body)]">
                  Infraestrutura web, equipamentos, edição audiovisual e novos materiais.
                </p>
              </div>
            </div>
          </div>

          <figure
            class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6"
          >
            <div class="flex justify-center">
              <svg
                data-transparency-chart
                role="img"
                aria-label="Gráfico de distribuição financeira: 55% para projetos sociais e missionários e 45% para operação e produção de conteúdo"
                width="220"
                height="220"
                viewBox="0 0 120 120"
              >
                <circle
                  data-chart-slice="operacao"
                  cx="60"
                  cy="60"
                  r="40"
                  fill="none"
                  class="lmd-donut-arc lmd-donut-arc--operacao [stroke:var(--status-warning)]"
                  [class.opacity-40]="activeSlice() === 'social'"
                  [attr.stroke-width]="activeSlice() === 'operacao' ? 21 : 18"
                  stroke-dasharray="113.1 251.33"
                  transform="rotate(108 60 60)"
                  (mouseenter)="hoveredSlice.set('operacao')"
                  (mouseleave)="hoveredSlice.set(null)"
                  (click)="toggleSlice('operacao')"
                />
                <circle
                  data-chart-slice="social"
                  cx="60"
                  cy="60"
                  r="40"
                  fill="none"
                  class="lmd-donut-arc lmd-donut-arc--social [stroke:var(--brand-accent)]"
                  [class.opacity-40]="activeSlice() === 'operacao'"
                  [attr.stroke-width]="activeSlice() === 'social' ? 21 : 18"
                  stroke-dasharray="138.23 251.33"
                  transform="rotate(-90 60 60)"
                  (mouseenter)="hoveredSlice.set('social')"
                  (mouseleave)="hoveredSlice.set(null)"
                  (click)="toggleSlice('social')"
                />
                <text
                  data-chart-center-value
                  x="60"
                  y="57"
                  text-anchor="middle"
                  font-size="18"
                  font-weight="800"
                  class="tabular-nums fill-[var(--text-primary)]"
                >
                  {{ centerPercent() }}
                </text>
                <text
                  data-chart-center-label
                  x="60"
                  y="72"
                  text-anchor="middle"
                  font-size="8.5"
                  font-weight="700"
                  class="fill-[var(--text-muted)]"
                >
                  {{ centerLabel() }}
                </text>
              </svg>
            </div>
            <div class="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                data-chart-toggle="social"
                [attr.aria-pressed]="selectedSlice() === 'social'"
                (click)="toggleSlice('social')"
                (mouseenter)="hoveredSlice.set('social')"
                (mouseleave)="hoveredSlice.set(null)"
                class="inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold transition-colors"
                [class.border-[var(--brand-accent)]]="activeSlice() === 'social'"
                [class.bg-[var(--bg-surface-warm)]]="activeSlice() === 'social'"
                [class.text-[var(--text-primary)]]="activeSlice() === 'social'"
                [class.border-[var(--border-subtle)]]="activeSlice() !== 'social'"
                [class.text-[var(--text-muted)]]="activeSlice() !== 'social'"
              >
                <span class="h-2.5 w-2.5 rounded-full bg-[var(--brand-accent)]" aria-hidden="true"></span>
                <span>55% Social</span>
              </button>
              <button
                type="button"
                data-chart-toggle="operacao"
                [attr.aria-pressed]="selectedSlice() === 'operacao'"
                (click)="toggleSlice('operacao')"
                (mouseenter)="hoveredSlice.set('operacao')"
                (mouseleave)="hoveredSlice.set(null)"
                class="inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold transition-colors"
                [class.border-[var(--status-warning)]]="activeSlice() === 'operacao'"
                [class.bg-[var(--bg-surface-warm)]]="activeSlice() === 'operacao'"
                [class.text-[var(--text-primary)]]="activeSlice() === 'operacao'"
                [class.border-[var(--border-subtle)]]="activeSlice() !== 'operacao'"
                [class.text-[var(--text-muted)]]="activeSlice() !== 'operacao'"
              >
                <span class="h-2.5 w-2.5 rounded-full bg-[var(--status-warning)]" aria-hidden="true"></span>
                <span>45% Operação</span>
              </button>
            </div>
            <figcaption class="text-center text-xs text-[var(--text-muted)]">
              100% transparente: 55% para projetos sociais e missionários, 45% para operação.
            </figcaption>
          </figure>
        </div>

        <!-- Detalhamento dos 55% -->
        <div class="mt-10 grid gap-8 border-t border-[var(--border-subtle)] pt-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div class="space-y-5">
            <h2 id="apoie-breakdown-title" class="text-xl font-extrabold text-[var(--text-primary)]">
              Para onde vai o 55%
            </h2>
            <ul class="space-y-3">
              @for (item of breakdownDestinations; track item.id) {
                <li
                  lmdReveal
                  [lmdRevealIndex]="$index"
                  data-breakdown-item
                  [attr.data-breakdown-id]="item.id"
                  [attr.data-percent]="item.percent"
                  role="button"
                  tabindex="0"
                  [attr.aria-pressed]="selectedBreakdown() === item.id"
                  class="cursor-pointer space-y-2 rounded-xl border border-transparent p-2.5 transition-colors duration-[var(--dur-fast)]"
                  [class.bg-[var(--bg-surface-warm)]]="activeBreakdown() === item.id"
                  [class.border-[var(--border-subtle)]]="activeBreakdown() === item.id"
                  (mouseenter)="hoveredBreakdown.set(item.id)"
                  (mouseleave)="hoveredBreakdown.set(null)"
                  (click)="toggleBreakdown(item.id)"
                  (keydown.enter)="toggleBreakdown(item.id)"
                  (keydown.space)="$event.preventDefault(); toggleBreakdown(item.id)"
                >
                  <div class="flex items-baseline justify-between gap-3">
                    <span class="text-sm font-bold text-[var(--text-primary)]">{{ item.label }}</span>
                    <span class="tabular-nums text-sm font-extrabold text-[var(--text-primary)]">
                      {{ item.percent }}%
                    </span>
                  </div>
                  <div class="h-3 overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                    <div
                      class="lmd-bar-fill h-3 rounded-full"
                      [class]="item.barClass"
                      [style.width]="item.barWidth"
                      [class.scale-y-110]="activeBreakdown() === item.id"
                    ></div>
                  </div>
                  <p class="text-sm text-[var(--text-body)]">{{ item.description }}</p>
                </li>
              }
            </ul>
          </div>

          <div class="space-y-3">
            <table
              data-breakdown-table
              class="w-full border-collapse text-left text-sm"
            >
              <caption class="mb-3 text-left text-sm font-bold text-[var(--text-primary)]">
                Detalhamento dos 55% destinados a projetos sociais e missionários. Os outros 45% cobrem a operação e a produção do LAMED.
              </caption>
              <thead>
                <tr class="border-b border-[var(--border-strong)] text-[var(--text-muted)]">
                  <th scope="col" class="py-2 font-bold">Destino</th>
                  <th scope="col" class="py-2 text-right font-bold">Percentual</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--border-subtle)]">
                @for (item of breakdownDestinations; track item.id) {
                  <tr
                    [attr.data-breakdown-row]="item.id"
                    class="transition-colors duration-[var(--dur-fast)]"
                    [class.bg-[var(--bg-surface-warm)]]="activeBreakdown() === item.id"
                    (mouseenter)="hoveredBreakdown.set(item.id)"
                    (mouseleave)="hoveredBreakdown.set(null)"
                  >
                    <th scope="row" class="px-2 py-2.5 font-bold text-[var(--text-primary)]">{{ item.label }}</th>
                    <td class="tabular-nums px-2 py-2.5 text-right font-extrabold text-[var(--text-primary)]">
                      {{ item.percent }}%
                    </td>
                  </tr>
                }
              </tbody>
              <tfoot>
                <tr class="border-t border-[var(--border-strong)]">
                  <th scope="row" class="py-2 font-extrabold text-[var(--text-primary)]">Total</th>
                  <td class="tabular-nums py-2 text-right font-extrabold text-[var(--brand-accent)]">55%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>

      <!-- Dobra 2 — Clube de Membros: único CTA principal -->
      <lmd-sculpt-hero
        [headingLevel]="2"
        variant="sculpt"
        title="Clube de Membros no YouTube"
        subtitle="Apoie de forma recorrente e segura diretamente pelo YouTube, ajudando a manter aulas, slides e artigos gratuitos toda semana."
      >
        <span
          sculpt-badge
          class="inline-flex items-center rounded-full border border-[var(--border-strong)] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--link-on-dark)]"
        >
          100% Ecossistema YouTube
        </span>

        <ul class="space-y-2 text-sm text-[var(--text-on-sculpt)]">
          <li>• Apoio recorrente com cancelamento livre a qualquer momento</li>
          <li>• Selos de fidelidade e figurinhas exclusivas nos comentários e estreias</li>
          <li>• Processado com segurança pelo Google / YouTube</li>
        </ul>

        <div sculpt-actions>
          <lmd-pill-button
            [href]="socialLinks.youtubeJoin"
            target="_blank"
            variant="amber"
            size="lg"
          >
            Tornar-se Membro no YouTube ↗
          </lmd-pill-button>
        </div>

        <div
          sculpt-media
          class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)]"
        >
          <p class="text-sm font-bold text-[var(--brand-accent)]">Selo de confiança</p>
          <p class="mt-2 text-lg font-extrabold">Processado com segurança pelo Google / YouTube</p>
          <p class="mt-2 text-sm leading-relaxed text-[var(--text-body)]">
            Você contribui usando os meios oficiais da sua conta Google, sem precisar compartilhar
            dados bancários fora da plataforma.
          </p>
        </div>
      </lmd-sculpt-hero>

      <!-- Dobra 3 — Gestos gratuitos: mesmo peso visual -->
      <section aria-label="Outras formas oficiais de apoiar" class="grid gap-6 md:grid-cols-2">
        <lmd-notched-card
          variant="surface"
          title='Recurso "Valeu" (Super Thanks)'
          [actionHref]="socialLinks.youtube"
          actionLabel="Abrir canal @Lamed148 no YouTube para usar o recurso Valeu"
        >
          <div class="space-y-3">
            <p class="text-[var(--text-body)]">
              Prefere contribuir pontualmente? Use o botão <strong>Valeu</strong> logo abaixo dos
              nossos vídeos no YouTube para enviar um apoio único e destacar seu comentário.
            </p>
            <img
              src="/assets/brand/valeu.png"
              alt='Localização do botão "Valeu" abaixo dos vídeos do Lamed no YouTube'
              loading="lazy"
              decoding="async"
              class="h-auto w-full rounded-xl border border-[var(--border-subtle)]"
            />
          </div>
          <span card-footer class="font-semibold text-[var(--text-muted)]">
            Disponível em todos os vídeos de &#64;Lamed148
          </span>
        </lmd-notched-card>

        <lmd-notched-card
          variant="surface"
          title="Apoio Gratuito — Multiplique o Alcance"
          actionRouterLink="/siga-nos"
          actionLabel="Ver todas as redes sociais do Lamed"
        >
          <div class="space-y-4">
            <p class="text-[var(--text-body)]">
              Não pode contribuir financeiramente agora? Você já fortalece muito o ministério ao
              compartilhar o conteúdo com sua classe:
            </p>
            <ul class="space-y-1.5 text-sm text-[var(--text-primary)]">
              <li>✓ Assistir às aulas até o final e curtir os vídeos</li>
              <li>✓ Compartilhar os kits semanais com professores e amigos</li>
              <li>
                ✓
                {{
                  isExploradores
                    ? 'Enviar o abraço da sua classe ou clube em /abracos'
                    : 'Enviar o abraço da sua Base Teen em /abracos'
                }}
              </li>
            </ul>
            <lmd-share-bar
              class="block [&>div]:grid [&>div]:grid-cols-2 [&>div]:gap-2"
              title="Lamed — Estudos Bíblicos Gratuitos"
              [url]="socialLinks.site + pagePath"
              text="Conheça o Lamed: estudos bíblicos gratuitos, slides e aulas semanais para adolescentes e jovens."
            />
          </div>
          <span card-footer class="font-semibold text-[var(--text-muted)]">
            Cada compartilhamento leva o estudo a mais uma classe
          </span>
        </lmd-notched-card>
      </section>

      <!-- Dobra 4a — Alerta anti-golpe: peso de aviso, borda cheia -->
      <section
        data-anti-scam-notice
        role="note"
        aria-labelledby="apoie-scam-title"
        class="rounded-[var(--card-radius)] border-2 border-[var(--brand-accent)] bg-[var(--bg-surface-warm)] p-6 sm:p-8"
      >
        <div class="flex items-start gap-4">
          <span
            aria-hidden="true"
            class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--brand-accent)] text-[var(--text-on-action)]"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              focusable="false"
            >
              <path d="M12 9v4" />
              <path d="M12 17h.01" />
              <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
            </svg>
          </span>
          <div class="min-w-0 flex-1 space-y-4">
            <p class="text-sm font-bold text-[var(--brand-accent)]">Atenção à sua segurança</p>
            <h2 id="apoie-scam-title" class="text-xl font-extrabold text-[var(--text-primary)]">
              100% YouTube · ZERO PIX na versão atual
            </h2>
            <p class="max-w-[65ch] text-pretty text-sm leading-relaxed text-[var(--text-body)] sm:text-base">
              Todas as doações financeiras atuais ocorrem <strong>exclusivamente pelo ecossistema do YouTube</strong>
              (Clube de Membros e Super Thanks “Valeu”). O Lamed <strong>não realiza cobranças nem recebe PIX
              ou transferências bancárias avulsas</strong>. Desconfie de qualquer chave PIX enviada por
              terceiros em nosso nome.
            </p>
            <p class="max-w-[65ch] border-t border-[var(--border-subtle)] pt-4 text-xs leading-relaxed text-[var(--text-muted)]">
              Roadmap futuro: doações diretas via PIX só serão habilitadas futuramente mediante
              intermediador oficial com CNPJ da plataforma ou abertura de Associação Sem Fins Lucrativos
              (natureza 399-9) com conta PJ dedicada.
            </p>
          </div>
        </div>
      </section>

      <!-- Dobra 4b — Impacto da comunidade (widget com estados próprios) -->
      <section aria-labelledby="apoie-impact-title" class="space-y-4">
        <h2 id="apoie-impact-title" class="text-2xl font-extrabold text-[var(--text-primary)]">
          {{ isExploradores ? 'Mapa de alcance do Lamed' : 'Alcance atual das Bases Teen' }}
        </h2>

        <lmd-kpi-abracos [clientOnly]="true" [autoFetch]="true" />
      </section>
    </div>
  `,
})
export class ApoieComponent implements OnInit {
  private readonly seo = inject(SeoService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  readonly vertical: Vertical =
    (this.route?.snapshot?.data?.['vertical'] as Vertical | undefined) ?? DEFAULT_VERTICAL;
  readonly isExploradores = this.vertical === 'exploradores';
  readonly pagePath = this.isExploradores ? '/exploradores/apoie' : '/apoie';
  readonly socialLinks = LAMED_SOCIAL_LINKS;
  readonly breakdownDestinations = BREAKDOWN_DESTINATIONS;

  readonly hoveredSlice = signal<ChartSlice | null>(null);
  readonly selectedSlice = signal<ChartSlice | null>(null);
  readonly activeSlice = computed(() => this.hoveredSlice() ?? this.selectedSlice());

  readonly hoveredBreakdown = signal<string | null>(null);
  readonly selectedBreakdown = signal<string | null>(null);
  readonly activeBreakdown = computed(() => this.hoveredBreakdown() ?? this.selectedBreakdown());

  readonly centerPercent = computed(() => (this.activeSlice() === 'operacao' ? '45%' : '55%'));
  readonly centerLabel = computed(() =>
    this.activeSlice() === 'operacao' ? 'Operação' : 'Social',
  );

  toggleSlice(slice: ChartSlice): void {
    this.selectedSlice.update((cur) => (cur === slice ? null : slice));
  }

  toggleBreakdown(id: string): void {
    this.selectedBreakdown.update((cur) => (cur === id ? null : id));
  }

  ngOnInit(): void {
    this.seo.update({
      title: this.isExploradores
        ? 'Apoie o Lamed Exploradores — Transparência 55%/45% e Clube de Membros'
        : 'Apoie o Lamed — Transparência 55%/45% e Clube de Membros',
      description:
        'Apoie o Ministério Lamed 100% pelo ecossistema YouTube (Clube de Membros e Valeu, sem PIX na v2) com transparência total: 55% social/missionário e 45% operação.',
      path: this.pagePath,
      type: 'website',
      keywords: ['Apoie o Lamed', 'Clube de Membros Lamed', 'Transparência Lamed148'],
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: this.isExploradores
            ? 'Apoie o Lamed Exploradores — Transparência e Impacto'
            : 'Apoie o Lamed — Transparência e Impacto',
          url: `${LAMED_SOCIAL_LINKS.site}${this.pagePath}`,
          inLanguage: 'pt-BR',
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          '@id': `${LAMED_SOCIAL_LINKS.site}/#organization`,
          name: 'Lamed — Estudos Bíblicos',
          url: LAMED_SOCIAL_LINKS.site,
          email: LAMED_SOCIAL_LINKS.email,
          sameAs: [
            LAMED_SOCIAL_LINKS.youtube,
            LAMED_SOCIAL_LINKS.instagram,
            LAMED_SOCIAL_LINKS.tiktok,
          ],
        },
      ],
    });
  }
}
