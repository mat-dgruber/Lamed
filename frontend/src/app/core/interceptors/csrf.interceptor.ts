import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';

const MUTABLE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const CSRF_COOKIE_NAME = 'csrf_token';

function isSameOriginApiRequest(url: string, doc: Document): boolean {
  if (url === '/api' || url.startsWith('/api/') || url.startsWith('/api?')) {
    return true;
  }

  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return false;
  }

  try {
    const target = new URL(url);
    const currentOrigin = doc.location?.origin;
    if (!currentOrigin || currentOrigin === 'null' || target.origin !== currentOrigin) {
      return false;
    }
    return target.pathname === '/api' || target.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

function readCookie(cookieHeader: string, name: string): string | null {
  if (!cookieHeader) {
    return null;
  }

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex === -1) {
      continue;
    }
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      const rawValue = pair.slice(eqIndex + 1).trim();
      if (!rawValue) {
        return null;
      }
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }

  return null;
}

export const csrfInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const doc = inject(DOCUMENT);

  if (!MUTABLE_METHODS.has(req.method.toUpperCase()) || !isSameOriginApiRequest(req.url, doc)) {
    return next(req);
  }

  const csrfToken = isPlatformBrowser(platformId)
    ? readCookie(doc.cookie ?? '', CSRF_COOKIE_NAME)
    : null;

  const cloned = csrfToken
    ? req.clone({
        withCredentials: true,
        setHeaders: {
          'X-CSRF-Token': csrfToken,
        },
      })
    : req.clone({
        withCredentials: true,
      });

  return next(cloned);
};
