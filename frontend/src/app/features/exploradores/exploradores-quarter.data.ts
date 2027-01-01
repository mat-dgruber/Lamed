export interface ExploradoresWeeklyStage {
  readonly order: number;
  readonly dayLabel: string;
  readonly title: string;
  readonly description: string;
  readonly badge: string;
}

export interface ExploradoresQuarterLesson {
  readonly number: number;
  readonly lessonKey: string;
  readonly title: string;
  readonly summary: string;
  readonly memoryVerse?: string;
  readonly prepMinutes?: number;
  readonly familyQuestions?: readonly string[];
  readonly weeklyMission?: string;
}

export const EXPLORADORES_DEFAULT_LESSON_FALLBACK =
  'Versículo e perguntas desta lição serão publicados em breve — abra o guia e os materiais extras para preparar o sábado.';

export interface ExploradoresQuarterMeta {
  readonly quarterKey: string;
  readonly label: string;
  readonly themeTitle: string;
  readonly ageRange: string;
}

export const EXPLORADORES_CURRENT_QUARTER: ExploradoresQuarterMeta = {
  quarterKey: '2027-Q1',
  label: '1º Tri 2027',
  themeTitle: 'Graça que Salva',
  ageRange: '10–12 anos',
};

export const EXPLORADORES_WEEKLY_STAGES: readonly ExploradoresWeeklyStage[] = [
  {
    order: 1,
    dayLabel: 'Sáb',
    title: 'Preparando o Equipamento',
    description: 'Ponto de partida da semana com versículo-chave, contexto e desafio inicial.',
    badge: 'Etapa 01',
  },
  {
    order: 2,
    dayLabel: 'Dom',
    title: 'Diário de Exploração',
    description: 'Leitura bíblica guiada para observar os personagens e o cenário da história.',
    badge: 'Etapa 02',
  },
  {
    order: 3,
    dayLabel: 'Seg',
    title: 'Mapa do Tesouro',
    description: 'Conexões entre passagens bíblicas que iluminam o tema central da lição.',
    badge: 'Etapa 03',
  },
  {
    order: 4,
    dayLabel: 'Ter',
    title: 'Descobertas do Explorador',
    description: 'Curiosidades históricas, geográficas e culturais para aprofundar o estudo.',
    badge: 'Etapa 04',
  },
  {
    order: 5,
    dayLabel: 'Qua',
    title: 'Na Sua Jornada',
    description: 'Aplicação prática da Palavra de Deus nas escolhas do dia a dia.',
    badge: 'Etapa 05',
  },
  {
    order: 6,
    dayLabel: 'Qui',
    title: 'Missão do Explorador',
    description: 'Atitude concreta de serviço, oração e testemunho com amigos e família.',
    badge: 'Etapa 06',
  },
  {
    order: 7,
    dayLabel: 'Sex',
    title: 'Tesouro Encontrado',
    description: 'Síntese da semana para revisar o aprendizado e preparar a classe de sábado.',
    badge: 'Etapa 07',
  },
  {
    order: 8,
    dayLabel: 'Complemento',
    title: 'Sabedoria & Atividade',
    description: 'Dinâmicas extras, desafios criativos e revisão para turma, pais e professores.',
    badge: 'Etapa 08',
  },
];

export const EXPLORADORES_2027_Q1_LESSONS: readonly ExploradoresQuarterLesson[] = [
  {
    number: 1,
    lessonKey: '2027-Q1-L01',
    title: 'Serviço de espionagem',
    summary: 'Fé e coragem quando Deus abre caminhos inesperados em Jericó.',
    memoryVerse:
      '"Seja forte e corajoso! Não se apavore, nem se desanime, pois o Senhor, o seu Deus, estará com você por onde você andar." — Josué 1:9',
    prepMinutes: 15,
    familyQuestions: [
      'O que fez Josué e Calebe enxergarem a promessa de Deus onde os outros só viram gigantes?',
      'Em qual situação da sua semana você precisa lembrar que Deus vai à sua frente?',
      'Como nossa família pode encorajar uns aos outros quando algo parece difícil demais?',
    ],
    weeklyMission:
      'Escolha uma pessoa da sua família ou escola e envie uma palavra de coragem lembrando que Deus está com ela.',
  },
  {
    number: 2,
    lessonKey: '2027-Q1-L02',
    title: 'Aventura e desafio',
    summary: 'Confiar nas promessas de Deus mesmo diante de obstáculos gigantes.',
  },
  {
    number: 3,
    lessonKey: '2027-Q1-L03',
    title: 'Cruzando o rio Jordão',
    summary: 'Marcos de memória para lembrar que Deus conduz o Seu povo.',
  },
  {
    number: 4,
    lessonKey: '2027-Q1-L04',
    title: 'Vitória e derrota',
    summary: 'A importância da integridade, da obediência e da dependência de Deus.',
  },
  {
    number: 5,
    lessonKey: '2027-Q1-L05',
    title: 'Laços de família',
    summary: 'Lealdade, cuidado mútuo e acolhimento na família da fé.',
  },
  {
    number: 6,
    lessonKey: '2027-Q1-L06',
    title: 'Morte ou sono?',
    summary: 'O que a Bíblia ensina com clareza e esperança sobre o descanso dos salvos.',
  },
  {
    number: 7,
    lessonKey: '2027-Q1-L07',
    title: 'A tristeza de duas irmãs',
    summary: 'Jesus compartilha nossas lágrimas e caminha conosco na dor.',
  },
  {
    number: 8,
    lessonKey: '2027-Q1-L08',
    title: 'Lázaro e a promessa da ressurreição',
    summary: 'Cristo é a ressurreição e a vida — esperança segura para o futuro.',
  },
  {
    number: 9,
    lessonKey: '2027-Q1-L09',
    title: 'Louvar a Deus - na tristeza ou na alegria',
    summary: 'Adoração sincera que nasce da confiança no caráter amoroso de Deus.',
  },
  {
    number: 10,
    lessonKey: '2027-Q1-L10',
    title: 'Sacerdotes problemáticos',
    summary: 'Fidelidade pessoal e discernimento quando lideranças falham.',
  },
  {
    number: 11,
    lessonKey: '2027-Q1-L11',
    title: 'A feiticeira e o rei',
    summary: 'Buscar orientação na Palavra de Deus em vez de caminhos enganosos.',
  },
  {
    number: 12,
    lessonKey: '2027-Q1-L12',
    title: 'Escolhas',
    summary: 'Decisões diárias que moldam o caráter e aproximam de Cristo.',
  },
  {
    number: 13,
    lessonKey: '2027-Q1-L13',
    title: 'Um dom especial',
    summary: 'A graça que salva e capacita cada explorador para servir com alegria.',
  },
];
