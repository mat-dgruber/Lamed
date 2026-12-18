import type { ArticleSummary } from '../../core/services/article.service';
import type { BundleDetail, BundleSummary } from '../../core/services/bundle.service';

export interface TeamMemberAvatar {
  readonly name: string;
  readonly role: string;
  readonly photoUrl: string;
}

export const TEAM_AVATARS: readonly TeamMemberAvatar[] = [
  { name: 'Matheus Diniz', role: 'Apresentador', photoUrl: '/assets/team/optimized/matheus-diniz-320.webp' },
  {
    name: 'Neila Oliveira',
    role: 'Roteirista e Apresentadora',
    photoUrl: '/assets/team/optimized/neila-oliveira-320.webp',
  },
  {
    name: 'Maria Izabela',
    role: 'Escritora e Pesquisadora',
    photoUrl: '/assets/team/optimized/maria-izabela-320.webp',
  },
  { name: 'Levi Gruber', role: 'Diretor de Arte', photoUrl: '/assets/team/optimized/levi-gruber-320.webp' },
  {
    name: 'Lucas Nóbrega',
    role: 'Design e Editor de Vídeos',
    photoUrl: '/assets/team/optimized/lucas-nobrega-320.webp',
  },
];

const RESOURCE_TYPE_LABELS: Readonly<Record<string, string>> = {
  pdf: 'PDF',
  slides: 'Slides',
  infografico: 'Infográfico',
  audio: 'Áudio',
  video: 'Vídeo',
  mapa_mental: 'Mapa Mental',
  guia: 'Guia',
};

const DATE_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function bundleBadgeLabel(bundle: BundleSummary | BundleDetail): string {
  if (bundle.quarter && bundle.year && bundle.week_number) {
    return `Lição ${bundle.week_number} · ${bundle.quarter}º Trim ${bundle.year}`;
  }
  if (bundle.lesson_key) {
    return `Lição ${bundle.lesson_key}`;
  }
  return 'Kit da Semana';
}

export function bundleResourceLabels(bundle: BundleSummary | BundleDetail): readonly string[] {
  const types = bundle.resource_types ?? [];
  return types.map((type) => RESOURCE_TYPE_LABELS[type] ?? type.toUpperCase());
}

export function articlePrimaryTag(article: ArticleSummary): string {
  return article.tags[0] ?? 'Artigo';
}

export function formatHomeDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return DATE_FORMATTER.format(parsed);
}

export const HOME_COVER_FALLBACK_URL = '/assets/brand/optimized/Fundo_Lamed-1600.webp';
export const HOME_VIDEO_FALLBACK_URL = '/assets/brand/optimized/Fundo_Lamed-800.webp';
export const HOME_ARTICLE_FALLBACK_URL = '/assets/brand/optimized/Fundo_Lamed-800.webp';

// Barra invertida e caracteres de controle são removidos/normalizados pelo navegador
// (ex.: "/\t/host" vira "//host"), então são rejeitados em qualquer posição.
function hasUnsafeUrlChars(url: string): boolean {
  if (url.includes('\\')) {
    return true;
  }
  for (let i = 0; i < url.length; i += 1) {
    const code = url.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function isSafeImageUrl(url: string | null | undefined): url is string {
  if (!url || hasUnsafeUrlChars(url)) {
    return false;
  }
  if (url.startsWith('https://')) {
    return true;
  }
  return url.startsWith('/') && !url.startsWith('//');
}

export function youtubeThumbUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

export function bundleCoverCandidates(bundle: BundleSummary | BundleDetail | null): readonly string[] {
  const candidates: string[] = [];
  const thumb = bundle?.thumbnail_url;
  if (isSafeImageUrl(thumb)) {
    candidates.push(thumb);
  }
  if (bundle?.video_id) {
    candidates.push(youtubeThumbUrl(bundle.video_id));
  }
  candidates.push(HOME_COVER_FALLBACK_URL);
  return candidates;
}

export function articleCoverUrl(article: ArticleSummary | null | undefined): string {
  const cover = article?.cover_image;
  return isSafeImageUrl(cover) ? cover : HOME_ARTICLE_FALLBACK_URL;
}
