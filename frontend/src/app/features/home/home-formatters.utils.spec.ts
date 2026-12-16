import { describe, expect, it } from 'vitest';
import type { BundleSummary } from '../../core/services/bundle.service';
import type { ArticleSummary } from '../../core/services/article.service';
import {
  articleCoverUrl,
  bundleCoverCandidates,
  HOME_ARTICLE_FALLBACK_URL,
  HOME_COVER_FALLBACK_URL,
  youtubeThumbUrl,
} from './home-formatters.utils';

describe('bundleCoverCandidates', () => {
  it('ordena thumbnail https, depois ytimg, depois fallback WebP', () => {
    const bundle = {
      thumbnail_url: 'https://cdn.exemplo.com/capa.jpg',
      video_id: 'abc123',
    } as BundleSummary;

    const candidates = bundleCoverCandidates(bundle);

    expect(candidates).toEqual([
      'https://cdn.exemplo.com/capa.jpg',
      youtubeThumbUrl('abc123'),
      HOME_COVER_FALLBACK_URL,
    ]);
  });

  it('descarta thumbnail com esquema inseguro e protocolo relativo', () => {
    const bundle = { thumbnail_url: 'javascript:alert(1)', video_id: null } as BundleSummary;
    const protocolRelative = { thumbnail_url: '//evil.exemplo.com/x.jpg', video_id: null } as BundleSummary;
    const backslashRelative = { thumbnail_url: '/\\evil.exemplo.com/x.jpg', video_id: null } as BundleSummary;

    expect(bundleCoverCandidates(bundle)).toEqual([HOME_COVER_FALLBACK_URL]);
    expect(bundleCoverCandidates(protocolRelative)).toEqual([HOME_COVER_FALLBACK_URL]);
    expect(bundleCoverCandidates(backslashRelative)).toEqual([HOME_COVER_FALLBACK_URL]);
  });

  it('descarta caminho relativo com TAB ou LF que o navegador normaliza para protocolo relativo', () => {
    const tabRelative = { thumbnail_url: '/\t/evil.exemplo.com/x.jpg', video_id: null } as BundleSummary;
    const lfRelative = { thumbnail_url: '/\n/evil.exemplo.com/x.jpg', video_id: null } as BundleSummary;

    expect(bundleCoverCandidates(tabRelative)).toEqual([HOME_COVER_FALLBACK_URL]);
    expect(bundleCoverCandidates(lfRelative)).toEqual([HOME_COVER_FALLBACK_URL]);
  });

  it('sem bundle devolve apenas o fallback', () => {
    expect(bundleCoverCandidates(null)).toEqual([HOME_COVER_FALLBACK_URL]);
  });
});

describe('articleCoverUrl', () => {
  it('usa cover_image https do artigo', () => {
    const article = { cover_image: 'https://cdn.exemplo.com/artigo.jpg' } as ArticleSummary;
    expect(articleCoverUrl(article)).toBe('https://cdn.exemplo.com/artigo.jpg');
  });

  it('cai para o fallback sem capa, com esquema inseguro ou sem artigo', () => {
    const insecure = { cover_image: 'http://cdn.exemplo.com/x.jpg' } as ArticleSummary;
    const noCover = { cover_image: null } as ArticleSummary;

    expect(articleCoverUrl(insecure)).toBe(HOME_ARTICLE_FALLBACK_URL);
    expect(articleCoverUrl(noCover)).toBe(HOME_ARTICLE_FALLBACK_URL);
    expect(articleCoverUrl(null)).toBe(HOME_ARTICLE_FALLBACK_URL);
  });
});
