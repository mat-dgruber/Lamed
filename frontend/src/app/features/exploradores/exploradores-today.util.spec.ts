import { describe, expect, it } from 'vitest';
import {
  EXPLORADORES_2027_Q1_START_DATE,
  resolveTodayExpedition,
} from './exploradores-today.util';

describe('resolveTodayExpedition', () => {
  it('maps Saturday 2026-12-26 (start date) to L01 stage 1 in America/Sao_Paulo', () => {
    const satMorningBrt = new Date('2026-12-26T12:00:00Z'); // 09:00 BRT
    const res = resolveTodayExpedition(satMorningBrt, EXPLORADORES_2027_Q1_START_DATE);
    expect(res.isoDate).toBe('2026-12-26');
    expect(res.stageOrder).toBe(1);
    expect(res.lesson.lessonKey).toBe('2027-Q1-L01');
  });

  it('uses America/Sao_Paulo timezone across UTC midnight boundary', () => {
    // 2026-12-27T01:30:00Z is still 2026-12-26 22:30 BRT (Saturday!)
    const lateSaturdayBrt = new Date('2026-12-27T01:30:00Z');
    const res = resolveTodayExpedition(lateSaturdayBrt, EXPLORADORES_2027_Q1_START_DATE);
    expect(res.isoDate).toBe('2026-12-26');
    expect(res.stageOrder).toBe(1);
    expect(res.lesson.lessonKey).toBe('2027-Q1-L01');
  });

  it('clamps to L01 before quarter start and L13 after quarter end', () => {
    const before = resolveTodayExpedition(new Date('2026-12-01T15:00:00Z'));
    expect(before.lesson.lessonKey).toBe('2027-Q1-L01');

    const after = resolveTodayExpedition(new Date('2027-06-01T15:00:00Z'));
    expect(after.lesson.lessonKey).toBe('2027-Q1-L13');
  });

  it('advances to L02 on the second Saturday and maps Fri to stage 7', () => {
    const secondSat = resolveTodayExpedition(new Date('2027-01-02T15:00:00Z'));
    expect(secondSat.lesson.lessonKey).toBe('2027-Q1-L02');
    expect(secondSat.stageOrder).toBe(1);

    const fri = resolveTodayExpedition(new Date('2027-01-01T15:00:00Z'));
    expect(fri.lesson.lessonKey).toBe('2027-Q1-L01');
    expect(fri.stageOrder).toBe(7);
  });
});
