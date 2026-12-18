import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { SeoService } from '../../core/seo/seo.service';

@Component({
  selector: 'lmd-termos-uso',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="mx-auto max-w-3xl space-y-8 rounded-[var(--hero-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)] sm:p-10">
      <header class="space-y-2 border-b border-[var(--border-subtle)] pb-5">
        <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
          Documentação Legal
        </p>
        <h1 class="font-extrabold text-[var(--text-primary)]">Termos de Uso</h1>
        <p class="text-xs text-[var(--text-muted)]">
          Ecossistema Lamed (&#64;Lamed148) · Última atualização: dezembro de 2026
        </p>
      </header>

      <section class="reading-measure space-y-3 text-sm leading-relaxed text-[var(--text-body)]">
        <h2 class="text-lg font-extrabold text-[var(--text-primary)]">
          1. Finalidade e Acesso Gratuito
        </h2>
        <p>
          O site <strong>lamed148.com.br</strong> oferece acesso gratuito a artigos exegéticos,
          kits semanais da Escola Sabatina (slides, PDFs, infográficos e áudios) e acervo
          audiovisual para estudo bíblico pessoal, familiar e em classes de igreja.
        </p>
      </section>

      <section class="reading-measure space-y-3 text-sm leading-relaxed text-[var(--text-body)]">
        <h2 class="text-lg font-extrabold text-[var(--text-primary)]">
          2. Licença Educacional e Direitos Autorais
        </h2>
        <p>
          É permitido baixar, projetar e compartilhar os materiais gratuitos em igrejas, classes de
          Escola Sabatina e grupos de estudo, mantendo a atribuição ao projeto
          <strong>&#64;Lamed148</strong>. É proibida a venda, comercialização ou redistribuição
          com remoção dos créditos autorais.
        </p>
      </section>

      <section class="reading-measure space-y-3 text-sm leading-relaxed text-[var(--text-body)]">
        <h2 class="text-lg font-extrabold text-[var(--text-primary)]">
          3. Apoio Financeiro Oficial
        </h2>
        <p>
          Na versão atual da plataforma, eventuais contribuições financeiras acontecem
          exclusivamente pelo ecossistema do YouTube (Clube de Membros e Super Thanks “Valeu”),
          sujeitas aos termos do Google/YouTube. O Lamed não realiza cobranças nem recebe PIX
          avulsos. Confira detalhes em <a routerLink="/apoie" class="font-bold text-[var(--brand-accent)] underline">/apoie</a>.
        </p>
      </section>

      <section class="reading-measure space-y-3 text-sm leading-relaxed text-[var(--text-body)]">
        <h2 class="text-lg font-extrabold text-[var(--text-primary)]">
          4. Contato Oficial
        </h2>
        <p>
          Dúvidas sobre estes Termos de Uso ou solicitações de uso institucional podem ser
          encaminhadas para
          <a [href]="'mailto:' + email" class="font-bold text-[var(--brand-accent)] underline">
            {{ email }}
          </a>.
        </p>
      </section>
    </article>
  `,
})
export class TermosUsoComponent implements OnInit {
  private readonly seo = inject(SeoService);
  readonly email = LAMED_SOCIAL_LINKS.email;

  ngOnInit(): void {
    this.seo.update({
      title: 'Termos de Uso — Lamed (@Lamed148)',
      description:
        'Termos de Uso da plataforma Lamed: licença gratuita para uso educacional e religioso, direitos autorais @Lamed148 e regras de apoio.',
      path: '/termos-de-uso',
      type: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'Termos de Uso — Lamed',
        url: `${LAMED_SOCIAL_LINKS.site}/termos-de-uso`,
        inLanguage: 'pt-BR',
      },
    });
  }
}
