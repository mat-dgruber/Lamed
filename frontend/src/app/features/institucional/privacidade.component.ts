import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { SeoService } from '../../core/seo/seo.service';

@Component({
  selector: 'lmd-privacidade',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="mx-auto max-w-3xl space-y-8 rounded-[var(--hero-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-10">
      <header class="space-y-2 border-b border-[var(--border-subtle)] pb-5">
        <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
          Conformidade LGPD
        </p>
        <h1 class="font-extrabold text-[var(--text-primary)]">Política de Privacidade</h1>
        <p class="text-xs text-[var(--text-muted)]">
          Lei Geral de Proteção de Dados (Lei nº 13.709/2018) · Atualizado em dezembro de 2026
        </p>
      </header>

      <section class="reading-measure space-y-3 text-sm leading-relaxed text-[var(--text-body)]">
        <h2 class="text-lg font-extrabold text-[var(--text-primary)]">
          1. Proteção de Crianças e Adolescentes (LGPD Art. 14)
        </h2>
        <p>
          Em respeito integral ao <strong>Art. 14 da LGPD</strong>, o Lamed não coleta nem expõe
          dados pessoais identificáveis de menores de idade. No Mapa e Ranking de Abraços Teen
          (<a routerLink="/abracos" class="font-bold text-[var(--brand-accent)] underline">/abracos</a>),
          são exibidos exclusivamente nomes institucionais de Bases Teen/igrejas, cidade, UF e
          contadores agregados.
        </p>
        <p>
          Na vertical <strong>Lamed Exploradores</strong>, dedicada a pré-adolescentes de
          <strong>10 a 12 anos</strong>, aplicamos proteção reforçada em conformidade com o
          <strong>Art. 14 da LGPD</strong>: <strong>não há rastreamento de Google Analytics / GA4</strong>
          nem disparo de scripts de telemetria comportamental nas rotas <code>/exploradores/*</code>.
        </p>
      </section>

      <section class="reading-measure space-y-3 text-sm leading-relaxed text-[var(--text-body)]">
        <h2 class="text-lg font-extrabold text-[var(--text-primary)]">
          2. Formulário de Contato e Formspree
        </h2>
        <p>
          As informações fornecidas voluntariamente na página
          <a routerLink="/contato" class="font-bold text-[var(--brand-accent)] underline">/contato</a>
          (nome, e-mail, assunto e mensagem) são transmitidas via <strong>Formspree</strong> com a
          finalidade exclusiva de responder dúvidas, sugestões ou acolher pedidos de oração em
          sigilo.
        </p>
      </section>

      <section class="reading-measure space-y-3 text-sm leading-relaxed text-[var(--text-body)]">
        <h2 class="text-lg font-extrabold text-[var(--text-primary)]">
          3. Cookies e Telemetria (GA4 / GTM)
        </h2>
        <p>
          Utilizamos métricas agregadas via Google Analytics 4 (<strong>GA4</strong>) e Google Tag
          Manager (<strong>GTM</strong>) para entender quais estudos, vídeos e materiais auxiliam
          mais professores e estudantes na vertical adolescente, sem coleta de dados pessoais
          sensíveis e sem venda ou compartilhamento comercial de informações. Nas rotas
          <code>/exploradores/*</code>, o GA4/GTM permanece integralmente desativado.
        </p>
      </section>

      <section class="reading-measure space-y-3 text-sm leading-relaxed text-[var(--text-body)]">
        <h2 class="text-lg font-extrabold text-[var(--text-primary)]">
          4. Direitos do Titular (LGPD Art. 18)
        </h2>
        <p>
          Você pode solicitar confirmação de tratamento, correção ou exclusão de mensagens
          enviadas pelo canal de contato escrevendo para
          <a [href]="'mailto:' + email" class="font-bold text-[var(--brand-accent)] underline">
            {{ email }}
          </a>.
        </p>
      </section>
    </article>
  `,
})
export class PrivacidadeComponent implements OnInit {
  private readonly seo = inject(SeoService);
  readonly email = LAMED_SOCIAL_LINKS.email;

  ngOnInit(): void {
    this.seo.update({
      title: 'Política de Privacidade & LGPD — Lamed (@Lamed148)',
      description:
        'Saiba como o Lamed protege seus dados conforme a LGPD (Art. 14 para adolescentes), uso de Formspree no contato e telemetria sem PII no GA4.',
      path: '/politica-de-privacidade',
      type: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'Política de Privacidade — Lamed',
        url: `${LAMED_SOCIAL_LINKS.site}/politica-de-privacidade`,
        inLanguage: 'pt-BR',
      },
    });
  }
}
