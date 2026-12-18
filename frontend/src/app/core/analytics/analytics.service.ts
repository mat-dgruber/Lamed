import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

type GtagFn = (command: string, targetOrEvent: string, params?: Record<string, unknown>) => void;

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private lastTrackedKey = '';

  trackPageView(pageLocationOrPath: string, pageTitle: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const path = this.extractPath(pageLocationOrPath);
    if (path.startsWith('/admin')) {
      return;
    }

    const key = `${path}::${pageTitle}`;
    if (key === this.lastTrackedKey) {
      return;
    }
    this.lastTrackedKey = key;

    const gtag = this.getGtag();
    if (!gtag) {
      return;
    }

    gtag('event', 'page_view', {
      page_path: path,
      page_title: pageTitle,
      page_location: this.document.location?.href ?? pageLocationOrPath,
    });
  }

  trackEvent(
    eventName: string,
    params: Readonly<Record<string, string | number | boolean>> = {},
  ): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const currentPath = this.document.location?.pathname ?? '/';
    if (currentPath.startsWith('/admin')) {
      return;
    }
    const gtag = this.getGtag();
    if (!gtag) {
      return;
    }
    gtag('event', eventName, { ...params });
  }

  private getGtag(): GtagFn | null {
    const win = this.document.defaultView as (Window & { gtag?: GtagFn }) | null;
    return win && typeof win.gtag === 'function' ? win.gtag : null;
  }

  private extractPath(pathOrUrl: string): string {
    if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
      try {
        return new URL(pathOrUrl).pathname || '/';
      } catch {
        return '/';
      }
    }
    return pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  }
}
