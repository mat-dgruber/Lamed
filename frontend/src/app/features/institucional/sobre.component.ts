import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { SeoService } from '../../core/seo/seo.service';
import { HomeService, type HomeSummary } from '../../core/services/home.service';
import { ModalComponent, NotchedCardComponent, PillButtonComponent } from '../../shared/ui';

export interface TeamMember {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly photoUrl: string;
  readonly verseExcerpt: string;
  readonly verseFull: string;
  readonly verseRef: string;
  readonly bio: string;
  readonly favoritePartAnswer?: string;
}

interface ManifestoPillar {
  readonly hebrew: string;
  readonly transliteration: string;
  readonly title: string;
  readonly description: string;
}

interface TimelineMilestone {
  readonly era: string;
  readonly title: string;
  readonly description: string;
}

const TEAM_MEMBERS: readonly TeamMember[] = [
  {
    id: 'matheus-diniz',
    name: 'Matheus Diniz',
    role: 'Apresentador',
    photoUrl: '/assets/team/matheus-diniz.jpg',
    verseExcerpt: 'Mas minha vida não vale coisa alguma para mim, a menos que eu a use...',
    verseFull:
      'Mas minha vida não vale coisa alguma para mim, a menos que eu a use para completar a missão que me foi confiada pelo Senhor Jesus: dar testemunho das boas-novas da graça de Deus.',
    verseRef: 'Atos 20:24',
    bio: 'Nascido em Tatuí (SP), Matheus deu o primeiro passo para criar o Lamed aos 15 anos. Formado em Produção Audiovisual pelo UNASP e atuando em tecnologia na CPB, ajuda na coordenação e edição para levar a Bíblia com clareza e acessibilidade.',
    favoritePartAnswer:
      'Ver Deus usando cada vídeo ou artigo publicado para alcançar exatamente quem precisa naquele momento.',
  },
  {
    id: 'neila-oliveira',
    name: 'Neila Oliveira',
    role: 'Roteirista e Apresentadora',
    photoUrl: '/assets/team/neila-oliveira.jpg',
    verseExcerpt: 'Porque eu sei os planos que tenho para vocês, diz o Senhor...',
    verseFull:
      'Porque eu sei os planos que tenho para vocês, diz o Senhor. São planos de bem, e não de mal, para lhes dar o futuro pelo qual anseiam.',
    verseRef: 'Jeremias 29:11',
    bio: 'Formada em Letras e Mestre em Educação, atua na Casa Publicadora Brasileira (CPB) há mais de 35 anos, onde ajuda na coordenação infantojuvenil e na edição do Roteiro Teen. No Lamed, prepara cuidadosamente os roteiros semanais.',
    favoritePartAnswer:
      'A construção do roteiro: mergulhar no tema para garantir uma mensagem fiel, profunda e relevante aos jovens.',
  },
  {
    id: 'maria-izabela',
    name: 'Maria Izabela',
    role: 'Escritora e Pesquisadora',
    photoUrl: '/assets/team/maria-izabela.jpg',
    verseExcerpt: 'A luz brilha na escuridão, e a escuridão nunca conseguiu apagá-la...',
    verseFull: 'A luz brilha na escuridão, e a escuridão nunca conseguiu apagá-la.',
    verseRef: 'João 1:5',
    bio: 'Com formação em Teologia e cursando Jornalismo, Maria Izabela une o rigor da pesquisa bíblica com a clareza da comunicação para ajudar jovens e adolescentes a se aprofundarem na Palavra de Deus.',
    favoritePartAnswer:
      'O momento da tradução: transformar um conceito complexo em algo claro que toca o coração.',
  },
  {
    id: 'levi-gruber',
    name: 'Levi Gruber',
    role: 'Diretor de Arte',
    photoUrl: '/assets/team/levi-gruber.jpg',
    verseExcerpt: 'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito...',
    verseFull:
      'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito, para que todo o que nele crê não pereça, mas tenha a vida eterna.',
    verseRef: 'João 3:16',
    bio: 'Designer gráfico por 33 anos na CPB, com projetos internacionais para a Safeliz e a Associação Geral. Aposentado, dedica seu talento à identidade visual, arte gráfica e captação de câmera do Lamed.',
    favoritePartAnswer:
      'A etapa da finalização: ver roteiro, câmera e design gráfico unidos para comunicar com beleza e clareza.',
  },
  {
    id: 'lucas-nobrega',
    name: 'Lucas Nóbrega',
    role: 'Design e Editor de Vídeos',
    photoUrl: '/assets/team/lucas-nobrega.jpg',
    verseExcerpt: 'O homem sábio é forte, e o homem de conhecimento consolida a força...',
    verseFull: 'O homem sábio é forte, e o homem de conhecimento consolida a força.',
    verseRef: 'Provérbios 24:5',
    bio: 'Nascido em São Paulo (2007), técnico em Produção Multimídia pelo Sesi e graduando em Design Gráfico. Desde 2025 integra o Lamed atuando na edição de vídeo e pós-produção para atingir o público jovem de forma direta.',
    favoritePartAnswer:
      'O processo de edição de vídeo e pós-produção, estruturando cada aula para comunicar de forma eficaz.',
  },
];

const MANIFESTO_PILLARS: readonly ManifestoPillar[] = [
  {
    hebrew: 'לָמַד',
    transliteration: 'lamad',
    title: 'Aprender',
    description:
      'Mergulhar no texto bíblico com rigor histórico-gramatical, respeitando o contexto original sem superficialidade.',
  },
  {
    hebrew: 'לִמֵּד',
    transliteration: 'limmed',
    title: 'Ensinar',
    description:
      'Compartilhar descobertas complexas de forma didática, visual e gratuita para professores, adolescentes e jovens.',
  },
  {
    hebrew: 'ל',
    transliteration: 'elevação',
    title: 'Elevar o Coração',
    description:
      'Como o traço do Lamed que se ergue acima da linha de base, apontar a mente e a vida cotidiana para o Criador.',
  },
];

const TIMELINE_MILESTONES: readonly TimelineMilestone[] = [
  {
    era: 'Origem',
    title: 'Cultos Domésticos & O Povo da Bíblia',
    description:
      'Cultos diários em família com os livros da CPB e o desejo de resgatar a identidade de sermos conhecidos como o Povo da Bíblia.',
  },
  {
    era: 'Aos 15 Anos',
    title: 'O Chamado para o YouTube',
    description:
      'Na saída da escola, nasceu o chamado de abrir um canal para espalhar a mensagem de salvação e apoiar o estudo semanal em casa.',
  },
  {
    era: 'Expansão',
    title: 'Mais de 11.700 Pessoas por Semana',
    description:
      'O que começou pensando em uma base alcançou centenas de bases no Brasil e países como Portugal, Cabo Verde, Bolívia, Paraguai, EUA e Inglaterra.',
  },
  {
    era: 'Hoje',
    title: 'Ecossistema Lamed (@Lamed148)',
    description:
      'Roteiro Teen semanal em vídeo, Artigos Exegéticos, Bundles gratuitos, Guia de Estudos e Mapa de Abraços Teen.',
  },
];

@Component({
  selector: 'lmd-sobre',
  standalone: true,
  imports: [NotchedCardComponent, ModalComponent, PillButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-sobre-frame {
      background-color: var(--bg-sculpt);
      border-radius: var(--hero-radius, 1.75rem);
      padding: 1rem;
      box-shadow: var(--shadow-elevated);
    }

    @media (min-width: 768px) {
      .lmd-sobre-frame {
        padding: 1.75rem;
      }
    }

    .lmd-sobre-hero-card {
      position: relative;
      background-color: var(--bg-surface);
      color: var(--text-primary);
      border-radius: var(--card-radius, 1.5rem);
      padding: 1.75rem;
    }

    @media (min-width: 768px) {
      .lmd-sobre-hero-card {
        padding: 2.75rem;
      }
    }

    .lmd-sobre-cutout {
      border-radius: 1.25rem;
      background-color: var(--bg-sculpt);
      color: var(--text-on-sculpt);
      padding: 1.25rem 1.5rem;
      border: 1px solid var(--border-subtle);
    }

    :host-context([data-theme='high-contrast']) .lmd-sobre-frame {
      background-color: #000000;
      border: 2px solid #facc15;
    }

    :host-context([data-theme='high-contrast']) .lmd-sobre-hero-card,
    :host-context([data-theme='high-contrast']) .lmd-sobre-cutout {
      background-color: #111111;
      color: #ffffff;
      border: 1px solid #facc15;
    }

    :host-context([data-theme='high-contrast']) .lmd-sobre-hero-card h1,
    :host-context([data-theme='high-contrast']) .lmd-sobre-hero-card p {
      color: #ffffff;
    }
  `,
  template: `
    <div class="space-y-12">
      <!-- Bloco 1: Hero Editorial Claro em Moldura #2c1e10 + Recorte Côncavo Inferior Direito -->
      <section aria-labelledby="sobre-hero-title" data-sobre-hero-frame class="lmd-sobre-frame">
        <div class="lmd-sobre-hero-card grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.9fr)] lg:items-end">
          <div class="space-y-4">
            <p class="text-xs font-extrabold uppercase tracking-wider text-[#940312]">
              Sobre o Ministério Lamed
            </p>
            <h1 id="sobre-hero-title" class="font-extrabold tracking-tight text-[#2c1e10]">
              Aprender para ensinar e elevar o coração às Escrituras
            </h1>
            <p class="reading-measure max-w-[58ch] text-base leading-relaxed text-[#4a4a4a]">
              Nascido em família durante a quarentena de 2020, o Lamed une rigor exegético,
              linguagem visual e gratuidade total para fortalecer adolescentes, jovens e professores
              da Escola Sabatina.
            </p>
          </div>

          <aside
            aria-label="Números vivos da plataforma Lamed"
            class="lmd-sobre-cutout space-y-3"
          >
            <p class="text-xs font-extrabold uppercase tracking-wider text-[#f8941b]">
              Ecossistema Vivo
            </p>
            <dl class="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt class="text-xs text-[#e8d9c7]">Vídeos &#64;Lamed148</dt>
                <dd class="tabular-nums text-2xl font-extrabold text-[#fffaf2]">
                  {{ summary()?.stats?.total_videos ?? '386+' }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-[#e8d9c7]">Kits Semanais</dt>
                <dd class="tabular-nums text-2xl font-extrabold text-[#fffaf2]">
                  {{ summary()?.stats?.total_bundles ?? '44+' }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-[#e8d9c7]">Artigos Exegéticos</dt>
                <dd class="tabular-nums text-2xl font-extrabold text-[#f8941b]">
                  {{ summary()?.stats?.total_articles ?? '28+' }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-[#e8d9c7]">Abraços Teen</dt>
                <dd class="tabular-nums text-2xl font-extrabold text-[#f8941b]">
                  {{ summary()?.abracos_kpis?.total_hugs ?? '1.400+' }}
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      </section>

      <!-- Bloco 2: Faixa Escura de Manifesto (#2c1e10) — A Letra Lamed (ל) -->
      <section
        aria-labelledby="sobre-manifesto-title"
        data-sobre-manifesto
        class="rounded-[var(--hero-radius)] border border-[var(--border-subtle)] bg-[#2c1e10] p-6 text-[#fffaf2] shadow-[var(--shadow-elevated)] sm:p-10"
      >
        <div class="grid gap-8 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.65fr)] lg:items-center">
          <div class="flex flex-col items-center justify-center rounded-[var(--card-radius)] border border-[#f8941b]/30 bg-[#1c130a] p-6 text-center">
            <svg
              width="140"
              height="120"
              viewBox="0 0 140 120"
              role="img"
              aria-label="Letra hebraica Lamed (ל) erguendo-se acima da linha de base"
              class="mb-2"
            >
              <line
                x1="16"
                y1="96"
                x2="124"
                y2="96"
                stroke="#f8941b"
                stroke-width="2"
                stroke-dasharray="4 4"
                opacity="0.7"
              />
              <text
                x="70"
                y="88"
                text-anchor="middle"
                font-size="82"
                font-weight="700"
                fill="#fffaf2"
              >
                ל
              </text>
            </svg>
            <span class="text-xs font-extrabold uppercase tracking-widest text-[#f8941b]">
              12ª Letra Hebraica · Lamed
            </span>
          </div>

          <div class="space-y-6">
            <div class="space-y-2">
              <h2 id="sobre-manifesto-title" class="font-extrabold text-[#fffaf2]">
                Por que “Lamed”?
              </h2>
              <p class="reading-measure text-sm leading-relaxed text-[#e8d9c7] sm:text-base">
                Na tradição bíblica, a letra <strong class="text-[#f8941b]">Lamed (ל)</strong> evoca o
                cajado do pastor e traz dois verbos irmãos: aprender e ensinar. É a única letra que
                se eleva acima da linha superior — um convite diário para elevar mente e coração.
              </p>
            </div>

            <div class="grid gap-4 md:grid-cols-3">
              @for (pillar of manifestoPillars; track pillar.title) {
                <article
                  class="rounded-2xl border border-[#fffaf2]/15 bg-[#41301f] p-4"
                >
                  <p class="text-xs font-bold uppercase tracking-wider text-[#f8941b]">
                    {{ pillar.hebrew }} · {{ pillar.transliteration }}
                  </p>
                  <h3 class="mt-1 text-base font-extrabold text-[#fffaf2]">
                    {{ pillar.title }}
                  </h3>
                  <p class="mt-1.5 text-xs leading-relaxed text-[#e8d9c7]">
                    {{ pillar.description }}
                  </p>
                </article>
              }
            </div>
          </div>
        </div>
      </section>

      <!-- Bloco 3: Linha do Tempo Visual (2020 -> Hoje) + Oração Editorial -->
      <section aria-labelledby="sobre-timeline-title" data-sobre-timeline class="space-y-8">
        <div class="space-y-2">
          <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
            Nossa História
          </p>
          <h2 id="sobre-timeline-title" class="font-extrabold text-[var(--text-primary)]">
            De um vídeo improvisado em 2020 ao Brasil inteiro
          </h2>
        </div>

        <ol class="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          @for (milestone of timelineMilestones; track milestone.title; let idx = $index) {
            <li
              class="flex flex-col justify-between gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
            >
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span
                    class="inline-flex rounded-full bg-[var(--bg-surface-warm)] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]"
                  >
                    {{ milestone.era }}
                  </span>
                  <span class="tabular-nums text-xs font-extrabold text-[var(--text-muted)]">
                    0{{ idx + 1 }}
                  </span>
                </div>
                <h3 class="text-lg font-extrabold text-[var(--text-primary)]">
                  {{ milestone.title }}
                </h3>
                <p class="text-sm leading-relaxed text-[var(--text-body)]">
                  {{ milestone.description }}
                </p>
              </div>
            </li>
          }
        </ol>

        <blockquote
          class="rounded-[var(--card-radius)] border-l-4 border-[var(--brand-accent)] bg-[var(--bg-surface-warm)] p-6 text-base italic leading-relaxed text-[var(--text-primary)] shadow-[var(--shadow-card)] sm:p-8 sm:text-lg"
        >
          “Todo vídeo ou artigo postado tem um propósito; não importa o número de views, se uma
          única vida for transformada pela Palavra de Deus, todo o esforço já valeu a pena.”
        </blockquote>
      </section>

      <!-- Bloco 4: Split 50/50 (Como Estudamos vs Para Quem Fazemos) -->
      <section
        aria-label="Abordagem bíblica e público-alvo"
        data-sobre-split
        class="grid overflow-hidden rounded-[var(--hero-radius)] border border-[var(--border-subtle)] shadow-[var(--shadow-elevated)] md:grid-cols-2"
      >
        <div class="space-y-4 bg-[#940312] p-7 text-[#fffaf2] sm:p-10">
          <p class="text-xs font-extrabold uppercase tracking-wider text-[#fed7aa]">
            Método &amp; Profundidade
          </p>
          <h2 class="font-extrabold text-[#fffaf2]">Como Estudamos</h2>
          <p class="reading-measure text-sm leading-relaxed text-[#fffaf2]/95 sm:text-base">
            Aplicamos o método histórico-gramatical, consultamos termos no hebraico e no grego
            koiné e buscamos fidelidade integral às Escrituras — traduzindo teologia profunda para
            uma linguagem acessível, visual e livre de elitismo acadêmico.
          </p>
        </div>

        <div class="space-y-4 bg-[#fffaf2] p-7 text-[#2c1e10] sm:p-10">
          <p class="text-xs font-extrabold uppercase tracking-wider text-[#940312]">
            Comunidade &amp; Alcance
          </p>
          <h2 class="font-extrabold text-[#2c1e10]">Para Quem Fazemos</h2>
          <p class="reading-measure text-sm leading-relaxed text-[#4a4a4a] sm:text-base">
            Para adolescentes (13–17), jovens (18–35) e professores ou líderes da Escola Sabatina
            (<em>Roteiro Teen</em>) que desejam aulas vivas, slides prontos e artigos sólidos — tudo
            com acesso 100% gratuito.
          </p>
        </div>
      </section>

      <!-- Bloco 5: Galeria da Equipe (5 integrantes reais + Modal Acessível) -->
      <section aria-labelledby="sobre-team-title" class="space-y-6">
        <div class="space-y-2">
          <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
            Quem Faz Acontecer
          </p>
          <h2 id="sobre-team-title" class="font-extrabold text-[var(--text-primary)]">
            Nossa Equipe
          </h2>
          <p class="reading-measure text-sm text-[var(--text-body)]">
            Clique no botão circular de cada card para ler a trajetória e o versículo favorito de
            cada integrante.
          </p>
        </div>

        <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          @for (member of teamMembers; track member.id) {
            <lmd-notched-card
              [attr.data-team-card]="member.id"
              variant="surface"
              [eyebrow]="member.role"
              [title]="member.name"
              [actionLabel]="'Ver biografia e versículo de ' + member.name"
              (actionClick)="openMemberModal(member)"
            >
              <div class="flex items-start gap-3.5 pt-1">
                <img
                  [src]="member.photoUrl"
                  [alt]="member.name + ' — ' + member.role"
                  width="64"
                  height="64"
                  loading="lazy"
                  decoding="async"
                  class="h-16 w-16 shrink-0 rounded-2xl border border-[var(--border-subtle)] object-cover"
                />
                <p class="text-xs italic leading-relaxed text-[var(--text-muted)]">
                  “{{ member.verseExcerpt }}”
                </p>
              </div>

              <span card-footer class="font-bold text-[var(--brand-accent)]">
                {{ member.verseRef }} · Abrir bio completa ↗
              </span>
            </lmd-notched-card>
          }
        </div>
      </section>

      <!-- Fechamento: Pontes de Navegação -->
      <section
        aria-label="Próximos passos no Lamed"
        class="flex flex-col items-start justify-between gap-5 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-6 sm:flex-row sm:items-center sm:p-8"
      >
        <div class="space-y-1">
          <h2 class="text-xl font-extrabold text-[var(--text-primary)]">
            Caminhe com a comunidade Lamed
          </h2>
          <p class="text-sm text-[var(--text-body)]">
            Explore as Bases Teen alcançadas no mapa ou descubra como sustentar este ministério.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <lmd-pill-button routerLink="/abracos" variant="wine" size="md">
            Veja quem nos acompanha no Mapa
          </lmd-pill-button>
          <lmd-pill-button routerLink="/apoie" variant="amber" size="md">
            Ajude a manter o Lamed gratuito
          </lmd-pill-button>
        </div>
      </section>
    </div>

    <lmd-modal
      [open]="modalOpen()"
      [title]="selectedMember()?.name ?? ''"
      [description]="selectedMember()?.role ?? ''"
      size="md"
      (openChange)="onModalOpenChange($event)"
    >
      @if (selectedMember(); as member) {
        <div class="space-y-4">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
            <img
              [src]="member.photoUrl"
              [alt]="member.name + ' — ' + member.role"
              width="96"
              height="96"
              loading="lazy"
              decoding="async"
              class="h-24 w-24 shrink-0 rounded-2xl border border-[var(--border-subtle)] object-cover"
            />
            <div class="space-y-3">
              <p class="text-sm leading-relaxed text-[var(--text-body)]">
                {{ member.bio }}
              </p>
              @if (member.favoritePartAnswer) {
                <p class="text-xs italic leading-relaxed text-[var(--text-muted)]">
                  <strong class="not-italic text-[var(--text-primary)]">Parte favorita no Lamed:</strong>
                  {{ member.favoritePartAnswer }}
                </p>
              }
            </div>
          </div>

          <blockquote
            class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-4 text-sm italic text-[var(--text-primary)]"
          >
            “{{ member.verseFull }}”
            <footer class="mt-2 text-xs font-extrabold not-italic text-[var(--brand-accent)]">
              — {{ member.verseRef }}
            </footer>
          </blockquote>
        </div>
      }
    </lmd-modal>
  `,
})
export class SobreComponent implements OnInit {
  private readonly homeService = inject(HomeService);
  private readonly seo = inject(SeoService);
  private readonly destroyRef = inject(DestroyRef);

  readonly teamMembers = TEAM_MEMBERS;
  readonly manifestoPillars = MANIFESTO_PILLARS;
  readonly timelineMilestones = TIMELINE_MILESTONES;

  readonly summary = signal<HomeSummary | null>(null);
  readonly selectedMember = signal<TeamMember | null>(null);
  readonly modalOpen = computed(() => this.selectedMember() !== null);

  ngOnInit(): void {
    this.configureSeo();
    this.homeService
      .getSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => this.summary.set(data),
        error: () => this.summary.set(null),
      });
  }

  openMemberModal(member: TeamMember): void {
    this.selectedMember.set(member);
  }

  onModalOpenChange(isOpen: boolean): void {
    if (!isOpen) {
      this.selectedMember.set(null);
    }
  }

  private configureSeo(): void {
    const peopleSchemas = TEAM_MEMBERS.map((member) => ({
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: member.name,
      jobTitle: member.role,
      image: `${LAMED_SOCIAL_LINKS.site}${member.photoUrl}`,
      description: member.bio,
      worksFor: {
        '@type': 'Organization',
        '@id': `${LAMED_SOCIAL_LINKS.site}/#organization`,
        name: 'Lamed — Estudos Bíblicos',
      },
    }));

    this.seo.update({
      title: 'Sobre o Lamed — História, Letra Lamed e Equipe (@Lamed148)',
      description:
        'Conheça a história do Ministério Lamed desde 2020, o significado da letra hebraica Lamed (ל), nosso método bíblico e a equipe por trás dos estudos.',
      path: '/sobre',
      type: 'website',
      keywords: ['Sobre o Lamed', 'Lamed148', 'Equipe Lamed', 'Letra Lamed', 'Escola Sabatina'],
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'AboutPage',
          name: 'Sobre o Lamed',
          url: `${LAMED_SOCIAL_LINKS.site}/sobre`,
          inLanguage: 'pt-BR',
          about: {
            '@id': `${LAMED_SOCIAL_LINKS.site}/#organization`,
          },
        },
        ...peopleSchemas,
      ],
    });
  }
}
