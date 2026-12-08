import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { map, Observable } from 'rxjs';
import { AdminApiService, AdminRole, AdminSessionUser } from './admin-api.service';

export function sanitizeAdminRedirect(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  const trimmed = url.trim();
  if (
    !trimmed.startsWith('/admin') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/admin/login')
  ) {
    return null;
  }
  return trimmed;
}

function resolveAccess(
  user: AdminSessionUser | null,
  router: Router,
  targetUrl: string,
  requiredRole?: AdminRole,
): boolean | UrlTree {
  if (!user?.authenticated) {
    const safeRedirect = sanitizeAdminRedirect(targetUrl);
    return router.createUrlTree(['/admin/login'], {
      queryParams: safeRedirect ? { redirect: safeRedirect } : undefined,
    });
  }

  if (requiredRole === 'admin' && user.role !== 'admin') {
    return router.createUrlTree(['/admin']);
  }

  return true;
}

function evaluateAdminGuard(
  targetUrl: string,
  requiredRole?: AdminRole,
): Observable<boolean | UrlTree> | boolean | UrlTree {
  const adminApi = inject(AdminApiService);
  const router = inject(Router);

  const currentUser = adminApi.sessionUser();
  if (currentUser?.authenticated) {
    return resolveAccess(currentUser, router, targetUrl, requiredRole);
  }

  return adminApi.checkSession().pipe(
    map((user) => resolveAccess(user, router, targetUrl, requiredRole)),
  );
}

export const adminGuard: CanActivateFn = (route, state) => {
  const requiredRole = route.data?.['requiredRole'] as AdminRole | undefined;
  return evaluateAdminGuard(state.url, requiredRole);
};

export const adminRoleGuard: CanActivateFn = (route, state) => {
  const requiredRole = (route.data?.['requiredRole'] as AdminRole | undefined) ?? 'admin';
  return evaluateAdminGuard(state.url, requiredRole);
};
