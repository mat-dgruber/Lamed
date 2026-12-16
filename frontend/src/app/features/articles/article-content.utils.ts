import { ArticlePillar } from '../../core/services/article.service';
import { extractGoogleDriveFileId } from '../../shared/pipes/google-drive-image.pipe';
import {
  BibleReference,
  splitTextWithBibleReferences,
} from '../../shared/utils/bible-reference.utils';

export interface ArticlePillarOption {
  readonly id: ArticlePillar;
  readonly label: string;
  readonly description: string;
}

export const ARTICLE_PILLARS: readonly ArticlePillarOption[] = [
  {
    id: 'exegese',
    label: 'Exegese & Hermenêutica',
    description: 'Análise textual, línguas originais e contexto histórico-literário.',
  },
  {
    id: 'escola-sabatina',
    label: 'Escola Sabatina',
    description: 'Aprofundamento semanal alinhado ao guia de estudos bíblicos.',
  },
  {
    id: 'teologia',
    label: 'Teologia & Doutrinas',
    description: 'Fundamentos bíblicos, profecias e doutrina sistemática.',
  },
  {
    id: 'vida-crista',
    label: 'Vida Cristã',
    description: 'Devocionais, discipulado e aplicação prática das Escrituras.',
  },
  {
    id: 'profecias',
    label: 'Profecias & Escatologia',
    description: 'Daniel, Apocalipse, santuário e esperança adventista.',
  },
  {
    id: 'historia-biblica',
    label: 'História Bíblica & Arqueologia',
    description: 'Contexto histórico, geográfico e arqueológico das Escrituras.',
  },
  {
    id: 'devocional',
    label: 'Devocional & Espiritualidade',
    description: 'Reflexões curtas para oração, meditação e comunhão diária.',
  },
  {
    id: 'apologetica',
    label: 'Apologética & Cosmovisão',
    description: 'Diálogo entre fé bíblica, ciência, cultura e sociedade.',
  },
];

const PILLAR_LABEL_MAP = new Map<string, string>(
  ARTICLE_PILLARS.map((pillar) => [pillar.id, pillar.label]),
);

export type AllowedRichTag =
  | 'p'
  | 'br'
  | 'hr'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'blockquote'
  | 'ul'
  | 'ol'
  | 'li'
  | 'strong'
  | 'b'
  | 'em'
  | 'i'
  | 'u'
  | 's'
  | 'code'
  | 'pre'
  | 'span'
  | 'div'
  | 'a'
  | 'img'
  | 'sup'
  | 'sub'
  | 'mark'
  | 'figure'
  | 'figcaption'
  | 'table'
  | 'thead'
  | 'tbody'
  | 'tr'
  | 'th'
  | 'td';

export interface SafeElementAttrs {
  readonly href?: string;
  readonly src?: string;
  readonly alt?: string;
  readonly title?: string;
  readonly lang?: string;
  readonly dir?: 'ltr' | 'rtl' | 'auto';
  readonly target?: '_blank';
  readonly rel?: string;
  readonly className?: string;
  readonly width?: string;
  readonly height?: string;
}

export type RichTextNode =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'bible-ref'; readonly text: string; readonly reference: BibleReference }
  | {
      readonly kind: 'element';
      readonly tag: AllowedRichTag;
      readonly attrs: SafeElementAttrs;
      readonly children: RichTextNode[];
    };

const ALLOWED_TAGS = new Set<string>([
  'p',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'ul',
  'ol',
  'li',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'code',
  'pre',
  'span',
  'div',
  'a',
  'img',
  'sup',
  'sub',
  'mark',
  'figure',
  'figcaption',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
]);

const VOID_TAGS = new Set<string>(['br', 'hr', 'img']);
const DROP_WITH_CONTENT_TAGS = new Set<string>([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template',
  'form',
  'input',
  'textarea',
  'button',
  'select',
]);
const SKIP_BIBLE_DETECTION_TAGS = new Set<string>(['a', 'code', 'pre']);
const MAX_NESTING_DEPTH = 24;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00A0',
  ndash: '–',
  mdash: '—',
  laquo: '«',
  raquo: '»',
  hellip: '…',
};

export function getPillarLabel(pillar: string | null | undefined): string {
  if (!pillar) {
    return 'Artigo';
  }
  const normalized = pillar.trim();
  if (!normalized) {
    return 'Artigo';
  }
  return PILLAR_LABEL_MAP.get(normalized) ?? normalized;
}

export function formatArticleDate(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return '';
  }
  const trimmed = isoDate.trim();
  if (!trimmed) {
    return '';
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

export function calculateReadingTimeMinutes(
  content: string | null | undefined,
  explicitMinutes?: number | null,
): number {
  if (
    typeof explicitMinutes === 'number' &&
    Number.isFinite(explicitMinutes) &&
    explicitMinutes >= 1
  ) {
    return Math.round(explicitMinutes);
  }

  const plain = sanitizeRichTextToPlainText(content ?? '');
  if (!plain) {
    return 1;
  }

  const words = plain.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (full, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const codePoint = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : full;
    }
    if (entity.startsWith('#')) {
      const codePoint = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : full;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? full;
  });
}

function sanitizeUrl(raw: string | undefined, allowAnchorHash: boolean): string | undefined {
  if (!raw) {
    return undefined;
  }

  // Strip control characters and whitespace obfuscation before checking scheme.
  let cleaned = '';
  for (const ch of raw.trim()) {
    const code = ch.charCodeAt(0);
    if (code > 31 && code !== 127) {
      cleaned += ch;
    }
  }
  if (!cleaned) {
    return undefined;
  }

  if (allowAnchorHash && cleaned.startsWith('#')) {
    return cleaned;
  }
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) {
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function sanitizeImageSrc(raw: string | undefined): string | undefined {
  const safeUrl = sanitizeUrl(raw, false);
  if (!safeUrl) {
    return undefined;
  }

  const driveId = extractGoogleDriveFileId(safeUrl);
  return driveId ? `https://lh3.googleusercontent.com/d/${driveId}` : safeUrl;
}

function parseAttributes(rawAttrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrPattern = /([a-zA-Z][a-zA-Z0-9:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;

  while ((match = attrPattern.exec(rawAttrString)) !== null) { // nosec: RegExp.exec, não é child_process
    const name = match[1]?.toLowerCase();
    if (!name || name.startsWith('on')) {
      continue;
    }
    const rawValue = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[name] = decodeHtmlEntities(rawValue);
  }

  return attrs;
}

function buildSafeAttrs(tag: AllowedRichTag, rawAttrs: Record<string, string>): SafeElementAttrs {
  const dirValue = rawAttrs['dir']?.toLowerCase();
  const safeDir =
    dirValue === 'ltr' || dirValue === 'rtl' || dirValue === 'auto' ? dirValue : undefined;
  const safeLang =
    rawAttrs['lang'] && /^[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*$/.test(rawAttrs['lang'].trim())
      ? rawAttrs['lang'].trim()
      : undefined;
  const safeClass = rawAttrs['class']
    ?.replace(/[^a-zA-Z0-9 _-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const safeTitle = rawAttrs['title']?.trim() || undefined;

  if (tag === 'a') {
    const href = sanitizeUrl(rawAttrs['href'], true);
    const target = rawAttrs['target'] === '_blank' ? '_blank' : undefined;
    const isExternal = Boolean(href && (href.startsWith('http://') || href.startsWith('https://')));
    return {
      href,
      target,
      rel: target === '_blank' || isExternal ? 'noopener noreferrer' : undefined,
      title: safeTitle,
      lang: safeLang,
      dir: safeDir,
      className: safeClass || undefined,
    };
  }

  if (tag === 'img') {
    return {
      src: sanitizeImageSrc(rawAttrs['src']),
      alt: rawAttrs['alt']?.trim() ?? '',
      title: safeTitle,
      className: safeClass || undefined,
      width: /^\d{1,5}$/.test(rawAttrs['width']?.trim() ?? '') ? rawAttrs['width']?.trim() : undefined,
      height: /^\d{1,5}$/.test(rawAttrs['height']?.trim() ?? '') ? rawAttrs['height']?.trim() : undefined,
    };
  }

  return {
    title: safeTitle,
    lang: safeLang,
    dir: safeDir,
    className: safeClass || undefined,
  };
}

function appendTextNodes(
  target: RichTextNode[],
  rawText: string,
  detectBibleRefs: boolean,
): void {
  const decoded = decodeHtmlEntities(rawText);
  if (!decoded) {
    return;
  }

  if (!detectBibleRefs) {
    target.push({ kind: 'text', text: decoded });
    return;
  }

  const segments = splitTextWithBibleReferences(decoded);
  if (segments.length === 0) {
    target.push({ kind: 'text', text: decoded });
    return;
  }

  for (const segment of segments) {
    if (segment.type === 'reference' && segment.reference) {
      target.push({
        kind: 'bible-ref',
        text: segment.text,
        reference: segment.reference,
      });
    } else {
      target.push({ kind: 'text', text: segment.text });
    }
  }
}

interface StackFrame {
  readonly tag: string;
  readonly allowedTag: AllowedRichTag | null;
  readonly children: RichTextNode[];
  readonly attrs: SafeElementAttrs;
}

export function parseSafeRichText(rawInput: string | null | undefined): RichTextNode[] {
  const input = (rawInput ?? '').trim();
  if (!input) {
    return [];
  }

  if (!/<[a-zA-Z!/]/.test(input)) {
    return input
      .split(/\n{2,}/)
      .map((chunk) => chunk.trim())
      .filter(Boolean)
      .map((paragraph) => {
        const children: RichTextNode[] = [];
        appendTextNodes(children, paragraph, true);
        return {
          kind: 'element' as const,
          tag: 'p' as const,
          attrs: {},
          children,
        };
      });
  }

  const rootChildren: RichTextNode[] = [];
  const stack: StackFrame[] = [];
  let droppedTagDepth: string | null = null;
  let cursor = 0;

  const currentChildren = (): RichTextNode[] =>
    stack.length > 0 ? stack[stack.length - 1]!.children : rootChildren;

  const isInsideSkipTag = (): boolean =>
    stack.some((frame) => SKIP_BIBLE_DETECTION_TAGS.has(frame.tag));

  const tagPattern = /<!--[\s\S]*?-->|<(\/?)\s*([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
  let match: RegExpExecArray | null;

  while ((match = tagPattern.exec(input)) !== null) { // nosec: RegExp.exec, não é child_process
    if (match.index > cursor && !droppedTagDepth) {
      const slice = input.slice(cursor, match.index);
      if (stack.length > 0 || /\S/.test(slice)) {
        appendTextNodes(currentChildren(), slice, !isInsideSkipTag());
      }
    }
    cursor = match.index + match[0].length;

    // Skip HTML comments completely.
    if (match[0].startsWith('<!--')) {
      continue;
    }

    const isClosing = match[1] === '/';
    const tagName = match[2]!.toLowerCase();
    const rawAttrString = match[3] ?? '';
    const isSelfClosing = rawAttrString.trimEnd().endsWith('/') || VOID_TAGS.has(tagName);

    if (droppedTagDepth) {
      if (isClosing && tagName === droppedTagDepth) {
        droppedTagDepth = null;
      }
      continue;
    }

    if (!isClosing && DROP_WITH_CONTENT_TAGS.has(tagName)) {
      if (!isSelfClosing) {
        droppedTagDepth = tagName;
      }
      continue;
    }

    if (isClosing) {
      for (let idx = stack.length - 1; idx >= 0; idx--) {
        if (stack[idx]!.tag === tagName) {
          while (stack.length > idx) {
            const popped = stack.pop()!;
            const parent = currentChildren();
            if (popped.allowedTag) {
              parent.push({
                kind: 'element',
                tag: popped.allowedTag,
                attrs: popped.attrs,
                children: popped.children,
              });
            } else {
              parent.push(...popped.children);
            }
          }
          break;
        }
      }
      continue;
    }

    const allowedTag = ALLOWED_TAGS.has(tagName) ? (tagName as AllowedRichTag) : null;
    const attrs = allowedTag ? buildSafeAttrs(allowedTag, parseAttributes(rawAttrString)) : {};

    if (allowedTag === 'img' && !attrs.src) {
      continue;
    }

    if (isSelfClosing) {
      if (allowedTag) {
        currentChildren().push({
          kind: 'element',
          tag: allowedTag,
          attrs,
          children: [],
        });
      }
      continue;
    }

    if (stack.length < MAX_NESTING_DEPTH) {
      stack.push({
        tag: tagName,
        allowedTag,
        attrs,
        children: [],
      });
    }
  }

  if (cursor < input.length && !droppedTagDepth) {
    const tail = input.slice(cursor);
    if (stack.length > 0 || /\S/.test(tail)) {
      appendTextNodes(currentChildren(), tail, !isInsideSkipTag());
    }
  }

  while (stack.length > 0) {
    const popped = stack.pop()!;
    const parent = currentChildren();
    if (popped.allowedTag) {
      parent.push({
        kind: 'element',
        tag: popped.allowedTag,
        attrs: popped.attrs,
        children: popped.children,
      });
    } else {
      parent.push(...popped.children);
    }
  }

  return rootChildren;
}

function collectPlainText(nodes: readonly RichTextNode[], parts: string[]): void {
  for (const node of nodes) {
    if (node.kind === 'text' || node.kind === 'bible-ref') {
      parts.push(node.text);
      continue;
    }
    if (node.tag === 'br') {
      parts.push(' ');
      continue;
    }
    collectPlainText(node.children, parts);
    if (
      node.tag === 'p' ||
      node.tag === 'blockquote' ||
      node.tag === 'li' ||
      node.tag === 'div' ||
      node.tag.startsWith('h')
    ) {
      parts.push(' ');
    }
  }
}

export function sanitizeRichTextToPlainText(rawInput: string | null | undefined): string {
  const nodes = parseSafeRichText(rawInput);
  const parts: string[] = [];
  collectPlainText(nodes, parts);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

const TEAM_AUTHOR_AVATARS: Readonly<Record<string, string>> = {
  'maria izabela': '/assets/team/maria-izabela.jpg',
  'matheus diniz': '/assets/team/matheus-diniz.jpg',
  'neila oliveira': '/assets/team/neila-oliveira.jpg',
  'levi gruber': '/assets/team/levi-gruber.jpg',
  'lucas nobrega': '/assets/team/lucas-nobrega.jpg',
  'lucas nóbrega': '/assets/team/lucas-nobrega.jpg',
  lamed: '/assets/brand/lamed-logo.png',
  'equipe lamed': '/assets/brand/lamed-logo.png',
};

export interface AuthorProfile {
  readonly name: string;
  readonly role: string;
  readonly photoUrl: string | null;
  readonly bio: string;
  readonly verseExcerpt?: string;
  readonly verseRef?: string;
}

const AUTHOR_PROFILES: Readonly<Record<string, AuthorProfile>> = {
  'matheus diniz': {
    name: 'Matheus Diniz',
    role: 'Apresentador & Fundador',
    photoUrl: '/assets/team/matheus-diniz.jpg',
    bio: 'Idealizador do Lamed (@Lamed148). Desde os 15 anos produz estudos bíblicos semanais em vídeo, roteiros para Escola Sabatina Teen e materiais exegéticos gratuitos.',
    verseExcerpt: 'Mas minha vida não vale coisa alguma para mim, a menos que eu a use para terminar a carreira e a missão que o Senhor Jesus me confiou.',
    verseRef: 'Atos 20:24',
  },
  'neila oliveira': {
    name: 'Neila Oliveira',
    role: 'Roteirista e Apresentadora',
    photoUrl: '/assets/team/neila-oliveira.jpg',
    bio: 'Formada em Letras e Mestre em Educação, atua na Casa Publicadora Brasileira (CPB) há mais de 35 anos e prepara roteiros semanais fiéis e relevantes para os jovens.',
    verseExcerpt: 'Porque eu sei os planos que tenho para vocês, diz o Senhor.',
    verseRef: 'Jeremias 29:11',
  },
  'maria izabela': {
    name: 'Maria Izabela',
    role: 'Escritora e Pesquisadora',
    photoUrl: '/assets/team/maria-izabela.jpg',
    bio: 'Com formação em Teologia e cursando Jornalismo, une o rigor da pesquisa bíblica à clareza da comunicação para aprofundar adolescentes e jovens nas Escrituras.',
    verseExcerpt: 'A luz brilha na escuridão, e a escuridão nunca conseguiu apagá-la.',
    verseRef: 'João 1:5',
  },
  'levi gruber': {
    name: 'Levi Gruber',
    role: 'Diretor de Arte',
    photoUrl: '/assets/team/levi-gruber.jpg',
    bio: 'Designer gráfico por 33 anos na CPB, dedica seu talento à identidade visual, arte gráfica e captação de câmera do Lamed.',
    verseExcerpt: 'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito...',
    verseRef: 'João 3:16',
  },
  'lucas nobrega': {
    name: 'Lucas Nóbrega',
    role: 'Design e Editor de Vídeos',
    photoUrl: '/assets/team/lucas-nobrega.jpg',
    bio: 'Técnico em Produção Multimídia e graduando em Design Gráfico, atua na edição de vídeo e pós-produção para comunicar o evangelho ao público jovem.',
    verseExcerpt: 'O homem sábio é forte, e o homem de conhecimento consolida a força.',
    verseRef: 'Provérbios 24:5',
  },
};

export function getAuthorProfile(name: string | null | undefined): AuthorProfile {
  const clean = (name ?? '').trim() || 'Equipe Lamed';
  const found = AUTHOR_PROFILES[clean.toLowerCase()];
  if (found) {
    return found;
  }
  return {
    name: clean,
    role: 'Colaborador Editorial Lamed',
    photoUrl: getAuthorAvatar(clean),
    bio: 'Estudos bíblicos exegéticos e devocionais produzidos gratuitamente para adolescentes, jovens e professores da Escola Sabatina.',
  };
}

export function getAuthorAvatar(name: string | null | undefined): string | null {
  if (!name) {
    return null;
  }
  return TEAM_AUTHOR_AVATARS[name.trim().toLowerCase()] ?? null;
}

export function getAuthorInitials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return 'L';
  }
  if (parts.length === 1) {
    return (parts[0] ?? 'L').slice(0, 2).toUpperCase();
  }
  return `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`.toUpperCase();
}

export interface ArticleTocItem {
  readonly id: string;
  readonly text: string;
  readonly level: 2 | 3;
}

export function extractNodePlainText(nodes: readonly RichTextNode[]): string {
  return nodes
    .map((node) => (node.kind === 'element' ? extractNodePlainText(node.children) : node.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export function headingAnchorId(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'secao';
}

export function assignArticleHeadingIds(
  nodes: readonly RichTextNode[],
): ReadonlyMap<RichTextNode, string> {
  const ids = new Map<RichTextNode, string>();
  const seen = new Set<string>();

  const walk = (list: readonly RichTextNode[]): void => {
    for (const node of list) {
      if (node.kind !== 'element') {
        continue;
      }
      if (node.tag === 'h1' || node.tag === 'h2' || node.tag === 'h3') {
        const text = extractNodePlainText(node.children);
        if (text) {
          const baseId = headingAnchorId(text);
          let id = baseId;
          let suffix = 2;
          while (seen.has(id)) {
            id = `${baseId}-${suffix++}`;
          }
          seen.add(id);
          ids.set(node, id);
        }
        continue;
      }
      walk(node.children);
    }
  };

  walk(nodes);
  return ids;
}

export function extractArticleToc(rawInput: string | null | undefined): readonly ArticleTocItem[] {
  const nodes = parseSafeRichText(rawInput);
  const headingIds = assignArticleHeadingIds(nodes);
  const items: ArticleTocItem[] = [];

  const walk = (list: readonly RichTextNode[]): void => {
    for (const node of list) {
      if (node.kind !== 'element') {
        continue;
      }
      if (node.tag === 'h1' || node.tag === 'h2' || node.tag === 'h3') {
        const text = extractNodePlainText(node.children);
        const id = headingIds.get(node);
        if (text && id) {
          items.push({ id, text, level: node.tag === 'h3' ? 3 : 2 });
        }
        continue;
      }
      walk(node.children);
    }
  };

  walk(nodes);
  return items;
}
