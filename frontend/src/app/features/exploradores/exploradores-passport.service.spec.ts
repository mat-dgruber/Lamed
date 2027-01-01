import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  EXPLORADORES_PASSPORT_STORAGE_KEY,
  ExploradoresPassportService,
} from './exploradores-passport.service';

describe('ExploradoresPassportService', () => {
  beforeEach(() => {
    globalThis.localStorage?.clear();
    TestBed.configureTestingModule({});
  });

  it('toggles, counts, persists and resets only the target lesson', () => {
    const service = TestBed.inject(ExploradoresPassportService);
    service.hydrateFromStorage();

    expect(service.completedCount('2027-Q1-L01')).toBe(0);
    expect(service.toggle('2027-Q1-L01', 1)).toBe(true);
    expect(service.toggle('2027-Q1-L01', 3)).toBe(true);
    expect(service.toggle('2027-Q1-L02', 2)).toBe(true);

    expect(service.isCompleted('2027-Q1-L01', 1)).toBe(true);
    expect(service.completedCount('2027-Q1-L01')).toBe(2);
    expect(service.toggle('2027-Q1-L01', 1)).toBe(false);
    expect(service.completedCount('2027-Q1-L01')).toBe(1);

    service.resetLesson('2027-Q1-L01');
    expect(service.completedCount('2027-Q1-L01')).toBe(0);
    expect(service.completedCount('2027-Q1-L02')).toBe(1);

    const saved = JSON.parse(
      globalThis.localStorage.getItem(EXPLORADORES_PASSPORT_STORAGE_KEY) ?? '{}',
    );
    expect(saved.completedStages['2027-Q1-L02']).toEqual([2]);
  });

  it('handles corrupted localStorage JSON gracefully without throwing', () => {
    globalThis.localStorage.setItem(EXPLORADORES_PASSPORT_STORAGE_KEY, '{not-json');
    const service = TestBed.inject(ExploradoresPassportService);
    expect(() => service.hydrateFromStorage()).not.toThrow();
    expect(service.completedCount('2027-Q1-L01')).toBe(0);
  });
});
