import { TestBed } from '@angular/core/testing';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  type Event,
} from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAdminPath, isExploradoresPath } from '../models/vertical.model';
import { AnalyticsService } from './analytics.service';

const GA_DISABLE_KEY = 'ga-disable-G-6XRD5FCRNY';

type GaWindow = Window & {
  gtag?: (...args: unknown[]) => void;
  [GA_DISABLE_KEY]?: boolean;
};

describe('AnalyticsService', () => {
  let events$: Subject<Event>;
  let routerMock: { events: ReturnType<Subject<Event>['asObservable']>; url: string };
  let gtagSpy: ReturnType<typeof vi.fn>;

  const win = window as GaWindow;

  beforeEach(() => {
    events$ = new Subject<Event>();
    routerMock = {
      events: events$.asObservable(),
      url: '/',
    };
    gtagSpy = vi.fn();
    win.gtag = gtagSpy;
    delete win[GA_DISABLE_KEY];
    window.history.replaceState({}, '', '/');

    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: routerMock }],
    });
  });

  afterEach(() => {
    delete win.gtag;
    delete win[GA_DISABLE_KEY];
    window.history.replaceState({}, '', '/');
  });

  describe('isExploradoresPath', () => {
    it('matches /exploradores and /exploradores/* exactly without false positives', () => {
      expect(isExploradoresPath('/exploradores')).toBe(true);
      expect(isExploradoresPath('/exploradores/')).toBe(true);
      expect(isExploradoresPath('/exploradores/artigos')).toBe(true);
      expect(isExploradoresPath('/exploradores/videos?q=1#top')).toBe(true);
      expect(isExploradoresPath('https://lamed148.com.br/exploradores/guia-de-estudos')).toBe(
        true,
      );

      expect(isExploradoresPath('/exploradores-foo')).toBe(false);
      expect(isExploradoresPath('/exploradores-foo/bar')).toBe(false);
      expect(isExploradoresPath('/')).toBe(false);
      expect(isExploradoresPath('/artigos?next=/exploradores')).toBe(false);
      expect(isExploradoresPath('/admin')).toBe(false);
      expect(isExploradoresPath('')).toBe(false);
    });

    it('normalizes leading slashes, percent-encoding, and case for isExploradoresPath and isAdminPath', () => {
      expect(isExploradoresPath('//exploradores')).toBe(true);
      expect(isExploradoresPath('///Exploradores/Artigos')).toBe(true);
      expect(isExploradoresPath('/exploradores%2Fartigos')).toBe(true);
      expect(isExploradoresPath('/%2Fexploradores')).toBe(true);
      expect(isExploradoresPath('https://lamed148.com.br//Exploradores%2Fvideos')).toBe(true);
      expect(isExploradoresPath('/exploradores/%E0%A4%A')).toBe(true);

      expect(isAdminPath('/admin')).toBe(true);
      expect(isAdminPath('//admin/bundles')).toBe(true);
      expect(isAdminPath('/Admin/Videos')).toBe(true);
      expect(isAdminPath('/admin%2Farticles')).toBe(true);
      expect(isAdminPath('/admin-publico')).toBe(false);
      expect(isAdminPath('')).toBe(false);
    });
  });

  it('activates ga-disable on NavigationStart before commit and restores on NavigationEnd, NavigationCancel and NavigationError', () => {
    TestBed.inject(AnalyticsService);

    events$.next(new NavigationStart(1, '/exploradores?ref=home#hero'));
    expect(win[GA_DISABLE_KEY]).toBe(true);

    // NavigationStart to a non-exploradores route must NOT re-enable GA4 before NavigationEnd
    events$.next(new NavigationStart(2, '/artigos'));
    expect(win[GA_DISABLE_KEY]).toBe(true);

    // NavigationEnd redirecting back into /exploradores keeps GA4 disabled
    events$.next(new NavigationEnd(2, '/artigos', '/exploradores/videos?v=1#player'));
    expect(win[GA_DISABLE_KEY]).toBe(true);

    // NavigationEnd whose urlAfterRedirects is outside blocked routes restores false
    events$.next(new NavigationEnd(3, '/exploradores', '/artigos?page=2#lista'));
    expect(win[GA_DISABLE_KEY]).toBe(false);

    // NavigationStart to /admin activates ga-disable; NavigationCancel restores router.url state
    routerMock.url = '/artigos';
    events$.next(new NavigationStart(4, '/admin/bundles'));
    expect(win[GA_DISABLE_KEY]).toBe(true);
    events$.next(new NavigationCancel(4, '/admin/bundles', 'guard cancelled'));
    expect(win[GA_DISABLE_KEY]).toBe(false);

    // NavigationError while currently on /exploradores keeps ga-disable=true
    routerMock.url = '/exploradores/guia-de-estudos';
    events$.next(new NavigationStart(5, '/artigos'));
    events$.next(new NavigationError(5, '/artigos', new Error('failed')));
    expect(win[GA_DISABLE_KEY]).toBe(true);
  });

  it('activates ga-disable synchronously on popstate to /exploradores or /admin before Router completes', () => {
    TestBed.inject(AnalyticsService);
    expect(win[GA_DISABLE_KEY]).toBeUndefined();

    window.history.replaceState({}, '', '/Exploradores/artigos');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(win[GA_DISABLE_KEY]).toBe(true);

    delete win[GA_DISABLE_KEY];
    window.history.replaceState({}, '', '/Admin/videos');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(win[GA_DISABLE_KEY]).toBe(true);
  });

  it('ignores trackPageView and trackEvent on /exploradores and /admin routes (including bypasses) and sanitizes page_location', () => {
    const service = TestBed.inject(AnalyticsService);

    service.trackPageView('/exploradores', 'Exploradores');
    service.trackPageView('//Exploradores%2Fartigos?utm_source=x', 'Artigos Exploradores');
    service.trackPageView('/admin/bundles', 'Admin');
    service.trackPageView('//Admin%2Fvideos', 'Admin Bypass');
    expect(gtagSpy).not.toHaveBeenCalled();

    service.trackPageView('/exploradores-foo?utm_source=ig&page=2#top', 'Rota Pública');
    expect(gtagSpy).toHaveBeenCalledTimes(1);
    expect(gtagSpy).toHaveBeenCalledWith('event', 'page_view', {
      page_path: '/exploradores-foo',
      page_title: 'Rota Pública',
      page_location: 'https://lamed148.com.br/exploradores-foo?page=2',
    });

    routerMock.url = '/exploradores/guia-de-estudos';
    events$.next(new NavigationStart(4, '/exploradores/guia-de-estudos'));
    service.trackEvent('video_play', { id: 'abc' });
    expect(gtagSpy).toHaveBeenCalledTimes(1);

    routerMock.url = '/artigos';
    events$.next(new NavigationEnd(5, '/artigos', '/artigos'));
    service.trackEvent('video_play', { id: 'abc' });
    expect(gtagSpy).toHaveBeenCalledTimes(2);
    expect(gtagSpy).toHaveBeenLastCalledWith('event', 'video_play', { id: 'abc' });
  });
});
