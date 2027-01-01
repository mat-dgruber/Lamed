import {
  EXPLORADORES_2027_Q1_LESSONS,
  type ExploradoresQuarterLesson,
} from './exploradores-quarter.data';

/** Data-base canônica (sábado) de 2027-Q1-L01 (decisão 1a). */
export const EXPLORADORES_2027_Q1_START_DATE = '2026-12-26';
export const EXPLORADORES_TIMEZONE = 'America/Sao_Paulo';

export interface TodayExpedition {
  /** Data local em formato YYYY-MM-DD (America/Sao_Paulo). */
  readonly isoDate: string;
  /** Dia da semana no ciclo da Escola Sabatina: Sáb=1 .. Sex=7. */
  readonly stageOrder: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** Lição ativa do trimestre (L01 antes do início; L13 após o término). */
  readonly lesson: ExploradoresQuarterLesson;
}

const WEEKDAY_TO_STAGE: Readonly<Record<string, 1 | 2 | 3 | 4 | 5 | 6 | 7>> = {
  Sat: 1,
  Sun: 2,
  Mon: 3,
  Tue: 4,
  Wed: 5,
  Thu: 6,
  Fri: 7,
};

const MS_PER_DAY = 86_400_000;

function parseIsoUtcMidnight(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

/**
 * Converte um instante Date para (isoDate, stageOrder) no fuso fixo America/Sao_Paulo,
 * garantindo consistência independente do fuso do servidor ou navegador.
 */
export function resolveTodayExpedition(
  now: Date = new Date(),
  startDateIso: string = EXPLORADORES_2027_Q1_START_DATE,
  lessons: readonly ExploradoresQuarterLesson[] = EXPLORADORES_2027_Q1_LESSONS,
): TodayExpedition {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: EXPLORADORES_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(now);

  const lookup = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const year = lookup('year');
  const month = lookup('month');
  const day = lookup('day');
  const weekday = lookup('weekday');

  const isoDate = `${year}-${month}-${day}`;
  const stageOrder = WEEKDAY_TO_STAGE[weekday] ?? 1;

  const diffDays = Math.floor(
    (parseIsoUtcMidnight(isoDate) - parseIsoUtcMidnight(startDateIso)) / MS_PER_DAY,
  );
  const rawIndex = Math.floor(diffDays / 7);
  const clampedIndex = Math.min(Math.max(rawIndex, 0), Math.max(lessons.length - 1, 0));

  return {
    isoDate,
    stageOrder,
    lesson: lessons[clampedIndex] ?? lessons[0],
  };
}
