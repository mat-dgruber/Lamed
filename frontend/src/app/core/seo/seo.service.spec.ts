import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';
import { AnalyticsService } from '../analytics/analytics.service';
import { SeoService } from './seo.service';

describe('SeoService', () => {
  const setup = () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(SeoService);
    const title = TestBed.inject(Title);
    const meta = TestBed.inject(Meta);
    const doc = TestBed.inject(DOCUMENT);
    return { service, title, meta, doc };
  };

  it('updates title, description, canonical HTTPS URL, Open Graph and Twitter Cards', () => {
    const { service, title, meta, doc } = setup();

    service.update({
      title: 'Artigo Teste — Lamed',
      description: 'Estudo bíblico aprofundado sobre o capítulo 3 de João.',
      path: '/article/joao-3-16?utm_source=instagram&fbclid=123',
      image: 'https://storage.googleapis.com/lamed/cover.webp',
      imageAlt: 'Capa do artigo',
      type: 'article',
      publishedTime: '2026-12-01T10:00:00Z',
      modifiedTime: '2026-12-02T12:00:00Z',
      author: 'Maria Izabela',
      keywords: ['Exegese', 'João 3:16'],
    });

    expect(title.getTitle()).toBe('Artigo Teste — Lamed');
    expect(meta.getTag('name="description"')?.content).toBe(
      'Estudo bíblico aprofundado sobre o capítulo 3 de João.',
    );
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow, max-image-preview:large');
    expect(meta.getTag('name="keywords"')?.content).toBe('Exegese, João 3:16');

    const canonical = doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    expect(canonical?.getAttribute('href')).toBe('https://lamed148.com.br/article/joao-3-16');

    expect(meta.getTag('property="og:title"')?.content).toBe('Artigo Teste — Lamed');
    expect(meta.getTag('property="og:description"')?.content).toBe(
      'Estudo bíblico aprofundado sobre o capítulo 3 de João.',
    );
    expect(meta.getTag('property="og:url"')?.content).toBe(
      'https://lamed148.com.br/article/joao-3-16',
    );
    expect(meta.getTag('property="og:type"')?.content).toBe('article');
    expect(meta.getTag('property="og:locale"')?.content).toBe('pt_BR');
    expect(meta.getTag('property="og:site_name"')?.content).toBe('Lamed — Estudos Bíblicos');
    expect(meta.getTag('property="og:image"')?.content).toBe(
      'https://storage.googleapis.com/lamed/cover.webp',
    );
    expect(meta.getTag('property="og:image:alt"')?.content).toBe('Capa do artigo');
    expect(meta.getTag('property="article:published_time"')?.content).toBe('2026-12-01T10:00:00Z');
    expect(meta.getTag('property="article:modified_time"')?.content).toBe('2026-12-02T12:00:00Z');
    expect(meta.getTag('property="article:author"')?.content).toBe('Maria Izabela');

    expect(meta.getTag('name="twitter:card"')?.content).toBe('summary_large_image');
    expect(meta.getTag('name="twitter:title"')?.content).toBe('Artigo Teste — Lamed');
    expect(meta.getTag('name="twitter:description"')?.content).toBe(
      'Estudo bíblico aprofundado sobre o capítulo 3 de João.',
    );
    expect(meta.getTag('name="twitter:image"')?.content).toBe(
      'https://storage.googleapis.com/lamed/cover.webp',
    );
  });

  it('normalizes root path, relative paths, and external/http URLs to https://lamed148.com.br', () => {
    const { service, doc } = setup();

    expect(service.setCanonical('/')).toBe('https://lamed148.com.br/');
    expect(service.setCanonical('artigos/')).toBe('https://lamed148.com.br/artigos');
    expect(service.setCanonical('http://localhost:4200/videos?quarter_key=2026-Q4&utm_medium=cpc')).toBe(
      'https://lamed148.com.br/videos?quarter_key=2026-Q4',
    );

    const canonicalTags = doc.head.querySelectorAll('link[rel="canonical"]');
    expect(canonicalTags.length).toBe(1);
    expect(canonicalTags[0]?.getAttribute('href')).toBe(
      'https://lamed148.com.br/videos?quarter_key=2026-Q4',
    );
  });

  it('enforces noindex, nofollow on /admin/* routes even when custom robots are passed', () => {
    const { service, meta } = setup();

    service.update({
      title: 'Painel Admin — Lamed',
      description: 'Área restrita',
      path: '/admin/bundles',
      robots: 'index, follow',
    });

    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');

    service.update({
      title: 'Admin Login',
      description: 'Login',
      path: '/admin',
    });

    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
  });

  it('cleans stale article meta tags when transitioning back to website type', () => {
    const { service, meta } = setup();

    service.update({
      title: 'Artigo',
      description: 'Resumo',
      path: '/article/1',
      type: 'article',
      publishedTime: '2026-12-01',
      author: 'Lamed',
    });

    expect(meta.getTag('property="article:published_time"')).not.toBeNull();

    service.update({
      title: 'Home',
      description: 'Página inicial',
      path: '/',
      type: 'website',
    });

    expect(meta.getTag('property="article:published_time"')).toBeNull();
    expect(meta.getTag('property="article:modified_time"')).toBeNull();
    expect(meta.getTag('property="article:author"')).toBeNull();
  });

  it('injects, replaces and clears JSON-LD scripts safely via DOCUMENT', () => {
    const { service, doc } = setup();

    service.setJsonLd({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Lamed',
      evil: '</script><script>alert(1)</script>',
    });

    let scripts = doc.head.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts.length).toBe(1);
    expect(scripts[0]?.textContent).not.toContain('</script>');
    expect(JSON.parse(scripts[0]?.textContent ?? '{}')).toMatchObject({
      '@type': 'Organization',
      name: 'Lamed',
    });

    service.setJsonLd([
      { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Lamed' },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList' },
    ]);

    scripts = doc.head.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts.length).toBe(1);

    service.clearJsonLd();
    scripts = doc.head.querySelectorAll('script[type="application/ld+json"]');
    expect(scripts.length).toBe(0);
  });

  it('supports updating and clearing JSON-LD through update()', () => {
    const { service, doc } = setup();

    service.update({
      title: 'Contato',
      description: 'Fale conosco',
      path: '/contato',
      jsonLd: { '@context': 'https://schema.org', '@type': 'ContactPage' },
    });

    expect(doc.head.querySelectorAll('script[type="application/ld+json"]').length).toBe(1);

    service.update({
      title: 'Privacidade',
      description: 'Política de privacidade',
      path: '/politica-de-privacidade',
      jsonLd: null,
    });

    expect(doc.head.querySelectorAll('script[type="application/ld+json"]').length).toBe(0);
  });

  it('supports scoped JSON-LD ids, noindex flag, and optional article tags', () => {
    const { service, meta, doc } = setup();

    service.setJsonLd({ '@type': 'Organization' }, 'org"1');
    service.setJsonLd({ '@type': 'WebSite' }, 'site');
    expect(doc.head.querySelectorAll('script[type="application/ld+json"]').length).toBe(2);

    service.clearJsonLd('org"1');
    expect(doc.head.querySelectorAll('script[type="application/ld+json"]').length).toBe(1);

    service.update({
      title: 'Rascunho',
      description: 'Artigo sem metadados opcionais',
      canonicalUrl: 'https://lamed148.com.br/article/rascunho',
      type: 'article',
      noindex: true,
      twitterCard: 'summary',
    });

    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    expect(meta.getTag('name="twitter:card"')?.content).toBe('summary');
    expect(meta.getTag('property="article:published_time"')).toBeNull();
    expect(meta.getTag('property="article:modified_time"')).toBeNull();
    expect(meta.getTag('property="article:author"')).toBeNull();
    expect(service.setCanonical('')).toBe('https://lamed148.com.br/');
    expect(service.setCanonical('http://[invalid')).toBe('https://lamed148.com.br/');
  });

  it('keeps /exploradores and /exploradores/* indexable while suppressing GA4 tracking', () => {
    const { service, meta, doc } = setup();
    const analytics = TestBed.inject(AnalyticsService);
    const trackSpy = vi.spyOn(analytics, 'trackPageView');

    service.update({
      title: 'Exploradores — Lamed',
      description: 'Estudos bíblicos para pré-adolescentes.',
      path: '/exploradores',
    });

    expect(meta.getTag('name="robots"')?.content).toBe('index, follow, max-image-preview:large');
    expect(doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://lamed148.com.br/exploradores',
    );
    expect(trackSpy).not.toHaveBeenCalled();

    service.update({
      title: 'Artigo Exploradores — Lamed',
      description: 'Artigo para pré-adolescentes.',
      path: '/exploradores/artigos/genesis-1?utm_source=ig',
    });

    expect(meta.getTag('name="robots"')?.content).toBe('index, follow, max-image-preview:large');
    expect(trackSpy).not.toHaveBeenCalled();

    service.update({
      title: 'Rota Fora de Exploradores — Lamed',
      description: 'Página pública fora de /exploradores.',
      path: '/exploradores-foo',
    });

    expect(meta.getTag('name="robots"')?.content).toBe('index, follow, max-image-preview:large');
    expect(trackSpy).toHaveBeenCalledTimes(1);
    expect(trackSpy).toHaveBeenCalledWith(
      'https://lamed148.com.br/exploradores-foo',
      'Rota Fora de Exploradores — Lamed',
    );
  });

  it('normalizes bypass paths (//admin, /Admin, /exploradores%2F) for robots and GA4 suppression', () => {
    const { service, meta } = setup();
    const analytics = TestBed.inject(AnalyticsService);
    const trackSpy = vi.spyOn(analytics, 'trackPageView');

    service.update({
      title: 'Admin Bypass',
      description: 'Área restrita',
      path: '//Admin%2Fbundles',
      robots: 'index, follow',
    });
    expect(meta.getTag('name="robots"')?.content).toBe('noindex, nofollow');
    expect(trackSpy).not.toHaveBeenCalled();

    service.update({
      title: 'Exploradores Bypass',
      description: 'Exploradores',
      path: '//Exploradores%2Fvideos',
    });
    expect(meta.getTag('name="robots"')?.content).toBe('index, follow, max-image-preview:large');
    expect(trackSpy).not.toHaveBeenCalled();
  });
});
