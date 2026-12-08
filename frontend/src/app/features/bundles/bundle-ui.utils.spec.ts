import { describe, expect, it } from 'vitest';
import {
  formatBundleDate,
  formatBundleEyebrow,
  getResourceTypeLabel,
  resolveBundleThumbnail,
} from './bundle-ui.utils';

describe('bundle-ui.utils', () => {
  it('formats resource labels and dates including invalid/empty edge cases', () => {
    expect(getResourceTypeLabel('slides')).toBe('Slides');
    expect(getResourceTypeLabel('custom_type')).toBe('CUSTOM TYPE');

    expect(formatBundleDate('')).toBe('');
    expect(formatBundleDate('invalid-date')).toBe('');
    expect(formatBundleDate('2026-12-05T10:00:00Z')).toContain('2026');
  });

  it('formats eyebrow from lesson_key or year/quarter/week fallback', () => {
    expect(
      formatBundleEyebrow({
        lesson_key: '2026-Q4-L10',
        year: 2026,
        quarter: 4,
        week_number: 10,
      }),
    ).toBe('2026-Q4-L10');

    expect(
      formatBundleEyebrow({
        lesson_key: null,
        year: 2026,
        quarter: 2,
        week_number: 4,
      }),
    ).toBe('2026 • 2º Tri • Semana 04');

    expect(
      formatBundleEyebrow({
        lesson_key: null,
        year: null,
        quarter: null,
        week_number: null,
      }),
    ).toBe('Kit da Aula');
  });

  it('resolves bundle thumbnails with Drive pipe or YouTube fallback', () => {
    expect(resolveBundleThumbnail(null, 'dQw4w9WgXcQ')).toBe(
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
    );
    expect(resolveBundleThumbnail(null, null)).toBe('');
  });
});
