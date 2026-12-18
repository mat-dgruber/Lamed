import { describe, expect, it } from 'vitest';
import {
  detectBibleReferences,
  parseBibleReference,
  splitTextWithBibleReferences,
} from './bible-reference.utils';

describe('bible-reference.utils', () => {
  describe('parseBibleReference', () => {
    it('parses standard single-verse and range references in PT-BR', () => {
      expect(parseBibleReference('João 3:16')).toEqual({
        raw: 'João 3:16',
        book: 'João',
        chapter: 3,
        verseStart: 16,
        verseEnd: null,
      });

      expect(parseBibleReference('Marcos 5:1-20')).toEqual({
        raw: 'Marcos 5:1-20',
        book: 'Marcos',
        chapter: 5,
        verseStart: 1,
        verseEnd: 20,
      });
    });

    it('parses numbered books and PT-BR abbreviations', () => {
      expect(parseBibleReference('1 Coríntios 13:4')).toEqual({
        raw: '1 Coríntios 13:4',
        book: '1 Coríntios',
        chapter: 13,
        verseStart: 4,
        verseEnd: null,
      });

      expect(parseBibleReference('Gn 1:1')).toEqual({
        raw: 'Gn 1:1',
        book: 'Gênesis',
        chapter: 1,
        verseStart: 1,
        verseEnd: null,
      });

      expect(parseBibleReference('Ap 12:17')).toEqual({
        raw: 'Ap 12:17',
        book: 'Apocalipse',
        chapter: 12,
        verseStart: 17,
        verseEnd: null,
      });

      expect(parseBibleReference('2Tm 3:16–17')).toEqual({
        raw: '2Tm 3:16–17',
        book: '2 Timóteo',
        chapter: 3,
        verseStart: 16,
        verseEnd: 17,
      });
    });

    it('distinguishes Jó from João/Jo abbreviation', () => {
      expect(parseBibleReference('Jó 19:25')?.book).toBe('Jó');
      expect(parseBibleReference('Jo 1:1')?.book).toBe('João');
      expect(parseBibleReference('1 João 4:8')?.book).toBe('1 João');
    });

    it('returns null for invalid references or inverted verse ranges', () => {
      expect(parseBibleReference('')).toBeNull();
      expect(parseBibleReference('Livro Inexistente 1:1')).toBeNull();
      expect(parseBibleReference('João 0:1')).toBeNull();
      expect(parseBibleReference('Marcos 5:20-1')).toBeNull();
    });
  });

  describe('detectBibleReferences & splitTextWithBibleReferences', () => {
    it('detects multiple references in prose without false positives inside words', () => {
      const text =
        'Veja João 3:16 e compare com Marcos 5:1-20, 1 Coríntios 13:4, Gn 1:1 e Ap 12:17.';
      const refs = detectBibleReferences(text);

      expect(refs).toHaveLength(5);
      expect(refs.map((r) => r.raw)).toEqual([
        'João 3:16',
        'Marcos 5:1-20',
        '1 Coríntios 13:4',
        'Gn 1:1',
        'Ap 12:17',
      ]);
    });

    it('does not match partial words or standalone numbers', () => {
      expect(detectBibleReferences('Horário do beijo 3:16 às 23:16')).toEqual([]);
    });

    it('splits text into plain text and reference segments safely without HTML injection', () => {
      const segments = splitTextWithBibleReferences('Leia <script>Gn 1:1</script> hoje.');
      expect(segments).toEqual([
        { type: 'text', text: 'Leia <script>' },
        {
          type: 'reference',
          text: 'Gn 1:1',
          reference: {
            raw: 'Gn 1:1',
            book: 'Gênesis',
            chapter: 1,
            verseStart: 1,
            verseEnd: null,
          },
        },
        { type: 'text', text: '</script> hoje.' },
      ]);

      expect(splitTextWithBibleReferences('')).toEqual([]);
      expect(detectBibleReferences('')).toEqual([]);
      expect(splitTextWithBibleReferences('Gn 1:1')).toHaveLength(1);
      expect(detectBibleReferences('Marcos 5:20-1')).toEqual([]);
      expect(splitTextWithBibleReferences('Marcos 5:20-1')).toEqual([
        { type: 'text', text: 'Marcos 5:20-1' },
      ]);
    });
  });
});
