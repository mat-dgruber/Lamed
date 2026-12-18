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
import { adminGuard, adminRoleGuard, sanitizeAdminRedirect, unsavedChangesGuard } from './admin.guard';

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

  it('hardens sanitizeAdminRedirect against prefix spoofing, backslashes and login loops', () => {
    expect(sanitizeAdminRedirect('/admin')).toBe('/admin');
    expect(sanitizeAdminRedirect('/admin/bundles')).toBe('/admin/bundles');
    expect(sanitizeAdminRedirect('/admin?tab=1')).toBe('/admin?tab=1');
    expect(sanitizeAdminRedirect('/admin#topo')).toBe('/admin#topo');
    expect(sanitizeAdminRedirect('/admin-evil')).toBeNull();
    expect(sanitizeAdminRedirect('/admin\\evil')).toBeNull();
    expect(sanitizeAdminRedirect('/admin/login')).toBeNull();
    expect(sanitizeAdminRedirect('/admin/login?redirect=/admin')).toBeNull();
  });

  it('unsavedChangesGuard allows clean navigation and confirms when dirty', () => {
    const route = {} as ActivatedRouteSnapshot;
    const state = { url: '/admin/articles/1' } as RouterStateSnapshot;
    expect(unsavedChangesGuard({ hasUnsavedChanges: () => false }, route, state, state)).toBe(true);

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    expect(unsavedChangesGuard({ hasUnsavedChanges: () => true }, route, state, state)).toBe(false);
    expect(unsavedChangesGuard({ hasUnsavedChanges: () => true }, route, state, state)).toBe(true);
    expect(confirmSpy).toHaveBeenCalledTimes(2);
    confirmSpy.mockRestore();
  });
});
