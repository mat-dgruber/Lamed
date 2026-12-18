export interface BibleReference {
  readonly raw: string;
  readonly book: string;
  readonly chapter: number;
  readonly verseStart: number;
  readonly verseEnd: number | null;
}

export interface BibleTextSegment {
  readonly type: 'text' | 'reference';
  readonly text: string;
  readonly reference?: BibleReference;
}

interface BookDefinition {
  readonly canonical: string;
  readonly aliases: readonly string[];
}

const PT_BR_BIBLE_BOOKS: readonly BookDefinition[] = [
  { canonical: 'Gênesis', aliases: ['Gênesis', 'Genesis', 'Gn'] },
  { canonical: 'Êxodo', aliases: ['Êxodo', 'Exodo', 'Êx', 'Ex'] },
  { canonical: 'Levítico', aliases: ['Levítico', 'Levitico', 'Lv'] },
  { canonical: 'Números', aliases: ['Números', 'Numeros', 'Nm'] },
  { canonical: 'Deuteronômio', aliases: ['Deuteronômio', 'Deuteronomio', 'Dt'] },
  { canonical: 'Josué', aliases: ['Josué', 'Josue', 'Js'] },
  { canonical: 'Juízes', aliases: ['Juízes', 'Juizes', 'Jz'] },
  { canonical: 'Rute', aliases: ['Rute', 'Rt'] },
  { canonical: '1 Samuel', aliases: ['1 Samuel', '1Samuel', '1 Sm', '1Sm', '1º Samuel', '1ª Samuel'] },
  { canonical: '2 Samuel', aliases: ['2 Samuel', '2Samuel', '2 Sm', '2Sm', '2º Samuel', '2ª Samuel'] },
  { canonical: '1 Reis', aliases: ['1 Reis', '1Reis', '1 Rs', '1Rs', '1º Reis', '1ª Reis'] },
  { canonical: '2 Reis', aliases: ['2 Reis', '2Reis', '2 Rs', '2Rs', '2º Reis', '2ª Reis'] },
  { canonical: '1 Crônicas', aliases: ['1 Crônicas', '1 Cronicas', '1Crônicas', '1 Cr', '1Cr'] },
  { canonical: '2 Crônicas', aliases: ['2 Crônicas', '2 Cronicas', '2Crônicas', '2 Cr', '2Cr'] },
  { canonical: 'Esdras', aliases: ['Esdras', 'Ed'] },
  { canonical: 'Neemias', aliases: ['Neemias', 'Ne'] },
  { canonical: 'Ester', aliases: ['Ester', 'Et'] },
  { canonical: 'Jó', aliases: ['Jó'] },
  { canonical: 'Salmos', aliases: ['Salmos', 'Salmo', 'Sl'] },
  { canonical: 'Provérbios', aliases: ['Provérbios', 'Proverbios', 'Pv'] },
  { canonical: 'Eclesiastes', aliases: ['Eclesiastes', 'Ec'] },
  { canonical: 'Cânticos', aliases: ['Cânticos', 'Canticos', 'Cantares', 'Cântico dos Cânticos', 'Ct'] },
  { canonical: 'Isaías', aliases: ['Isaías', 'Isaias', 'Is'] },
  { canonical: 'Jeremias', aliases: ['Jeremias', 'Jr'] },
  { canonical: 'Lamentações', aliases: ['Lamentações', 'Lamentacoes', 'Lm'] },
  { canonical: 'Ezequiel', aliases: ['Ezequiel', 'Ez'] },
  { canonical: 'Daniel', aliases: ['Daniel', 'Dn'] },
  { canonical: 'Oséias', aliases: ['Oséias', 'Oseias', 'Os'] },
  { canonical: 'Joel', aliases: ['Joel', 'Jl'] },
  { canonical: 'Amós', aliases: ['Amós', 'Amos', 'Am'] },
  { canonical: 'Obadias', aliases: ['Obadias', 'Ob'] },
  { canonical: 'Jonas', aliases: ['Jonas', 'Jn'] },
  { canonical: 'Miquéias', aliases: ['Miquéias', 'Miqueias', 'Mq'] },
  { canonical: 'Naum', aliases: ['Naum', 'Na'] },
  { canonical: 'Habacuque', aliases: ['Habacuque', 'Hc'] },
  { canonical: 'Sofonias', aliases: ['Sofonias', 'Sf'] },
  { canonical: 'Ageu', aliases: ['Ageu', 'Ag'] },
  { canonical: 'Zacarias', aliases: ['Zacarias', 'Zc'] },
  { canonical: 'Malaquias', aliases: ['Malaquias', 'Ml'] },
  { canonical: 'Mateus', aliases: ['Mateus', 'Mt'] },
  { canonical: 'Marcos', aliases: ['Marcos', 'Mc'] },
  { canonical: 'Lucas', aliases: ['Lucas', 'Lc'] },
  { canonical: 'João', aliases: ['João', 'Joao', 'Jo'] },
  { canonical: 'Atos', aliases: ['Atos dos Apóstolos', 'Atos', 'At'] },
  { canonical: 'Romanos', aliases: ['Romanos', 'Rm'] },
  { canonical: '1 Coríntios', aliases: ['1 Coríntios', '1 Corintios', '1Coríntios', '1 Co', '1Co', '1º Coríntios', '1ª Coríntios'] },
  { canonical: '2 Coríntios', aliases: ['2 Coríntios', '2 Corintios', '2Coríntios', '2 Co', '2Co', '2º Coríntios', '2ª Coríntios'] },
  { canonical: 'Gálatas', aliases: ['Gálatas', 'Galatas', 'Gl'] },
  { canonical: 'Efésios', aliases: ['Efésios', 'Efesios', 'Ef'] },
  { canonical: 'Filipenses', aliases: ['Filipenses', 'Fp'] },
  { canonical: 'Colossenses', aliases: ['Colossenses', 'Cl'] },
  { canonical: '1 Tessalonicenses', aliases: ['1 Tessalonicenses', '1Tessalonicenses', '1 Ts', '1Ts'] },
  { canonical: '2 Tessalonicenses', aliases: ['2 Tessalonicenses', '2Tessalonicenses', '2 Ts', '2Ts'] },
  { canonical: '1 Timóteo', aliases: ['1 Timóteo', '1 Timoteo', '1Timóteo', '1 Tm', '1Tm'] },
  { canonical: '2 Timóteo', aliases: ['2 Timóteo', '2 Timoteo', '2Timóteo', '2 Tm', '2Tm'] },
  { canonical: 'Tito', aliases: ['Tito', 'Tt'] },
  { canonical: 'Filemom', aliases: ['Filemom', 'Filemon', 'Fm'] },
  { canonical: 'Hebreus', aliases: ['Hebreus', 'Hb'] },
  { canonical: 'Tiago', aliases: ['Tiago', 'Tg'] },
  { canonical: '1 Pedro', aliases: ['1 Pedro', '1Pedro', '1 Pe', '1Pe'] },
  { canonical: '2 Pedro', aliases: ['2 Pedro', '2Pedro', '2 Pe', '2Pe'] },
  { canonical: '1 João', aliases: ['1 João', '1 Joao', '1João', '1 Jo', '1Jo'] },
  { canonical: '2 João', aliases: ['2 João', '2 Joao', '2João', '2 Jo', '2Jo'] },
  { canonical: '3 João', aliases: ['3 João', '3 Joao', '3João', '3 Jo', '3Jo'] },
  { canonical: 'Judas', aliases: ['Judas', 'Jd'] },
  { canonical: 'Apocalipse', aliases: ['Apocalipse', 'Ap'] },
];

const ALIAS_TO_CANONICAL = new Map<string, string>();
const ALL_ALIASES: string[] = [];

for (const entry of PT_BR_BIBLE_BOOKS) {
  for (const alias of entry.aliases) {
    const key = alias.toLowerCase();
    ALIAS_TO_CANONICAL.set(key, entry.canonical);
    ALL_ALIASES.push(alias);
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const BOOK_ALTERNATION = [...ALL_ALIASES]
  .sort((a, b) => b.length - a.length)
  .map((alias) => escapeRegex(alias).replace(/\\ /g, '\\s+'))
  .join('|');

const REFERENCE_SOURCE =
  `(?<![\\p{L}\\p{N}])(${BOOK_ALTERNATION})\\.?\\s+(\\d{1,3}):(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?(?![\\p{L}\\p{N}])`;

function buildReferenceFromMatch(match: RegExpExecArray): BibleReference | null {
  const raw = match[0];
  const matchedBook = match[1]?.replace(/\s+/g, ' ').trim();
  const chapter = Number(match[2]);
  const verseStart = Number(match[3]);
  const verseEnd = match[4] !== undefined ? Number(match[4]) : null;

  if (!matchedBook) {
    return null;
  }

  const canonicalBook = ALIAS_TO_CANONICAL.get(matchedBook.toLowerCase());
  if (!canonicalBook) {
    return null;
  }

  if (
    !Number.isInteger(chapter) ||
    chapter < 1 ||
    !Number.isInteger(verseStart) ||
    verseStart < 1 ||
    (verseEnd !== null && (!Number.isInteger(verseEnd) || verseEnd < verseStart))
  ) {
    return null;
  }

  return {
    raw,
    book: canonicalBook,
    chapter,
    verseStart,
    verseEnd,
  };
}

export function parseBibleReference(input: string): BibleReference | null {
  const trimmed = input.trim();
  if (!trimmed) {
    return null;
  }

  const exactRegex = new RegExp(`^${REFERENCE_SOURCE}$`, 'iu');
  const match = exactRegex.exec(trimmed);
  if (!match) {
    return null;
  }

  return buildReferenceFromMatch(match);
}

export function detectBibleReferences(text: string): BibleReference[] {
  if (!text) {
    return [];
  }

  const globalRegex = new RegExp(REFERENCE_SOURCE, 'giu');
  const results: BibleReference[] = [];
  let match: RegExpExecArray | null;

  while ((match = globalRegex.exec(text)) !== null) {
    const parsed = buildReferenceFromMatch(match);
    if (parsed) {
      results.push(parsed);
    }
  }

  return results;
}

export function splitTextWithBibleReferences(text: string): BibleTextSegment[] {
  if (!text) {
    return [];
  }

  const globalRegex = new RegExp(REFERENCE_SOURCE, 'giu');
  const segments: BibleTextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = globalRegex.exec(text)) !== null) {
    const parsed = buildReferenceFromMatch(match);
    if (!parsed) {
      continue;
    }

    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        text: text.slice(lastIndex, match.index),
      });
    }

    segments.push({
      type: 'reference',
      text: parsed.raw,
      reference: parsed,
    });

    lastIndex = match.index + parsed.raw.length;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      text: text.slice(lastIndex),
    });
  }

  return segments;
}
