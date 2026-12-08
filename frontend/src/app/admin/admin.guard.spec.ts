import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AdminApiService, AdminSessionUser } from './admin-api.service';
import { adminGuard, adminRoleGuard } from './admin.guard';

describe('adminGuard & adminRoleGuard', () => {
  function runGuard(
    guardFn: typeof adminGuard,
    options: {
      url?: string;
      sessionUser?: AdminSessionUser | null;
      checkSessionResult?: AdminSessionUser | null;
      requiredRole?: 'admin' | 'editor';
    },
  ) {
    const mockApi = {
      sessionUser: vi.fn().mockReturnValue(options.sessionUser ?? null),
      checkSession: vi
        .fn()
        .mockReturnValue(of(options.checkSessionResult ?? options.sessionUser ?? null)),
    };

    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AdminApiService, useValue: mockApi }],
    });

    const router = TestBed.inject(Router);
    const route = {
      data: options.requiredRole ? { requiredRole: options.requiredRole } : {},
    } as unknown as ActivatedRouteSnapshot;
    const state = { url: options.url ?? '/admin/bundles' } as RouterStateSnapshot;

    const result = TestBed.runInInjectionContext(() => guardFn(route, state));
    return { result, router, mockApi };
  }

  it('allows navigation when active session exists in injected state', async () => {
    const { result, mockApi } = runGuard(adminGuard, {
      sessionUser: { uid: 'u1', role: 'editor', authenticated: true },
    });

    const resolved = isObservable(result) ? await firstValueFrom(result) : result;
    expect(resolved).toBe(true);
    expect(mockApi.checkSession).not.toHaveBeenCalled();
  });

  it('verifies session via /api/admin/session when state is empty and allows valid user', async () => {
    const { result, mockApi } = runGuard(adminGuard, {
      sessionUser: null,
      checkSessionResult: { uid: 'u1', role: 'admin', authenticated: true },
    });

    const resolved = isObservable(result) ? await firstValueFrom(result) : result;
    expect(resolved).toBe(true);
    expect(mockApi.checkSession).toHaveBeenCalledTimes(1);
  });

  it('redirects unauthenticated user to /admin/login with safe internal redirect param', async () => {
    const { result, router } = runGuard(adminGuard, {
      url: '/admin/bundles',
      sessionUser: null,
      checkSessionResult: null,
    });

    const resolved = isObservable(result) ? await firstValueFrom(result) : result;
    expect(resolved instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(resolved as UrlTree)).toBe(
      '/admin/login?redirect=%2Fadmin%2Fbundles',
    );
  });

  it('strips unsafe external redirect paths', async () => {
    const { result, router } = runGuard(adminGuard, {
      url: '//evil.example/phish',
      sessionUser: null,
      checkSessionResult: null,
    });

    const resolved = isObservable(result) ? await firstValueFrom(result) : result;
    expect(resolved instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(resolved as UrlTree)).toBe('/admin/login');
  });

  it('blocks editor from admin-only route and redirects to /admin', async () => {
    const { result, router } = runGuard(adminRoleGuard, {
      url: '/admin/storage',
      sessionUser: { uid: 'u2', role: 'editor', authenticated: true },
      requiredRole: 'admin',
    });

    const resolved = isObservable(result) ? await firstValueFrom(result) : result;
    expect(resolved instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(resolved as UrlTree)).toBe('/admin');
  });

  it('allows admin on admin-only route', async () => {
    const { result } = runGuard(adminRoleGuard, {
      url: '/admin/settings',
      sessionUser: { uid: 'u1', role: 'admin', authenticated: true },
      requiredRole: 'admin',
    });

    const resolved = isObservable(result) ? await firstValueFrom(result) : result;
    expect(resolved).toBe(true);
  });
});
