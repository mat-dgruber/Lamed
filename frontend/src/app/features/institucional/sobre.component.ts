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
import { CountUpComponent, ModalComponent, NotchedCardComponent, PillButtonComponent, RevealDirective } from '../../shared/ui';
import { SobreTimelineComponent, type TimelineMilestone } from './sobre-timeline.component';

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

interface FocusItem {
  readonly title: string;
  readonly body: string;
}

interface LetterSymbol {
  readonly title: string;
  readonly body: string;
  readonly icon: 'rise' | 'heart' | 'arrow' | 'staff';
}

interface LetterRoot {
  readonly transliteration: string;
  readonly hebrew: string;
  readonly meaning: string;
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

const LETTER_ROOTS: readonly LetterRoot[] = [
  { transliteration: 'lamad', hebrew: 'לָמַד', meaning: 'Raiz verbal de "Lamed", ligada à capacidade de transmitir sabedoria e guiar outros.' },
  { transliteration: 'lilmod', hebrew: 'לִלְמוֹד', meaning: 'Estudar.' },
  { transliteration: 'lelamed', hebrew: 'לְלַמֵּד', meaning: 'Ensinar.' },
  { transliteration: 'limmud', hebrew: 'לִמּוּד', meaning: 'Discípulo.' },
];

const LETTER_SYMBOLS: readonly LetterSymbol[] = [
  {
    title: 'Elevação e Aspiração',
    body: 'Sendo a única letra que se estende acima da linha de base, aponta para a busca espiritual, crescimento e o desejo de elevar o pensamento. Alguns a veem como um periscópio, permitindo enxergar além do visível imediato.',
    icon: 'rise',
  },
  {
    title: 'Coração (Lev - לֵב)',
    body: 'Algumas interpretações ligam Lamed ao coração, sugerindo que o aprendizado e a sabedoria residem nele, ou que a mente deve guiar o coração.',
    icon: 'heart',
  },
  {
    title: 'Prefixo "Para" (לְ־)',
    body: 'Frequentemente usada como prefixo, indica direção, propósito e finalidade (ex: "le-shalom" - para a paz).',
    icon: 'arrow',
  },
  {
    title: 'Aguilhão/Cajado de Pastor',
    body: 'Historicamente, sua forma lembra um aguilhão, usado para guiar. Traz a ideia de direção na vida, apontando para o caminho certo. Conecta-se à autoridade para ensinar, tradicionalmente aos 30 anos (valor numérico da Lamed).',
    icon: 'staff',
  },
];

const FOCUS_ITEMS: readonly FocusItem[] = [
  {
    title: 'Nosso Foco',
    body: 'Nosso foco é fornecer estudos bíblicos que explorem as narrativas, a teologia e a aplicação das Escrituras de forma criativa e academicamente informada, para que mais pessoas percebam a beleza da Bíblia e se interessem por ela.',
  },
  {
    title: 'Nossa Missão',
    body: 'Nossa missão é equipar e inspirar pessoas a experimentar a Bíblia, promovendo transformação pessoal e comunitária através do estudo das Escrituras.',
  },
  {
    title: 'Nossa Meta',
    body: 'Nossa meta é ser uma referência em conteúdo bíblico de qualidade em língua portuguesa, ajudando pessoas a se conectarem com a Bíblia de maneira significativa, nutrindo os membros da igreja e alcançando os de fora, levando salvação para as pessoas.',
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
    era: '2020',
    title: 'Primeiro vídeo gravado',
    description:
      'Com a classe da Escola Sabatina, durante o lockdown, gravamos numa webcam de notebook. Sem roteiro, o vídeo foi dividido em dois, de quase 15 minutos cada.',
  },
  {
    era: 'Um ano depois',
    title: '2.700 inscritos',
    description:
      'Cem vezes mais do que a classe de 27 adolescentes do início. Na hora, lembramos da promessa de Jesus de multiplicar a semente por cem (Mt 13:8).',
  },
  {
    era: 'Expansão',
    title: 'Mais de 11.700 Pessoas por Semana',
    description:
      'O que começou pensando em uma base alcançou centenas de bases no Brasil e países como Portugal, Cabo Verde, Bolívia, Paraguai, EUA e Inglaterra.',
  },
  {
    era: 'Hoje',
    current: true,
    title: 'Ecossistema Lamed (@Lamed148)',
    description:
      'Roteiro Teen semanal em vídeo, Artigos Exegéticos, Bundles gratuitos e Mapa de Abraços Teen.',
  },
];

interface StoryBlock {
  readonly heading?: string;
  readonly paragraphs: readonly string[];
}

const STORY_BLOCKS: readonly StoryBlock[] = [
  {
    paragraphs: [
      'Cresci em um lar onde a Bíblia era mais que um livro – era a base de tudo! Sou adventista de berço, e toda a minha família, de ambos os lados, sempre esteve envolvida na Obra. Meus pais, tios, avós... todos trabalham ou trabalharam quase que a vida inteira na Obra.',
      'Lembro-me bem dos nossos cultos domésticos diários. Eu (Matheus), meu irmão e meus pais, com os livros da CPB, mergulhávamos em histórias incríveis. Foi ali, pertinho dos meus pais, que entendi a beleza das Palavras Sagradas, a importância delas não só para mim, mas o poder transformador que elas têm na vida de quem se conecta de verdade.',
      'Desde criança, eu era apaixonado pelas Escrituras! Mas tinha algo que me incomodava. Mesmo estudando no Colégio Adventista da minha cidade, meus colegas pouco sabiam das histórias da Bíblia. Quando cresci, a decepção só aumentou: essa realidade não era só com meus colegas; era geral, até mesmo dentro da igreja! Dava uma nostalgia de uma época que eu nem vivi, só ouvia falar, quando nós, adventistas do sétimo dia, éramos conhecidos como "O Povo da Bíblia", porque todo mundo dominava a Palavra de Deus. Como é que a gente virou "os preguiçosos que não trabalham no sábado e não comem bacon"?',
      'Tudo isso me dava nos nervos, mas eu me mantinha na minha, fazendo minha parte para a minha salvação e deixando o restante de lado. Até que, aos 15 anos, na saída da escola, esperando meu avô, uma ideia maluca pipocou na minha cabeça: "Abra um canal no YouTube". Sim, eu sei, todo adolescente pensa nisso uma hora ou outra! Mas dessa vez foi diferente. O canal tinha que ser para espalhar a mensagem de salvação. A ideia martelava sem parar. Corri para uns amigos e perguntei: "Se eu abrir um canal sobre isso e aquilo, você assistiria?". Para variar, meus amigos foram sinceros e a maioria disse que não. Mas, no meu coração, isso só serviu de gás para ter certeza de que eu tinha que ir em frente. Consegui reconhecer a voz de Deus nesse chamado. Não sabia como nem onde começar, e o pior: eu era MUITO tímido!',
      'Nunca tinha falado em público, minha oratória era péssima e a dicção horrível. Naquele dia, voltei para casa com aquilo no coração. Cheio de preocupação, recebi a resposta em um Salmo: "Falarei a todos da Tua justiça; o dia todo, anunciarei Tua salvação, embora não seja habilidoso com as palavras" (Salmo 71:15 NVT). Era a resposta que eu precisava! Naquela época, já tinha como inspiração um canal chamado Bible Project, que falava de temas bíblicos de um jeito super simples e profundo. Era apaixonado pelas animações dos vídeos deles. Seriam meu foco e minhas referências.',
      'Mesmo com todos os planos, guardei tudo para mim por um tempo. Até que um dia, no carro, me abri com meus maiores apoiadores: meus pais. Expliquei o que tinha em mente e pedi ajuda. Meus pais, na hora, me deram a maior força e começaram a dar ideias de como fazer. Minha mãe, então, sugeriu começarmos a apresentar os temas bíblicos seguindo a lição da Escola Sabatina dos Adolescentes. No começo, fiquei meio assim, porque tinha outras coisas em mente, mas aceitei a sabedoria da minha mãe. E que bênção foi!',
      'Criei o canal, um nome e um logo, mas... nada de vídeos ainda. Alguns dias depois, a escola avisou que, por motivos de saúde, teríamos duas semanas sem aula. Era março de 2020. Entramos em lockdown e, semanas depois, as igrejas fecharam. Foi assim que a gente se jogou de vez na Escola Sabatina, pensando em ajudar nossa própria classe. E foi assim que, sem câmera, sem roteiro, sem planejamento, sem saber o que a gente estava fazendo, gravamos nosso primeiro vídeo. Super amador, gravado numa webcam de notebook. Não sabíamos para onde ir ou como terminar, e falamos tanto que a história teve que ser dividida em dois vídeos de quase 15 minutos cada!',
    ],
  },
  {
    heading: 'Outro Marco em Nossa Jornada',
    paragraphs: [
      'Enfrentamos muitas dificuldades, aprendendo a fazer as coisas na marra, mas com a certeza de que Deus estava no comando. Pela graça de Deus, o canal foi crescendo e ganhando a galera, muito mais do que a gente esperava. O que começou para nossa classe começou a ajudar outras também. A certeza de que estávamos seguindo os planos de Deus veio exatamente um ano depois da criação do canal, quando batemos a marca de 2.700 inscritos – cem vezes mais do que nossa classe de 27 adolescentes do início. Na hora, a gente lembrou da promessa de Jesus de que Ele multiplicaria a semente por cem! (Mt 13:8)',
      'Continuamos crescendo e aprendendo, sempre buscando novas formas de compartilhar a riqueza das Escrituras. Cada passo é uma oportunidade de aprofundar nosso entendimento e nossa fé.',
      'Paramos de usar webcam e começamos a gravar com o celular e a comprar uns equipamentos. Estamos evoluindo, aprendendo, nos organizando. Passamos por muitas lutas e dificuldades. Manter um canal exige muita atenção e tempo. Este é um ministério que a gente faz nas horas vagas.',
      'Muitas vezes gravamos cansados, tristes, de luto, e pensamos em largar tudo. Mas sempre lembramos do porquê começamos. Hoje, cinco anos depois, podemos afirmar: "Até aqui nos ajudou o Senhor". Embora a gente ainda sue a camisa e se dedique muito, estamos aumentando nossa equipe e planejando novos projetos para levar as mensagens de salvação para mais e mais pessoas pelo mundo.',
      'O canal Lamed virou um lugar de aprendizado e ensinamento para mais de 11.700 pessoas que estudam a Bíblia toda semana usando o Roteiro Teen. Ajuda projetos missionários e sociais, além de produzir conteúdo para fortalecer a igreja e alcançar quem não conhece as maravilhosas histórias da Bíblia. O que foi feito pensando numa base, hoje alcança centenas de bases em todos os cantos do Brasil, bem como bases de outros países como: Portugal, Cabo Verde, Bolívia, Paraguai, Estados Unidos, Inglaterra, entre outros.',
      'Que Deus seja louvado através deste ministério e que possamos levar essas mensagens a mais pessoas!',
    ],
  },
];

@Component({
  selector: 'lmd-sobre',
  standalone: true,
  imports: [CountUpComponent, ModalComponent, NotchedCardComponent, PillButtonComponent, RevealDirective, SobreTimelineComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-motion': 'lively' },
  styles: `
    :host {
      display: block;
      scroll-padding-top: 6rem;
    }

    h1,
    h2,
    h3 {
      text-wrap: balance;
    }

    p {
      text-wrap: pretty;
    }

    @media (prefers-reduced-motion: reduce) {
      :host {
        scroll-behavior: auto;
      }
    }

    .lmd-sobre-frame {
      background-color: var(--bg-sculpt);
      border-radius: 1.5rem;
      padding: 0.75rem;
    }

    @media (min-width: 768px) {
      .lmd-sobre-frame {
        padding: 1.25rem;
      }
    }

    .lmd-sobre-hero-card {
      position: relative;
      background-color: var(--bg-surface);
      color: var(--text-primary);
      border-radius: 1.125rem;
      padding: 1.75rem;
    }

    @media (min-width: 768px) {
      .lmd-sobre-hero-card {
        padding: 2.5rem;
      }
    }

    :host-context([data-theme='high-contrast']) .lmd-sobre-frame {
      background-color: var(--lamed-black);
      border: 2px solid var(--lamed-hc-yellow);
    }

    :host-context([data-theme='high-contrast']) .lmd-sobre-hero-card {
      background-color: var(--lamed-near-black);
      color: var(--text-on-sculpt);
      border: 1px solid var(--lamed-hc-yellow);
    }

    /* Painel da história: duas colunas de leitura em telas largas, uma no mobile */
    .lmd-story-columns {
      column-count: 1;
      column-gap: 3rem;
    }

    @media (min-width: 1024px) {
      .lmd-story-columns {
        column-count: 2;
      }
    }

    .lmd-story-columns p {
      margin: 0 0 1rem;
      orphans: 3;
      widows: 3;
    }

    .lmd-story-columns h4 {
      margin: 0 0 0.75rem;
      break-after: avoid-column;
    }

    .lmd-stat-card {
      transition:
        transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
        border-color 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @media (hover: hover) {
      .lmd-stat-card:hover {
        border-color: var(--brand-action);
        transform: translateY(-2px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-stat-card {
        transition-duration: 0.01ms;
      }

      .lmd-stat-card:hover {
        transform: none;
      }
    }

  `,
  template: `
    <div class="space-y-16">
      <!-- Bloco 1: Hero -->
      <section lmdReveal aria-labelledby="sobre-hero-title" data-sobre-hero-frame class="lmd-sobre-frame">
        <div class="lmd-sobre-hero-card grid gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center">
          <div class="max-w-[60ch] space-y-4">
            <p data-eyebrow class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
              Sobre o Ministério Lamed
            </p>
            <h1
              id="sobre-hero-title"
              class="text-[clamp(2.25rem,4vw+1rem,4.25rem)] font-extrabold leading-[1.05] tracking-[-0.02em] text-[var(--text-primary)]"
            >
              Aprender para ensinar e elevar o coração às Escrituras
            </h1>
            <p class="reading-measure text-base leading-relaxed text-[var(--text-body)]">
              Nascido em família durante a quarentena de 2020, o Lamed une rigor exegético,
              linguagem visual e gratuidade total para fortalecer adolescentes, jovens e professores
              da Escola Sabatina.
            </p>
            <div class="flex flex-wrap gap-3 pt-2">
              <lmd-pill-button routerLink="/abracos" variant="wine" size="md">
                Veja o Mapa de Abraços
              </lmd-pill-button>
              <lmd-pill-button routerLink="/apoie" variant="amber" size="md">
                Apoie o Lamed gratuito
              </lmd-pill-button>
            </div>
          </div>

          <dl class="grid grid-cols-2 gap-4">
            @for (stat of statItems(); track stat.label) {
              <div data-stat class="lmd-stat-card rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-5">
                <dt class="text-xs font-bold text-[var(--text-muted)]">{{ stat.label }}</dt>
                <dd class="tabular-nums text-4xl font-extrabold text-[var(--brand-accent)]">
                  <lmd-count-up [value]="stat.value" [suffix]="stat.suffix" />
                </dd>
              </div>
            }
          </dl>
        </div>
      </section>

      <!-- Bloco 2: Por que "Lamed"? -->
      <section
        lmdReveal
        aria-labelledby="sobre-manifesto-title"
        data-sobre-manifesto
        class="rounded-2xl bg-[var(--bg-sculpt)] p-6 text-[var(--text-on-sculpt)] sm:p-10"
      >
        <div class="grid gap-8 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.65fr)] lg:items-center">
          <div class="flex flex-col items-center justify-center rounded-2xl border border-[color-mix(in_srgb,var(--lamed-amber-500)_35%,transparent)] bg-black/20 p-6 text-center">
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
                stroke="currentColor"
                stroke-width="2"
                stroke-dasharray="4 4"
                opacity="0.7"
                class="text-[var(--lamed-amber-500)]"
              />
              <text
                x="70"
                y="88"
                text-anchor="middle"
                font-size="82"
                font-weight="700"
                fill="currentColor"
                class="text-[var(--text-on-sculpt)]"
              >
                ל
              </text>
            </svg>
            <span class="text-xs font-extrabold uppercase tracking-widest text-[var(--lamed-amber-500)]">
              12ª Letra Hebraica · Lamed
            </span>
          </div>

          <div class="space-y-6">
            <div class="space-y-2">
              <h2 id="sobre-manifesto-title" class="font-extrabold text-[var(--text-on-sculpt)]">
                Por que “Lamed”?
              </h2>
              <p class="reading-measure text-sm leading-relaxed text-[var(--lamed-earth-200)] sm:text-base">
                Na tradição bíblica, a letra <strong class="text-[var(--lamed-amber-500)]">Lamed (ל)</strong> evoca o
                cajado do pastor e traz dois verbos irmãos: aprender e ensinar. É a única letra que
                se eleva acima da linha superior — um convite diário para elevar mente e coração.
              </p>
            </div>

            <div class="grid gap-4 md:grid-cols-3">
              @for (pillar of manifestoPillars; track pillar.title) {
                <article lmdReveal [lmdRevealIndex]="$index" class="rounded-2xl border border-[color-mix(in_srgb,var(--text-on-sculpt)_18%,transparent)] bg-white/10 p-4">
                  <p class="text-xs font-bold text-[var(--lamed-amber-500)]">
                    {{ pillar.hebrew }} · {{ pillar.transliteration }}
                  </p>
                  <h3 class="mt-1 text-base font-extrabold text-[var(--text-on-sculpt)]">
                    {{ pillar.title }}
                  </h3>
                  <p class="mt-1.5 text-xs leading-relaxed text-[var(--lamed-earth-200)]">
                    {{ pillar.description }}
                  </p>
                </article>
              }
            </div>
          </div>
        </div>
      </section>

      <!-- Bloco 3: Significado da letra (produção) -->
      <section lmdReveal aria-labelledby="sobre-letter-title" data-sobre-letter class="space-y-8">
        <div class="space-y-2">
          <h2 id="sobre-letter-title" class="font-extrabold text-[var(--text-primary)]">
            O significado de “Lamed” (ל)
          </h2>
          <p class="reading-measure text-sm text-[var(--text-body)] sm:text-base">
            A letra carrega um sentido multifacetado, refletido em seu nome, forma e valor numérico.
            Suas raízes hebraicas unem aprender, estudar, ensinar e ser discípulo.
          </p>
        </div>

        <dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          @for (root of letterRoots; track root.transliteration) {
            <div lmdReveal [lmdRevealIndex]="$index" class="space-y-2 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-5">
              <dt class="flex flex-col gap-1">
                <span class="text-3xl leading-none text-[var(--brand-accent)]" dir="rtl" lang="he">{{ root.hebrew }}</span>
                <span class="text-base font-bold text-[var(--text-primary)]">{{ root.transliteration }}</span>
              </dt>
              <dd class="text-base leading-relaxed text-[var(--text-body)]">{{ root.meaning }}</dd>
            </div>
          }
        </dl>

        <div class="grid gap-8 md:grid-cols-2">
          @for (symbol of letterSymbols; track symbol.title) {
            <article lmdReveal [lmdRevealIndex]="$index" class="flex gap-4">
              <svg
                aria-hidden="true"
                width="40"
                height="40"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                class="shrink-0 text-[var(--brand-accent)]"
              >
                @switch (symbol.icon) {
                  @case ('rise') { <path d="M12 3v18M7 8l5-5 5 5" /> }
                  @case ('heart') { <path d="M12 21s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z" /> }
                  @case ('arrow') { <path d="M4 12h14M13 6l6 6-6 6" /> }
                  @case ('staff') { <path d="M6 4v16M6 4c4 0 7 2 7 5s-3 4-7 4" /> }
                }
              </svg>
              <div class="space-y-2">
                <h3 class="font-extrabold text-[var(--text-primary)]">{{ symbol.title }}</h3>
                <p class="text-sm leading-relaxed text-[var(--text-body)]">{{ symbol.body }}</p>
              </div>
            </article>
          }
        </div>
      </section>

      <!-- Bloco 4: Nossa História (linha do tempo em lista) -->
      <section lmdReveal aria-labelledby="sobre-timeline-title" data-sobre-timeline class="space-y-8">
        <h2 id="sobre-timeline-title" class="font-extrabold text-[var(--text-primary)]">
          De um vídeo improvisado em 2020 ao Brasil inteiro
        </h2>

        <lmd-sobre-timeline [milestones]="timelineMilestones" />

        <div class="space-y-6">
          <button
            type="button"
            class="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[var(--brand-accent)] px-5 text-sm font-bold text-[var(--brand-accent)] transition-colors hover:bg-[var(--brand-accent)] hover:text-[var(--text-on-sculpt)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]"
            aria-controls="sobre-story-full"
            [attr.aria-expanded]="historyOpen()"
            (click)="toggleHistory()"
          >
            {{ historyOpen() ? 'Ocultar história completa' : 'Ler história completa' }}
          </button>

          <div
            id="sobre-story-full"
            class="lmd-disclosure"
            [class.is-open]="historyOpen()"
            [attr.inert]="historyOpen() ? null : ''"
          >
            <div class="min-h-0 overflow-hidden">
              <article
                class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-6 sm:p-10"
              >
                <h3 class="border-b border-[var(--border-subtle)] pb-4 text-xl font-extrabold text-[var(--text-primary)] sm:text-2xl">
                  Nossa História
                </h3>
                <div class="lmd-story-columns pt-6">
                  @for (block of storyBlocks; track $index) {
                    @if (block.heading) {
                      <h4 class="text-lg font-extrabold text-[var(--text-primary)]">{{ block.heading }}</h4>
                    }
                    @for (paragraph of block.paragraphs; track $index) {
                      <p class="text-sm leading-relaxed text-[var(--text-body)] sm:text-base">{{ paragraph }}</p>
                    }
                  }
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      <!-- Bloco 5: Foco, Missão e Meta (tipografia, sem cards) -->
      <section lmdReveal aria-labelledby="sobre-focus-title" data-sobre-focus class="space-y-8">
        <h2 id="sobre-focus-title" class="font-extrabold text-[var(--text-primary)]">
          Foco, Missão e Meta
        </h2>
        <div class="grid gap-8 md:grid-cols-3">
          @for (item of focusItems; track item.title) {
            <div lmdReveal [lmdRevealIndex]="$index" class="space-y-3 border-t-2 border-[var(--brand-accent)] pt-4">
              <h3 class="text-lg font-extrabold text-[var(--text-primary)]">{{ item.title }}</h3>
              <p class="text-sm leading-relaxed text-[var(--text-body)]">{{ item.body }}</p>
            </div>
          }
        </div>
        <div>
          <lmd-pill-button routerLink="/apoie" variant="wine" size="md">
            Apoie o ministério
          </lmd-pill-button>
        </div>
      </section>

      <!-- Bloco 6: Citação -->
      <section lmdReveal aria-label="Citação do ministério" data-sobre-quote>
        <blockquote
          class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-6 text-base italic leading-relaxed text-[var(--text-primary)] sm:p-8 sm:text-lg"
        >
          “Todo vídeo ou artigo postado tem um propósito; não importa o número de views, se uma
          única vida for transformada pela Palavra de Deus, todo o esforço já valeu a pena.”
        </blockquote>
      </section>

      <!-- Bloco 7: Como Estudamos / Para Quem Fazemos -->
      <section
        lmdReveal
        aria-label="Abordagem bíblica e público-alvo"
        data-sobre-split
        class="grid overflow-hidden rounded-2xl border border-[var(--border-subtle)] md:grid-cols-2"
      >
        <div class="space-y-4 bg-[var(--bg-sculpt)] p-7 text-[var(--text-on-sculpt)] sm:p-10">
          <h2 class="font-extrabold text-[var(--text-on-sculpt)]">Como Estudamos</h2>
          <p class="reading-measure text-sm leading-relaxed text-[var(--text-on-sculpt)] sm:text-base">
            Aplicamos o método histórico-gramatical, consultamos termos no hebraico e no grego
            koiné e buscamos fidelidade integral às Escrituras — traduzindo teologia profunda para
            uma linguagem acessível, visual e livre de elitismo acadêmico.
          </p>
        </div>

        <div class="space-y-4 bg-[var(--bg-surface-warm)] p-7 text-[var(--text-primary)] sm:p-10">
          <h2 class="font-extrabold text-[var(--text-primary)]">Para Quem Fazemos</h2>
          <p class="reading-measure text-sm leading-relaxed text-[var(--text-body)] sm:text-base">
            Para adolescentes (13–17), jovens (18–35) e professores ou líderes da Escola Sabatina
            (<em>Roteiro Teen</em>) que desejam aulas vivas, slides prontos e artigos sólidos — tudo
            com acesso 100% gratuito.
          </p>
        </div>
      </section>

      <!-- Bloco 8: Galeria da Equipe (5 integrantes + modal acessível) -->
      <section lmdReveal aria-labelledby="sobre-team-title" class="space-y-6">
        <div class="space-y-2">
          <h2 id="sobre-team-title" class="font-extrabold text-[var(--text-primary)]">
            Nossa Equipe
          </h2>
          <p class="reading-measure text-sm text-[var(--text-body)]">
            Use o botão de cada card para ler a trajetória e o versículo favorito de cada integrante.
          </p>
        </div>

        <div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-6">
          @for (member of teamMembers; track member.id; let i = $index) {
            <div
              lmdReveal
              [lmdRevealIndex]="i"
              class="h-full lg:col-span-2"
              [attr.data-team-card]="member.id"
              [class.lg:col-start-2]="i === 3"
              [class.sm:col-span-2]="i === 4"
            >
              <lmd-notched-card
                variant="surface"
                [title]="member.name"
                [eyebrow]="member.role"
                [hasMedia]="true"
                [wholeCardAction]="true"
                [actionLabel]="'Ver biografia e versículo de ' + member.name"
                (actionClick)="openMemberModal(member)"
              >
                <img
                  card-media
                  [src]="member.photoUrl"
                  [alt]="member.name + ' — ' + member.role"
                  width="400"
                  height="250"
                  loading="lazy"
                  decoding="async"
                  class="h-full w-full object-cover object-top"
                />

                <p class="line-clamp-3 italic">“{{ member.verseExcerpt }}”</p>

                <p card-footer class="font-bold text-[var(--brand-accent)]">
                  {{ member.verseRef }} · Abrir bio completa
                </p>
              </lmd-notched-card>
            </div>
          }
        </div>
      </section>

      <!-- Bloco 9: Fechamento (pontes de navegação) -->
      <section
        lmdReveal
        aria-labelledby="sobre-fechamento-titulo"
        class="space-y-8 rounded-[var(--card-radius)] bg-[var(--bg-sculpt)] p-6 text-[var(--text-on-sculpt)] sm:p-10"
      >
        <div class="max-w-[65ch] space-y-3">
          <h2
            id="sobre-fechamento-titulo"
            class="text-balance text-2xl font-extrabold leading-tight text-[var(--text-on-sculpt)] sm:text-3xl"
          >
            Caminhe com a comunidade Lamed
          </h2>
          <p class="text-pretty text-base leading-relaxed text-[var(--text-on-sculpt)]">
            Cada Base Teen no mapa é a história de um adolescente alcançado. Conheça onde o Evangelho já chegou ou ajude a manter este alcance gratuito.
          </p>
        </div>

        <div class="grid gap-4 md:grid-cols-2">
          <div class="flex flex-col gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-6">
            <h3 class="text-balance text-xl font-extrabold leading-snug text-[var(--text-primary)]">
              Veja onde estamos
            </h3>
            <p class="text-pretty text-base leading-relaxed text-[var(--text-body)]">
              Cada ponto no mapa representa pessoas que receberam um abraço e uma palavra de esperança. Explore as regiões que já acompanhamos.
            </p>
            <div class="mt-auto pt-2">
              <lmd-pill-button routerLink="/abracos" variant="wine" size="lg">
                Veja quem nos acompanha no Mapa
              </lmd-pill-button>
            </div>
          </div>

          <div class="flex flex-col gap-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] p-6">
            <h3 class="text-balance text-xl font-extrabold leading-snug text-[var(--text-primary)]">
              Sustente o ministério
            </h3>
            <p class="text-pretty text-base leading-relaxed text-[var(--text-body)]">
              Todo conteúdo do Lamed é gratuito. Sua contribuição mantém essa porta aberta para novos adolescentes que ainda não ouviram falar de Jesus.
            </p>
            <div class="mt-auto pt-2">
              <lmd-pill-button routerLink="/apoie" variant="amber" size="lg">
                Ajude a manter o Lamed gratuito
              </lmd-pill-button>
            </div>
          </div>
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
  readonly letterRoots = LETTER_ROOTS;
  readonly letterSymbols = LETTER_SYMBOLS;
  readonly focusItems = FOCUS_ITEMS;
  readonly timelineMilestones = TIMELINE_MILESTONES;
  readonly storyBlocks = STORY_BLOCKS;

  readonly summary = signal<HomeSummary | null>(null);
  readonly selectedMember = signal<TeamMember | null>(null);
  readonly historyOpen = signal(false);
  readonly modalOpen = computed(() => this.selectedMember() !== null);

  readonly statItems = computed(() => {
    const s = this.summary();
    return [
      { label: 'Vídeos @Lamed148', value: s?.stats?.total_videos ?? 386, suffix: s?.stats?.total_videos != null ? '' : '+' },
      { label: 'Kits Semanais', value: s?.stats?.total_bundles ?? 44, suffix: s?.stats?.total_bundles != null ? '' : '+' },
      { label: 'Artigos Exegéticos', value: s?.stats?.total_articles ?? 28, suffix: s?.stats?.total_articles != null ? '' : '+' },
      { label: 'Abraços Teen', value: s?.abracos_kpis?.total_hugs ?? 1400, suffix: s?.abracos_kpis?.total_hugs != null ? '' : '+' },
    ].filter((item) => item.value !== 0);
  });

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

  toggleHistory(): void {
    this.historyOpen.update((open) => !open);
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
