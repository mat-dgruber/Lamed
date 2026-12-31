import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, Injectable, PLATFORM_ID, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
} from '@angular/router';
import { isAdminPath, isExploradoresPath } from '../models/vertical.model';

const SITE_ORIGIN = 'https://lamed148.com.br';
const GA_MEASUREMENT_ID = 'G-6XRD5FCRNY';
const GA_DISABLE_KEY = `ga-disable-${GA_MEASUREMENT_ID}` as const;
const TRACKING_PARAM_EXACT = new Set(['fbclid', 'igshid', 'gclid']);

type GtagFn = (command: string, targetOrEvent: string, params?: Record<string, unknown>) => void;
type GaWindow = Window & {
  gtag?: GtagFn;
  [GA_DISABLE_KEY]?: boolean;
};

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private lastTrackedKey = '';

  constructor() {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const initialPath = this.document.location?.pathname ?? '/';
    if (this.isBlockedPath(initialPath)) {
      this.setGaDisabled(true);
    }

    const win = this.getWindow();
    if (win) {
      const onPopState = () => {
        const nextPath = this.document.location?.pathname ?? '/';
        if (this.isBlockedPath(nextPath)) {
          this.setGaDisabled(true);
        }
      };
      win.addEventListener('popstate', onPopState);
      this.destroyRef.onDestroy(() => {
        win.removeEventListener('popstate', onPopState);
      });
    }

    this.router?.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        if (this.isBlockedPath(event.url)) {
          this.setGaDisabled(true);
        }
      } else if (event instanceof NavigationEnd) {
        this.setGaDisabled(this.isBlockedPath(event.urlAfterRedirects));
      } else if (event instanceof NavigationCancel || event instanceof NavigationError) {
        this.setGaDisabled(this.isBlockedPath(this.router?.url || '/'));
      }
    });
  }

  trackPageView(pageLocationOrPath: string, pageTitle: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const path = this.extractPath(pageLocationOrPath);
    if (this.isBlockedPath(pageLocationOrPath) || this.isBlockedPath(path) || this.isCurrentRouteBlocked()) {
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
      page_location: this.sanitizePageLocation(pageLocationOrPath),
    });
  }

  trackEvent(
    eventName: string,
    params: Readonly<Record<string, string | number | boolean>> = {},
  ): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    if (this.isCurrentRouteBlocked()) {
      return;
    }
    const gtag = this.getGtag();
    if (!gtag) {
      return;
    }
    gtag('event', eventName, { ...params });
  }

  private getWindow(): GaWindow | null {
    return this.document.defaultView as GaWindow | null;
  }

  private getGtag(): GtagFn | null {
    const win = this.getWindow();
    return win && typeof win.gtag === 'function' ? win.gtag : null;
  }

  private setGaDisabled(disabled: boolean): void {
    const win = this.getWindow();
    if (win) {
      win[GA_DISABLE_KEY] = disabled;
    }
  }

  private isGaDisabled(): boolean {
    return this.getWindow()?.[GA_DISABLE_KEY] === true;
  }

  private isCurrentRouteBlocked(): boolean {
    if (this.isGaDisabled()) {
      return true;
    }
    const currentPath = this.document.location?.pathname ?? '/';
    if (this.isBlockedPath(currentPath)) {
      return true;
    }
    return this.router ? this.isBlockedPath(this.router.url) : false;
  }

  private isBlockedPath(path: string): boolean {
    return isAdminPath(path) || isExploradoresPath(path);
  }

  private parseNormalizedUrl(pathOrUrl: string): URL {
    const raw = pathOrUrl.trim() || '/';
    const collapsed = raw.replace(/^\/+/, '/');
    const normalizedInput =
      collapsed.startsWith('http://') ||
      collapsed.startsWith('https://') ||
      collapsed.startsWith('/')
        ? collapsed
        : `/${collapsed}`;
    return new URL(normalizedInput, SITE_ORIGIN);
  }

  private sanitizePageLocation(pageLocationOrPath: string): string {
    try {
      const parsed = this.parseNormalizedUrl(pageLocationOrPath);
      for (const key of Array.from(parsed.searchParams.keys())) {
        const lower = key.toLowerCase();
        if (lower.startsWith('utm_') || TRACKING_PARAM_EXACT.has(lower)) {
          parsed.searchParams.delete(key);
        }
      }
      const pathname = parsed.pathname.replace(/^\/+/, '/') || '/';
      const query = parsed.searchParams.toString();
      return query ? `${SITE_ORIGIN}${pathname}?${query}` : `${SITE_ORIGIN}${pathname}`;
    } catch {
      return `${SITE_ORIGIN}/`;
    }
  }

  private extractPath(pathOrUrl: string): string {
    try {
      return this.parseNormalizedUrl(pathOrUrl).pathname.replace(/^\/+/, '/') || '/';
    } catch {
      return '/';
    }
  }
}
