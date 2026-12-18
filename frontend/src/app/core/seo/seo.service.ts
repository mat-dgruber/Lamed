import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { AnalyticsService } from '../analytics/analytics.service';

export type JsonLdPayload = Record<string, unknown>;

export interface SeoMetaConfig {
  readonly title: string;
  readonly description: string;
  readonly path?: string;
  readonly canonicalUrl?: string;
  readonly image?: string;
  readonly imageAlt?: string;
  readonly type?: 'website' | 'article' | 'profile';
  readonly robots?: string;
  readonly noindex?: boolean;
  readonly publishedTime?: string;
  readonly modifiedTime?: string;
  readonly author?: string;
  readonly keywords?: readonly string[];
  readonly twitterCard?: 'summary' | 'summary_large_image';
  readonly jsonLd?: JsonLdPayload | readonly JsonLdPayload[] | null;
}

const SITE_ORIGIN = 'https://lamed148.com.br';
const SITE_NAME = 'Lamed — Estudos Bíblicos';
const DEFAULT_IMAGE = `${SITE_ORIGIN}/assets/brand/lamed-logo.png`;
const DEFAULT_ROBOTS = 'index, follow, max-image-preview:large';
const ADMIN_ROBOTS = 'noindex, nofollow';
const TRACKING_PARAM_EXACT = new Set(['fbclid', 'igshid', 'gclid']);
const JSONLD_ATTR = 'data-lamed-seo';
const JSONLD_ID_ATTR = 'data-lamed-seo-id';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly document = inject(DOCUMENT);
  private readonly titleService = inject(Title);
  private readonly metaService = inject(Meta);
  private readonly analytics = inject(AnalyticsService);

  readonly currentConfig = signal<SeoMetaConfig | null>(null);

  update(config: SeoMetaConfig): void {
    this.currentConfig.set(config);
    this.titleService.setTitle(config.title);
    this.metaService.updateTag({ name: 'description', content: config.description });

    const targetPath = config.canonicalUrl ?? config.path ?? '/';
    const canonical = this.setCanonical(targetPath);
    this.setRobots(targetPath, config.noindex ? ADMIN_ROBOTS : config.robots);

    if (config.keywords && config.keywords.length > 0) {
      this.metaService.updateTag({ name: 'keywords', content: config.keywords.join(', ') });
    } else {
      this.metaService.removeTag('name="keywords"');
    }

    const ogType = config.type ?? 'website';
    const image = config.image ?? DEFAULT_IMAGE;
    const twitterCard = config.twitterCard ?? 'summary_large_image';

    this.metaService.updateTag({ property: 'og:title', content: config.title });
    this.metaService.updateTag({ property: 'og:description', content: config.description });
    this.metaService.updateTag({ property: 'og:url', content: canonical });
    this.metaService.updateTag({ property: 'og:type', content: ogType });
    this.metaService.updateTag({ property: 'og:locale', content: 'pt_BR' });
    this.metaService.updateTag({ property: 'og:site_name', content: SITE_NAME });
    this.metaService.updateTag({ property: 'og:image', content: image });

    if (config.imageAlt) {
      this.metaService.updateTag({ property: 'og:image:alt', content: config.imageAlt });
    } else {
      this.metaService.removeTag('property="og:image:alt"');
    }

    this.syncArticleTags(ogType, config);

    this.metaService.updateTag({ name: 'twitter:card', content: twitterCard });
    this.metaService.updateTag({ name: 'twitter:title', content: config.title });
    this.metaService.updateTag({ name: 'twitter:description', content: config.description });
    this.metaService.updateTag({ name: 'twitter:image', content: image });

    if (config.jsonLd === null) {
      this.clearJsonLd();
    } else if (config.jsonLd !== undefined) {
      this.setJsonLd(config.jsonLd);
    }

    if (!config.noindex && !this.isAdminPath(targetPath)) {
      this.analytics.trackPageView(canonical, config.title);
    }
  }

  setCanonical(pathOrUrl: string): string {
    const canonical = this.normalizeCanonicalUrl(pathOrUrl);
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');

    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }

    link.setAttribute('href', canonical);
    return canonical;
  }

  setRobots(pathOrUrl: string, customRobots?: string): string {
    const robotsValue = this.isAdminPath(pathOrUrl)
      ? ADMIN_ROBOTS
      : (customRobots?.trim() || DEFAULT_ROBOTS);
    this.metaService.updateTag({ name: 'robots', content: robotsValue });
    return robotsValue;
  }

  setJsonLd(schema: JsonLdPayload | readonly JsonLdPayload[], id?: string): void {
    this.clearJsonLd(id);

    const script = this.document.createElement('script');
    script.setAttribute('type', 'application/ld+json');
    script.setAttribute(JSONLD_ATTR, 'jsonld');
    if (id) {
      script.setAttribute(JSONLD_ID_ATTR, id);
    }
    script.textContent = JSON.stringify(schema).replace(/</g, '\\u003c');
    this.document.head.appendChild(script);
  }

  clearJsonLd(id?: string): void {
    const selector = id
      ? `script[type="application/ld+json"][${JSONLD_ATTR}="jsonld"][${JSONLD_ID_ATTR}="${this.escapeSelectorValue(id)}"]`
      : `script[type="application/ld+json"][${JSONLD_ATTR}="jsonld"]`;

    const existing = this.document.head.querySelectorAll(selector);
    existing.forEach((node) => node.remove());
  }

  private syncArticleTags(ogType: 'website' | 'article' | 'profile', config: SeoMetaConfig): void {
    if (ogType !== 'article') {
      this.metaService.removeTag('property="article:published_time"');
      this.metaService.removeTag('property="article:modified_time"');
      this.metaService.removeTag('property="article:author"');
      return;
    }

    if (config.publishedTime) {
      this.metaService.updateTag({
        property: 'article:published_time',
        content: config.publishedTime,
      });
    } else {
      this.metaService.removeTag('property="article:published_time"');
    }

    if (config.modifiedTime) {
      this.metaService.updateTag({
        property: 'article:modified_time',
        content: config.modifiedTime,
      });
    } else {
      this.metaService.removeTag('property="article:modified_time"');
    }

    if (config.author) {
      this.metaService.updateTag({ property: 'article:author', content: config.author });
    } else {
      this.metaService.removeTag('property="article:author"');
    }
  }

  private normalizeCanonicalUrl(pathOrUrl: string): string {
    const raw = pathOrUrl.trim() || '/';
    let parsed: URL;

    try {
      const normalizedInput =
        raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')
          ? raw
          : `/${raw}`;
      parsed = new URL(normalizedInput, SITE_ORIGIN);
    } catch {
      return `${SITE_ORIGIN}/`;
    }

    for (const key of Array.from(parsed.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_PARAM_EXACT.has(lower)) {
        parsed.searchParams.delete(key);
      }
    }

    const pathname = parsed.pathname === '/' ? '/' : parsed.pathname.replace(/\/+$/, '') || '/';
    const query = parsed.searchParams.toString();
    return query ? `${SITE_ORIGIN}${pathname}?${query}` : `${SITE_ORIGIN}${pathname}`;
  }

  private isAdminPath(pathOrUrl: string): boolean {
    const raw = pathOrUrl.trim() || '/';
    try {
      const normalizedInput =
        raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')
          ? raw
          : `/${raw}`;
      const pathname = new URL(normalizedInput, SITE_ORIGIN).pathname;
      return pathname === '/admin' || pathname.startsWith('/admin/');
    } catch {
      return false;
    }
  }

  private escapeSelectorValue(value: string): string {
    return value.replace(/["\\]/g, '\\$&');
  }
}
