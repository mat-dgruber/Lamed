import { DOCUMENT } from '@angular/common';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { csrfInterceptor } from './csrf.interceptor';

describe('csrfInterceptor', () => {
  afterEach(() => {
    document.cookie = 'csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    document.cookie = 'other_csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  const setup = (platformId: 'browser' | 'server' = 'browser') => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: platformId },
        provideHttpClient(withInterceptors([csrfInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    return {
      http: TestBed.inject(HttpClient),
      httpMock: TestBed.inject(HttpTestingController),
      doc: TestBed.inject(DOCUMENT),
    };
  };

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'] as const)(
    'attaches withCredentials and X-CSRF-Token on %s /api/* requests in browser',
    (method) => {
      const { http, httpMock, doc } = setup('browser');
      doc.cookie = 'other_csrf_token=wrong';
      doc.cookie = 'csrf_token=token%2Dabc%2B123; path=/';

      http.request(method, '/api/admin/articles/1', { body: { title: 'Test' } }).subscribe();

      const req = httpMock.expectOne('/api/admin/articles/1');
      expect(req.request.withCredentials).toBe(true);
      expect(req.request.headers.get('X-CSRF-Token')).toBe('token-abc+123');
      req.flush({});
      httpMock.verify();
    },
  );

  it('does not attach X-CSRF-Token or force withCredentials on GET /api/* requests', () => {
    const { http, httpMock, doc } = setup('browser');
    doc.cookie = 'csrf_token=secret-token; path=/';

    http.get('/api/articles/').subscribe();

    const req = httpMock.expectOne('/api/articles/');
    expect(req.request.withCredentials).toBe(false);
    expect(req.request.headers.has('X-CSRF-Token')).toBe(false);
    req.flush({});
    httpMock.verify();
  });

  it('does not attach credentials or CSRF token to external URLs even if path contains /api/', () => {
    const { http, httpMock, doc } = setup('browser');
    doc.cookie = 'csrf_token=secret-token; path=/';

    http.post('https://evil.example.com/api/steal', { ok: true }).subscribe();

    const req = httpMock.expectOne('https://evil.example.com/api/steal');
    expect(req.request.withCredentials).toBe(false);
    expect(req.request.headers.has('X-CSRF-Token')).toBe(false);
    req.flush({});
    httpMock.verify();
  });

  it('does not read document.cookie on SSR server platform', () => {
    const { http, httpMock, doc } = setup('server');
    doc.cookie = 'csrf_token=should-not-read; path=/';

    http.post('/api/admin/session', { idToken: 'abc' }).subscribe();

    const req = httpMock.expectOne('/api/admin/session');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.has('X-CSRF-Token')).toBe(false);
    req.flush({});
    httpMock.verify();
  });

  it('handles same-origin absolute /api/* URLs and ignores empty or malformed cookies', () => {
    const { http, httpMock, doc } = setup('browser');
    const origin = doc.location?.origin;

    doc.cookie = 'malformed_entry';
    doc.cookie = 'csrf_token=';

    http.post(`${origin}/api/teen-bases/requests`, { base_name: 'Alfa' }).subscribe();

    const req1 = httpMock.expectOne(`${origin}/api/teen-bases/requests`);
    expect(req1.request.withCredentials).toBe(true);
    expect(req1.request.headers.has('X-CSRF-Token')).toBe(false);
    req1.flush({});

    doc.cookie = 'csrf_token=%E0%A4%A; path=/';
    http.post('/api/admin/sync-youtube', {}).subscribe();

    const req2 = httpMock.expectOne('/api/admin/sync-youtube');
    expect(req2.request.withCredentials).toBe(true);
    expect(req2.request.headers.get('X-CSRF-Token')).toBe('%E0%A4%A');
    req2.flush({});

    document.cookie = 'csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    document.cookie = 'other_csrf_token=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
    http.post('/api', {}).subscribe();

    const req3 = httpMock.expectOne('/api');
    expect(req3.request.withCredentials).toBe(true);
    expect(req3.request.headers.has('X-CSRF-Token')).toBe(false);
    req3.flush({});

    http.post('http://[invalid/api/test', {}).subscribe();
    const req4 = httpMock.expectOne('http://[invalid/api/test');
    expect(req4.request.withCredentials).toBe(false);
    req4.flush({});

    httpMock.verify();
  });
});
