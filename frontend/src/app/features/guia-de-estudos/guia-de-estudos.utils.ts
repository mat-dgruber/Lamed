import { HttpErrorResponse } from '@angular/common/http';
import type { JsonLdPayload } from '../../core/seo/seo.service';
import type {
  BibleBookInfo,
  BibleChapterResponse,
  BibleVerseResponse,
  StudyTrailItem,
  StudyTrailsResponse,
} from '../../core/services/bible.service';

export interface NormalizedBibleBook {
  readonly order: number;
  readonly name: string;
  readonly abbr: string;
  readonly chapters: number;
  readonly testament: 'AT' | 'NT';
}

export interface NormalizedBibleVerse {
  readonly number: number;
  readonly text: string;
}

export interface NormalizedBiblePassage {
  readonly book: string;
  readonly abbrev: string;
  readonly chapter: number;
  readonly verseLabel: string | null;
  readonly reference: string;
  readonly version: string;
  readonly verses: readonly NormalizedBibleVerse[];
}

export interface NormalizedStudyTrailArticle {
  readonly id: string;
  readonly title: string;
  readonly slug: string | null;
  readonly pillar: string;
  readonly books: readonly string[];
  readonly lessonKey: string | null;
  readonly bundleId: string | null;
  readonly readingTimeMinutes: number;
}

export interface NormalizedStudyTrail {
  readonly id: string;
  readonly seriesId: string | null;
  readonly title: string;
  readonly description: string | null;
  readonly pillar: string | null;
  readonly books: readonly string[];
  readonly lessonKeys: readonly string[];
  readonly articleCount: number;
  readonly totalReadingMinutes: number;
  readonly articles: readonly NormalizedStudyTrailArticle[];
}

export interface NormalizedStudyTrailsResult {
  readonly trails: readonly NormalizedStudyTrail[];
  readonly availablePillars: readonly string[];
  readonly availableBooks: readonly string[];
}

export interface ExtractedError {
  readonly code: number | string;
  readonly detail: string;
}

interface RawBookLike extends Partial<BibleBookInfo> {
  readonly order?: number;
  readonly abbrev?: string;
  readonly chapter_count?: number;
}

interface RawVerseLike {
  readonly number?: number;
  readonly verse?: number;
  readonly text?: string;
}

interface RawChapterLike extends Partial<Omit<BibleChapterResponse, 'verses'>> {
  readonly abbrev?: string;
  readonly reference?: string;
  readonly verses?: readonly RawVerseLike[];
}

interface RawVerseResponseLike extends Partial<Omit<BibleVerseResponse, 'verse'>> {
  readonly abbrev?: string;
  readonly verse?: number | string;
  readonly reference?: string;
  readonly verses?: readonly RawVerseLike[];
}

interface RawTrailArticleLike {
  readonly id?: string;
  readonly title?: string;
  readonly slug?: string | null;
  readonly pillar?: string | null;
  readonly books?: readonly string[];
  readonly lesson_key?: string | null;
  readonly bundle_id?: string | null;
  readonly reading_time_minutes?: number | null;
}

interface RawStudyTrailLike extends Partial<StudyTrailItem> {
  readonly series_id?: string | null;
  readonly article_count?: number;
  readonly total_reading_minutes?: number;
  readonly articles?: readonly RawTrailArticleLike[];
}

interface RawStudyTrailsResponseLike extends Partial<StudyTrailsResponse> {
  readonly trails?: readonly RawStudyTrailLike[];
  readonly available_pillars?: readonly string[];
  readonly available_books?: readonly string[];
}

const SITE_ORIGIN = 'https://lamed148.com.br';

const PILLAR_LABELS: Record<string, string> = {
  exegese: 'Exegese',
  'escola-sabatina': 'Escola Sabatina',
  teologia: 'Teologia',
  'vida-crista': 'Vida Cristã',
};

export function stripAccents(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatPillarLabel(pillar: string | null | undefined): string {
  const cleaned = pillar?.trim() ?? '';
  if (!cleaned) {
    return 'Trilha Bíblica';
  }
  const key = cleaned.toLowerCase();
  if (PILLAR_LABELS[key]) {
    return PILLAR_LABELS[key];
  }
  return cleaned
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function normalizeBibleBooks(rawResponse: unknown): NormalizedBibleBook[] {
  const container = rawResponse as { books?: readonly RawBookLike[] } | null | undefined;
  const list = Array.isArray(container?.books) ? container.books : [];

  return list
    .map((item, idx): NormalizedBibleBook | null => {
      const name = typeof item?.name === 'string' ? item.name.trim() : '';
      if (!name) {
        return null;
      }
      const abbr = (item.abbr ?? item.abbrev ?? name.slice(0, 2)).trim();
      const rawChapters = item.chapters ?? item.chapter_count ?? 1;
      const chapters = Number.isFinite(rawChapters) && rawChapters > 0 ? Math.floor(rawChapters) : 1;
      const order = typeof item.order === 'number' && item.order > 0 ? item.order : idx + 1;
      const testament: 'AT' | 'NT' =
        item.testament === 'NT' || (item.testament !== 'AT' && order >= 40) ? 'NT' : 'AT';

      return { order, name, abbr, chapters, testament };
    })
    .filter((book): book is NormalizedBibleBook => book !== null)
    .sort((a, b) => a.order - b.order);
}

export function normalizeChapterPassage(rawResponse: unknown): NormalizedBiblePassage {
  const raw = (rawResponse ?? {}) as RawChapterLike;
  const book = typeof raw.book === 'string' && raw.book.trim() ? raw.book.trim() : 'Bíblia';
  const abbrev = typeof raw.abbrev === 'string' && raw.abbrev.trim() ? raw.abbrev.trim() : book;
  const chapter = typeof raw.chapter === 'number' && raw.chapter > 0 ? raw.chapter : 1;
  const version =
    typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : 'blivre';
  const reference =
    typeof raw.reference === 'string' && raw.reference.trim()
      ? raw.reference.trim()
      : `${book} ${chapter}`;

  const verses = (Array.isArray(raw.verses) ? raw.verses : [])
    .map((v, idx): NormalizedBibleVerse | null => {
      const text = typeof v?.text === 'string' ? v.text.trim() : '';
      if (!text) {
        return null;
      }
      const num = v.number ?? v.verse ?? idx + 1;
      return {
        number: Number.isFinite(num) && num > 0 ? num : idx + 1,
        text,
      };
    })
    .filter((v): v is NormalizedBibleVerse => v !== null);

  return {
    book,
    abbrev,
    chapter,
    verseLabel: null,
    reference,
    version,
    verses,
  };
}

export function normalizeVersePassage(rawResponse: unknown): NormalizedBiblePassage {
  const raw = (rawResponse ?? {}) as RawVerseResponseLike;
  const book = typeof raw.book === 'string' && raw.book.trim() ? raw.book.trim() : 'Bíblia';
  const abbrev = typeof raw.abbrev === 'string' && raw.abbrev.trim() ? raw.abbrev.trim() : book;
  const chapter = typeof raw.chapter === 'number' && raw.chapter > 0 ? raw.chapter : 1;
  const version =
    typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : 'blivre';

  const rawVerseLabel =
    raw.verse !== undefined && raw.verse !== null ? String(raw.verse).trim() : '';

  let verses: NormalizedBibleVerse[] = [];
  if (Array.isArray(raw.verses) && raw.verses.length > 0) {
    verses = raw.verses
      .map((v, idx): NormalizedBibleVerse | null => {
        const text = typeof v?.text === 'string' ? v.text.trim() : '';
        if (!text) {
          return null;
        }
        const num = v.number ?? v.verse ?? idx + 1;
        return { number: Number.isFinite(num) && num > 0 ? num : idx + 1, text };
      })
      .filter((v): v is NormalizedBibleVerse => v !== null);
  } else if (typeof raw.text === 'string' && raw.text.trim()) {
    const parsedNum = Number.parseInt(rawVerseLabel, 10);
    verses = [
      {
        number: Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : 1,
        text: raw.text.trim(),
      },
    ];
  }

  const resolvedVerseLabel =
    rawVerseLabel || (verses.length === 1 ? String(verses[0].number) : null);
  const fallbackReference = resolvedVerseLabel
    ? `${book} ${chapter}:${resolvedVerseLabel}`
    : `${book} ${chapter}`;
  const reference =
    typeof raw.reference === 'string' && raw.reference.trim()
      ? raw.reference.trim()
      : fallbackReference;

  return {
    book,
    abbrev,
    chapter,
    verseLabel: resolvedVerseLabel,
    reference,
    version,
    verses,
  };
}

export function normalizeStudyTrails(rawResponse: unknown): NormalizedStudyTrailsResult {
  const raw = (rawResponse ?? {}) as RawStudyTrailsResponseLike;
  const rawList = Array.isArray(raw.trails)
    ? raw.trails
    : Array.isArray(raw.items)
      ? raw.items
      : [];

  const trails: NormalizedStudyTrail[] = rawList
    .map((item): NormalizedStudyTrail | null => {
      const id = typeof item?.id === 'string' ? item.id.trim() : '';
      const title = typeof item?.title === 'string' ? item.title.trim() : '';
      if (!id || !title) {
        return null;
      }

      const rawArticles: readonly RawTrailArticleLike[] = Array.isArray(item.articles)
        ? item.articles
        : [];
      const articles: NormalizedStudyTrailArticle[] = rawArticles
        .map((art: RawTrailArticleLike): NormalizedStudyTrailArticle | null => {
          const artId = typeof art?.id === 'string' ? art.id.trim() : '';
          const artTitle = typeof art?.title === 'string' ? art.title.trim() : '';
          if (!artId || !artTitle) {
            return null;
          }
          return {
            id: artId,
            title: artTitle,
            slug: typeof art.slug === 'string' && art.slug.trim() ? art.slug.trim() : null,
            pillar: typeof art.pillar === 'string' ? art.pillar.trim() : '',
            books: Array.isArray(art.books) ? art.books.filter(Boolean) : [],
            lessonKey:
              typeof art.lesson_key === 'string' && art.lesson_key.trim()
                ? art.lesson_key.trim()
                : null,
            bundleId:
              typeof art.bundle_id === 'string' && art.bundle_id.trim()
                ? art.bundle_id.trim()
                : null,
            readingTimeMinutes:
              typeof art.reading_time_minutes === 'number' && art.reading_time_minutes > 0
                ? art.reading_time_minutes
                : 5,
          };
        })
        .filter((a): a is NormalizedStudyTrailArticle => a !== null);

      const articleCount =
        typeof item.article_count === 'number'
          ? item.article_count
          : typeof item.articles_count === 'number'
            ? item.articles_count
            : articles.length;

      const totalReadingMinutes =
        typeof item.total_reading_minutes === 'number'
          ? item.total_reading_minutes
          : articles.reduce((acc, art) => acc + art.readingTimeMinutes, 0);

      return {
        id,
        seriesId:
          typeof item.series_id === 'string' && item.series_id.trim()
            ? item.series_id.trim()
            : null,
        title,
        description:
          typeof item.description === 'string' && item.description.trim()
            ? item.description.trim()
            : null,
        pillar:
          typeof item.pillar === 'string' && item.pillar.trim() ? item.pillar.trim() : null,
        books: Array.isArray(item.books) ? item.books.filter(Boolean) : [],
        lessonKeys: Array.isArray(item.lesson_keys) ? item.lesson_keys.filter(Boolean) : [],
        articleCount,
        totalReadingMinutes,
        articles,
      };
    })
    .filter((t): t is NormalizedStudyTrail => t !== null);

  const availablePillars = Array.isArray(raw.available_pillars)
    ? raw.available_pillars.filter(Boolean)
    : Array.from(new Set(trails.map((t) => t.pillar).filter((p): p is string => Boolean(p))));

  const availableBooks = Array.isArray(raw.available_books)
    ? raw.available_books.filter(Boolean)
    : Array.from(new Set(trails.flatMap((t) => t.books)));

  return {
    trails,
    availablePillars,
    availableBooks,
  };
}

export function formatPassageForClipboard(passage: NormalizedBiblePassage): string {
  const versionTag = passage.version.toUpperCase();
  const versesText = passage.verses.map((v) => `${v.number} ${v.text}`).join('\n');
  return `${passage.reference} (${versionTag})\n${versesText}`.trim();
}

export function extractRfc9457Error(err: unknown, fallbackDetail: string): ExtractedError {
  if (err instanceof HttpErrorResponse) {
    const body = err.error as { status?: unknown; detail?: unknown } | null | undefined;
    const statusFromBody =
      typeof body?.status === 'number' || typeof body?.status === 'string' ? body.status : null;
    const code = statusFromBody ?? (err.status || 503);
    const detail =
      typeof body?.detail === 'string' && body.detail.trim()
        ? body.detail.trim()
        : err.status === 0
          ? 'Falha de conexão com o servidor. Verifique sua internet e tente novamente.'
          : fallbackDetail;
    return { code, detail };
  }

  return { code: 500, detail: fallbackDetail };
}

export function buildGuiaJsonLd(trails: readonly NormalizedStudyTrail[]): JsonLdPayload {
  const itemListElement = trails.map((trail, index) => {
    const firstArticle = trail.articles[0];
    const url = firstArticle
      ? `${SITE_ORIGIN}/article/${encodeURIComponent(firstArticle.slug ?? firstArticle.id)}`
      : `${SITE_ORIGIN}/guia-de-estudos#${encodeURIComponent(trail.id)}`;

    return {
      '@type': 'ListItem',
      position: index + 1,
      name: trail.title,
      url,
      item: {
        '@type': 'CreativeWorkSeries',
        name: trail.title,
        description:
          trail.description ??
          `Trilha de estudos ${formatPillarLabel(trail.pillar)} com ${trail.articleCount} artigo(s).`,
        url,
      },
    };
  });

  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Guia de Estudos & Leitor Bíblico — Lamed',
    description:
      'Leitor bíblico integrado em português (BLIVRE) com 66 livros e trilhas de estudo bíblico da Lamed.',
    url: `${SITE_ORIGIN}/guia-de-estudos`,
    inLanguage: 'pt-BR',
    isPartOf: {
      '@type': 'WebSite',
      name: 'Lamed — Estudos Bíblicos',
      url: SITE_ORIGIN,
    },
    mainEntity: {
      '@type': 'ItemList',
      name: 'Trilhas de Estudo Bíblico',
      numberOfItems: itemListElement.length,
      itemListElement,
    },
  };
}
