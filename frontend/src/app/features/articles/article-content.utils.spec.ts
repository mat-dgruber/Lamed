import { describe, expect, it } from 'vitest';
import {
  ARTICLE_PILLARS,
  calculateReadingTimeMinutes,
  formatArticleDate,
  getPillarLabel,
  parseSafeRichText,
  sanitizeRichTextToPlainText,
} from './article-content.utils';

describe('article-content.utils', () => {
  it('exposes the 8 canonical editorial pillars and resolves labels with fallback', () => {
    expect(ARTICLE_PILLARS.map((pillar) => pillar.id)).toEqual([
      'exegese',
      'escola-sabatina',
      'teologia',
      'vida-crista',
      'profecias',
      'historia-biblica',
      'devocional',
      'apologetica',
    ]);
    expect(getPillarLabel('exegese')).toBe('Exegese & Hermenêutica');
    expect(getPillarLabel('escola-sabatina')).toBe('Escola Sabatina');
    expect(getPillarLabel('teologia')).toBe('Teologia & Doutrinas');
    expect(getPillarLabel('vida-crista')).toBe('Vida Cristã');
    expect(getPillarLabel('profecias')).toBe('Profecias & Escatologia');
    expect(getPillarLabel(null)).toBe('Artigo');
    expect(getPillarLabel('custom')).toBe('custom');
  });

  it('calculates reading time from explicit minutes or HTML word count', () => {
    expect(calculateReadingTimeMinutes('<p>Qualquer texto</p>', 7)).toBe(7);
    expect(calculateReadingTimeMinutes('<p>Palavra</p>', null)).toBe(1);

    const fourHundredWords = `<p>${Array.from({ length: 400 }, () => 'estudo').join(' ')}</p>`;
    expect(calculateReadingTimeMinutes(fourHundredWords)).toBe(2);
    expect(calculateReadingTimeMinutes('', 0)).toBe(1);
  });

  it('formats ISO publication dates in pt-BR and handles invalid dates safely', () => {
    expect(formatArticleDate('2026-12-08T10:00:00Z')).toMatch(/2026/);
    expect(formatArticleDate('')).toBe('');
    expect(formatArticleDate('invalid-date')).toBe('invalid-date');
  });

  it('sanitizes dangerous tags, event handlers, and javascript/data URLs without bypassSecurityTrustHtml', () => {
    const dirty = `
      <p onclick="alert(1)">Texto legítimo em <span lang="he" dir="rtl">לָמֶד</span>.</p>
      <script>window.__xss = true;</script>
      <style>body { display: none; }</style>
      <iframe src="https://evil.example/embed"></iframe>
      <p><a href="javascript:alert(1)" target="_blank">Link malicioso</a></p>
      <p><a href="https://lamed148.com.br/artigos" target="_blank">Link seguro</a></p>
      <img src="data:text/html,<script>alert(1)</script>" alt="bad" />
      <img src="https://drive.google.com/file/d/abc123XYZ/view" alt="Capa" />
    `;

    const nodes = parseSafeRichText(dirty);
    const plain = sanitizeRichTextToPlainText(dirty);

    expect(plain).not.toContain('__xss');
    expect(plain).not.toContain('display: none');
    expect(plain).toContain('Texto legítimo');

    const serialized = JSON.stringify(nodes);
    expect(serialized).not.toContain('script');
    expect(serialized).not.toContain('iframe');
    expect(serialized).not.toContain('onclick');
    expect(serialized).not.toContain('javascript:');
    expect(serialized).not.toContain('data:text/html');
    expect(serialized).toContain('"lang":"he"');
    expect(serialized).toContain('"dir":"rtl"');
    expect(serialized).toContain('https://lamed148.com.br/artigos');
    expect(serialized).toContain('https://lh3.googleusercontent.com/d/abc123XYZ');
  });

  it('detects Bible references in prose text nodes while keeping code and anchor text untouched', () => {
    const html = `
      <p>Leia Marcos 5:1-20 e também Daniel 6:10 com atenção.</p>
      <blockquote>Pois o Senhor é bom (Salmos 23:1).</blockquote>
      <p><a href="https://lamed148.com.br">Veja João 3:16</a> e <code>Gn 1:1</code>.</p>
    `;

    const nodes = parseSafeRichText(html);
    const serialized = JSON.stringify(nodes);

    expect(serialized).toContain('"kind":"bible-ref"');
    expect(serialized).toContain('"book":"Marcos"');
    expect(serialized).toContain('"verseStart":1');
    expect(serialized).toContain('"verseEnd":20');
    expect(serialized).toContain('"book":"Daniel"');
    expect(serialized).toContain('"book":"Salmos"');

    // Anchor and code nodes should not wrap their inner text as bible-ref buttons
    const paragraphWithAnchor = nodes[2];
    expect(paragraphWithAnchor?.kind).toBe('element');
    if (paragraphWithAnchor?.kind === 'element') {
      const anchor = paragraphWithAnchor.children.find(
        (child) => child.kind === 'element' && child.tag === 'a',
      );
      expect(anchor?.kind).toBe('element');
      if (anchor?.kind === 'element') {
        expect(anchor.children.every((child) => child.kind === 'text')).toBe(true);
      }

      const code = paragraphWithAnchor.children.find(
        (child) => child.kind === 'element' && child.tag === 'code',
      );
      expect(code?.kind).toBe('element');
      if (code?.kind === 'element') {
        expect(code.children.every((child) => child.kind === 'text')).toBe(true);
      }
    }
  });

  it('wraps plain text paragraphs when no HTML tags are present', () => {
    const nodes = parseSafeRichText('Primeiro parágrafo com João 3:16.\n\nSegundo parágrafo.');
    expect(nodes.length).toBe(2);
    expect(nodes[0]?.kind).toBe('element');
    if (nodes[0]?.kind === 'element') {
      expect(nodes[0].tag).toBe('p');
      expect(nodes[0].children.some((c) => c.kind === 'bible-ref')).toBe(true);
    }
  });
});
