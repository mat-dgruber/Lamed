import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { describe, expect, it } from 'vitest';

type Theme = 'light' | 'dark' | 'high-contrast';
type ContrastPair = readonly [fg: string, bg: string, min: number, label: string];

const THEMES: readonly Theme[] = ['light', 'dark', 'high-contrast'];
// jsdom não expõe import.meta.url como file:// — resolve pelo cwd do vitest (raiz do frontend).
const css = readFileSync(resolvePath(process.cwd(), 'src/styles/tokens.css'), 'utf8');

/** Remove blocos @media (forced-colors, prefers-*) para não sobrescrever `:root`. */
function stripMediaBlocks(source: string): string {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const at = source.indexOf('@media', i);
    if (at === -1) {
      out += source.slice(i);
      break;
    }
    out += source.slice(i, at);
    let depth = 0;
    let j = source.indexOf('{', at);
    for (; j < source.length; j++) {
      if (source[j] === '{') depth++;
      else if (source[j] === '}' && --depth === 0) break;
    }
    i = j + 1;
  }
  return out;
}

function declarations(source: string, selector: string): Map<string, string> {
  const map = new Map<string, string>();
  const clean = stripMediaBlocks(source).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const block of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (block[1]!.trim() !== selector) continue;
    for (const d of block[2]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      map.set(d[1]!, d[2]!.trim());
    }
  }
  return map;
}

function themeTokens(theme: Theme): Map<string, string> {
  return new Map([
    ...declarations(css, ':root'),
    ...declarations(css, `:root[data-theme='${theme}']`),
  ]);
}

function exploradoresThemeTokens(theme: Theme): Map<string, string> {
  return new Map([
    ...themeTokens(theme),
    ...declarations(css, "[data-vertical='exploradores']"),
    ...declarations(css, `:root[data-theme='${theme}'] [data-vertical='exploradores']`),
  ]);
}

function resolve(name: string, tokens: Map<string, string>, depth = 0): string {
  const raw = tokens.get(name);
  if (raw === undefined) throw new Error(`Token ${name} não definido`);
  const ref = /^var\((--[\w-]+)(?:\s*,[^)]*)?\)$/.exec(raw); // nosec: RegExp.exec, não é child_process
  if (!ref) return raw;
  if (depth > 8) throw new Error(`Referência circular em ${name}`);
  return resolve(ref[1]!, tokens, depth + 1);
}

function luminance(hex: string): number {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) throw new Error(`Cor não-hex: ${hex}`);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const s = parseInt(h.slice(i, i + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const HERO_PAIRS: readonly ContrastPair[] = [
  ['--text-on-sculpt', '--bg-sculpt', 4.5, 'texto do hero e CTA inverse'],
  ['--text-on-action', '--brand-action', 4.5, 'CTA primário em repouso'],
  ['--text-on-action', '--brand-action-hover', 4.5, 'CTA primário no hover'],
  ['--brand-accent', '--bg-surface', 4.5, 'eyebrows e valores em destaque'],
  ['--status-danger', '--bg-surface', 4.5, 'mensagens de erro do formulário'],
  ['--border-focus', '--bg-surface', 3, 'anel de foco'],
  ['--link-on-dark', '--bg-sculpt', 4.5, 'link sobre fundo sculpt'],
];

const MAP_PAIRS: readonly ContrastPair[] = [0, 1, 2, 3, 4].map(
  (n) => [`--map-tier-${n}-text`, `--map-tier-${n}`, 4.5, `rótulo da UF no tier ${n}`] as const,
);

const ALL_PAIRS: readonly ContrastPair[] = [...HERO_PAIRS, ...MAP_PAIRS];

const EXPLORADORES_PAIRS: readonly ContrastPair[] = [
  ...HERO_PAIRS,
  ['--text-primary', '--bg-canvas', 4.5, 'texto primário sobre canvas'],
  ['--text-primary', '--bg-surface', 4.5, 'texto primário sobre superfície'],
  ['--text-body', '--bg-surface', 4.5, 'texto de corpo sobre superfície'],
  ['--text-muted', '--bg-canvas', 4.5, 'texto secundário sobre canvas'],
  ['--brand-accent', '--bg-surface-warm', 4.5, 'accent sobre superfície warm'],
  ['--border-focus', '--bg-canvas', 3, 'anel de foco sobre canvas'],
  ['--link-on-dark', '--bg-footer', 4.5, 'link sobre footer'],
  ['--text-on-wine', '--brand-accent', 4.5, 'texto do botão wine sobre brand-accent'],
  ['--apoie-pill-text', '--bg-surface', 4.5, 'texto da pílula apoie sobre superfície'],
];

describe('contraste dos tokens usados na tela de Abraços', () => {
  for (const theme of THEMES) {
    const tokens = themeTokens(theme);
    for (const [fg, bg, min, label] of ALL_PAIRS) {
      it(`${theme}: ${label} (${fg} sobre ${bg}) >= ${min}:1`, () => {
        expect(contrast(resolve(fg, tokens), resolve(bg, tokens))).toBeGreaterThanOrEqual(min);
      });
    }
  }
});

describe("contraste dos tokens da vertical Exploradores ([data-vertical='exploradores'])", () => {
  it("define tokens base em [data-vertical='exploradores']", () => {
    expect(declarations(css, "[data-vertical='exploradores']").size).toBeGreaterThan(0);
  });

  for (const theme of THEMES) {
    if (theme !== 'light') {
      it(`define overrides para ${theme} em :root[data-theme='${theme}'] [data-vertical='exploradores']`, () => {
        expect(
          declarations(css, `:root[data-theme='${theme}'] [data-vertical='exploradores']`).size,
        ).toBeGreaterThan(0);
      });
    }

    const tokens = exploradoresThemeTokens(theme);
    for (const [fg, bg, min, label] of EXPLORADORES_PAIRS) {
      it(`${theme}: ${label} (${fg} sobre ${bg}) >= ${min}:1`, () => {
        expect(contrast(resolve(fg, tokens), resolve(bg, tokens))).toBeGreaterThanOrEqual(min);
      });
    }
  }
});
