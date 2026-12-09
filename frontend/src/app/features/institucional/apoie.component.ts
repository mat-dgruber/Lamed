import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { SeoService } from '../../core/seo/seo.service';
import {
  KpiAbracosComponent,
  NotchedCardComponent,
  PillButtonComponent,
  SculptHeroComponent,
  ShareBarComponent,
} from '../../shared/ui';

@Component({
  selector: 'lmd-apoie',
  standalone: true,
  imports: [
    SculptHeroComponent,
    NotchedCardComponent,
    PillButtonComponent,
    ShareBarComponent,
    KpiAbracosComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-12">
      <!-- 1. Hero de Transparência e Impacto (SVG Nativo 55% / 45% + Tabela Acessível) -->
      <section
        aria-labelledby="apoie-hero-title"
        class="rounded-[var(--hero-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-elevated)] sm:p-10"
      >
        <div class="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)] lg:items-center">
          <div class="space-y-5">
            <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
              Prestação de Contas
            </p>
            <h1 id="apoie-hero-title" class="font-extrabold tracking-tight text-[var(--text-primary)]">
              Transparência e Impacto
            </h1>
            <p class="reading-measure text-base leading-relaxed text-[var(--text-body)]">
              Todo o acervo do Lamed permanece 100% gratuito. Quem apoia financeiramente ajuda a
              multiplicar estudos bíblicos e projetos missionários com prestação de contas clara.
            </p>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div class="rounded-2xl border border-[#940312]/30 bg-[var(--bg-surface-warm)] p-4">
                <p class="tabular-nums text-3xl font-extrabold text-[var(--brand-accent)]">55%</p>
                <p class="mt-1 text-sm font-bold text-[var(--text-primary)]">
                  Social e Missionário
                </p>
                <p class="mt-0.5 text-xs text-[var(--text-muted)]">
                  Ações sociais, doações missionárias e apoio a projetos comunitários.
                </p>
              </div>

              <div class="rounded-2xl border border-[#f8941b]/40 bg-[var(--bg-surface-warm)] p-4">
                <p class="tabular-nums text-3xl font-extrabold text-[var(--brand-accent)]">45%</p>
                <p class="mt-1 text-sm font-bold text-[var(--text-primary)]">
                  Operação e Produção
                </p>
                <p class="mt-0.5 text-xs text-[var(--text-muted)]">
                  Infraestrutura web, equipamentos, edição audiovisual e novos materiais.
                </p>
              </div>
            </div>
          </div>

          <div class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5">
            <div class="flex items-center justify-center">
              <svg
                data-transparency-chart
                role="img"
                aria-label="Gráfico de distribuição financeira: 55% para projetos sociais e missionários e 45% para operação e produção de conteúdo"
                width="196"
                height="196"
                viewBox="0 0 120 120"
              >
                <circle
                  cx="60"
                  cy="60"
                  r="40"
                  fill="none"
                  stroke="#f8941b"
                  stroke-width="18"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="40"
                  fill="none"
                  stroke="#940312"
                  stroke-width="18"
                  stroke-dasharray="138.23 113.1"
                  transform="rotate(-90 60 60)"
                />
                <text
                  x="60"
                  y="56"
                  text-anchor="middle"
                  font-size="14"
                  font-weight="800"
                  fill="currentColor"
                >
                  55 / 45
                </text>
                <text
                  x="60"
                  y="72"
                  text-anchor="middle"
                  font-size="8"
                  font-weight="700"
                  fill="currentColor"
                  opacity="0.75"
                >
                  100% transparente
                </text>
              </svg>
            </div>

            <table class="w-full border-collapse text-left text-xs">
              <caption class="sr-only">
                Detalhamento da destinação dos recursos recebidos pelo Lamed
              </caption>
              <thead>
                <tr class="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th scope="col" class="py-2 font-bold">Destinação</th>
                  <th scope="col" class="py-2 text-right font-bold">Percentual</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--border-subtle)]">
                <tr>
                  <th scope="row" class="py-2 font-bold text-[var(--text-primary)]">
                    Projetos sociais e missionários
                  </th>
                  <td class="tabular-nums py-2 text-right font-extrabold text-[var(--brand-accent)]">
                    55%
                  </td>
                </tr>
                <tr>
                  <th scope="row" class="py-2 font-bold text-[var(--text-primary)]">
                    Caixa operacional e produção
                  </th>
                  <td class="tabular-nums py-2 text-right font-extrabold text-[var(--brand-accent)]">
                    45%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 2. Card Escultural Principal — Clube de Membros no YouTube -->
      <lmd-sculpt-hero
        [headingLevel]="2"
        variant="sculpt"
        title="Clube de Membros no YouTube"
        subtitle="Apoie de forma recorrente e segura diretamente pelo YouTube, ajudando a manter aulas, slides e artigos gratuitos toda semana."
      >
        <span
          sculpt-badge
          class="inline-flex items-center rounded-full border border-[var(--border-strong)] bg-[#41301f] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#f8941b]"
        >
          100% Ecossistema YouTube
        </span>

        <ul class="space-y-2 text-sm text-[#e8d9c7]">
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
          class="rounded-[var(--card-radius)] border border-[#fffaf2]/15 bg-[#41301f] p-6 text-[#fffaf2]"
        >
          <p class="text-xs font-extrabold uppercase tracking-wider text-[#f8941b]">
            Selo de Confiança
          </p>
          <p class="mt-2 text-lg font-extrabold">
            Processado com segurança pelo Google / YouTube
          </p>
          <p class="mt-2 text-sm leading-relaxed text-[#e8d9c7]">
            Você contribui usando os meios oficiais da sua conta Google, sem precisar compartilhar
            dados bancários fora da plataforma.
          </p>
        </div>
      </lmd-sculpt-hero>

      <!-- 3. Cards Complementares (Valeu + Apoio Gratuito) -->
      <section aria-label="Outras formas oficiais de apoiar" class="grid gap-6 md:grid-cols-2">
        <lmd-notched-card
          variant="surface"
          eyebrow="Apoio Avulso"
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
              class="w-full rounded-xl border border-[var(--border-subtle)] object-cover"
            />
          </div>
          <span card-footer class="font-bold text-[var(--brand-accent)]">
            Disponível em todos os vídeos de &#64;Lamed148 ↗
          </span>
        </lmd-notched-card>

        <lmd-notched-card
          variant="warm"
          eyebrow="Sem Custo"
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
              <li>✓ Enviar o abraço da sua Base Teen em /abracos</li>
            </ul>
            <lmd-share-bar
              title="Lamed — Estudos Bíblicos Gratuitos"
              [url]="socialLinks.site + '/apoie'"
              text="Conheça o Lamed: estudos bíblicos gratuitos, slides e aulas semanais para adolescentes e jovens."
            />
          </div>
          <span card-footer class="font-bold text-[var(--brand-accent)]">
            Cada compartilhamento leva o estudo a mais uma classe
          </span>
        </lmd-notched-card>
      </section>

      <!-- 4. Aviso Explícito Anti-Golpe (100% YouTube, ZERO PIX) -->
      <section
        data-anti-scam-notice
        role="note"
        aria-label="Aviso de segurança anti-golpe"
        class="rounded-[var(--card-radius)] border-2 border-[var(--brand-accent)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-8"
      >
        <div class="space-y-3">
          <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
            Segurança Anti-Golpe
          </p>
          <h2 class="text-xl font-extrabold text-[var(--text-primary)]">
            100% YouTube · ZERO PIX na versão atual
          </h2>
          <p class="reading-measure text-sm leading-relaxed text-[var(--text-body)] sm:text-base">
            Todas as doações financeiras atuais ocorrem <strong>exclusivamente pelo ecossistema do YouTube</strong>
            (Clube de Membros e Super Thanks “Valeu”). O Lamed <strong>não realiza cobranças nem recebe PIX
            ou transferências bancárias avulsas</strong>. Desconfie de qualquer chave PIX enviada por
            terceiros em nosso nome.
          </p>
          <p class="text-xs leading-relaxed text-[var(--text-muted)]">
            Roadmap futuro: doações diretas via PIX só serão habilitadas futuramente mediante
            intermediador oficial com CNPJ da plataforma ou abertura de Associação Sem Fins Lucrativos
            (natureza 399-9) com conta PJ dedicada.
          </p>
        </div>
      </section>

      <!-- 5. Widget de Impacto Real (Prerender-safe via clientOnly) -->
      <section aria-labelledby="apoie-impact-title" class="space-y-4">
        <div class="space-y-1">
          <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
            Impacto da Comunidade
          </p>
          <h2 id="apoie-impact-title" class="font-extrabold text-[var(--text-primary)]">
            Alcance Atual das Bases Teen
          </h2>
        </div>

        <lmd-kpi-abracos [clientOnly]="true" [autoFetch]="true" />
      </section>
    </div>
  `,
})
export class ApoieComponent implements OnInit {
  private readonly seo = inject(SeoService);
  readonly socialLinks = LAMED_SOCIAL_LINKS;

  ngOnInit(): void {
    this.seo.update({
      title: 'Apoie o Lamed — Transparência 55%/45% e Clube de Membros',
      description:
        'Apoie o Ministério Lamed 100% pelo ecossistema YouTube (Clube de Membros e Valeu, sem PIX na v2) com transparência total: 55% social/missionário e 45% operação.',
      path: '/apoie',
      type: 'website',
      keywords: ['Apoie o Lamed', 'Clube de Membros Lamed', 'Transparência Lamed148'],
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'Apoie o Lamed — Transparência e Impacto',
          url: `${LAMED_SOCIAL_LINKS.site}/apoie`,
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
