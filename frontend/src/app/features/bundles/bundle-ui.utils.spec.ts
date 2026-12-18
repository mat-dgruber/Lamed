import { describe, expect, it } from 'vitest';
import {
  formatBundleDate,
  formatBundleEyebrow,
  getResourceTypeLabel,
  OTHER_RESOURCE_KEY,
  resolveAudioSource,
  resolveBundleThumbnail,
  resolveResourceTypeKey,
  splitTextWithLinks,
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

  it('maps known resource types to themselves and everything else to Outros', () => {
    expect(resolveResourceTypeKey('pdf')).toBe('pdf');
    expect(resolveResourceTypeKey('mapa_mental')).toBe('mapa_mental');
    expect(resolveResourceTypeKey('kit_extra')).toBe(OTHER_RESOURCE_KEY);
    expect(resolveResourceTypeKey('')).toBe(OTHER_RESOURCE_KEY);
    expect(resolveResourceTypeKey(null)).toBe(OTHER_RESOURCE_KEY);
    expect(resolveResourceTypeKey(undefined)).toBe(OTHER_RESOURCE_KEY);
  });

  it('resolves bundle thumbnails with Drive pipe or YouTube fallback', () => {
    expect(resolveBundleThumbnail(null, 'dQw4w9WgXcQ')).toBe(
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
    );
    expect(resolveBundleThumbnail(null, null)).toBe('');
  });

  it('returns a single text segment when the text has no URL', () => {
    expect(splitTextWithLinks('Veja mais.')).toEqual([{ type: 'text', text: 'Veja mais.' }]);
  });

  it('returns no segments for empty text', () => {
    expect(splitTextWithLinks('')).toEqual([]);
  });

  it('turns one URL into a link labelled with its domain and keeps trailing punctuation as text', () => {
    expect(splitTextWithLinks('Leia https://lamed148.com.br/artigo.')).toEqual([
      { type: 'text', text: 'Leia ' },
      { type: 'link', href: 'https://lamed148.com.br/artigo', label: 'lamed148.com.br' },
      { type: 'text', text: '.' },
    ]);
  });

  it('handles a URL inside parentheses and a second URL, dropping the www prefix from labels', () => {
    expect(
      splitTextWithLinks('Veja (https://www.youtube.com/watch?v=abc) e https://drive.google.com/x'),
    ).toEqual([
      { type: 'text', text: 'Veja (' },
      { type: 'link', href: 'https://www.youtube.com/watch?v=abc', label: 'youtube.com' },
      { type: 'text', text: ') e ' },
      { type: 'link', href: 'https://drive.google.com/x', label: 'drive.google.com' },
    ]);
  });

  it('keeps every character of the original text when segments are joined back', () => {
    const input = 'a https://x.com/y, b https://z.org.';
    const joined = splitTextWithLinks(input)
      .map((segment) => (segment.type === 'link' ? segment.href : segment.text))
      .join('');
    expect(joined).toBe(input);
  });

  it('turns Drive share links of audio into the direct download URL and keeps other URLs', () => {
    expect(resolveAudioSource('https://drive.google.com/open?id=1AudioId_9')).toBe(
      'https://drive.google.com/uc?export=download&id=1AudioId_9',
    );
    expect(resolveAudioSource('https://drive.google.com/file/d/1AudioId_9/view?usp=sharing')).toBe(
      'https://drive.google.com/uc?export=download&id=1AudioId_9',
    );
    expect(resolveAudioSource('https://cdn.example.com/podcast.mp3')).toBe(
      'https://cdn.example.com/podcast.mp3',
    );
  });
});
