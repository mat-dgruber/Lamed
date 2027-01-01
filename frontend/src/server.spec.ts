import { afterEach, describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import type { Request, Response } from 'express';
import {
  CONTENT_SECURITY_POLICY,
  DEFAULT_PROXY_TIMEOUT_MS,
  getAllowedHosts,
  getBackendOrigin,
  LONG_PROXY_TIMEOUT_MS,
  MAX_PROXY_BODY_BYTES,
  proxyToBackend,
  resolveApiProxyTimeoutMs,
  stripTrackingParams,
} from './server';

function createMockRes(): {
  res: Response;
  statusCode: () => number;
  headers: () => Record<string, string | string[]>;
  body: () => unknown;
} {
  let code = 200;
  const hdrs: Record<string, string | string[]> = {};
  let payload: unknown;

  const res = {
    status(c: number) {
      code = c;
      return res;
    },
    setHeader(k: string, v: string | string[]) {
      hdrs[k.toLowerCase()] = v;
      return res;
    },
    send(b: Buffer) {
      payload = b.toString('utf8');
      return res;
    },
    json(b: unknown) {
      payload = b;
      return res;
    },
  } as unknown as Response;

  return {
    res,
    statusCode: () => code,
    headers: () => hdrs,
    body: () => payload,
  };
}

describe('SSR Server Proxy & Security', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env['NG_ALLOWED_HOSTS'];
    delete process.env['BACKEND_ORIGIN'];
  });

  it('strips tracking params and forwards clean path without /api prefix or x-forwarded-* headers', async () => {
    process.env['BACKEND_ORIGIN'] = 'http://localhost:8000';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const req = Readable.from([]) as unknown as Request;
    req.method = 'GET';
    req.headers = { 'x-forwarded-for': '1.2.3.4', accept: 'application/json' };

    const mock = createMockRes();
    const targetPath = stripTrackingParams('/home/summary?utm_source=ig');
    await proxyToBackend(req, mock.res, targetPath);

    expect(mock.statusCode()).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:8000/home/summary');
    const forwardedHeaders = init?.headers as Headers;
    expect(forwardedHeaders.has('x-forwarded-for')).toBe(false);
    expect(forwardedHeaders.get('accept')).toBe('application/json');
  });

  it('returns 413 Payload Too Large when proxy body exceeds MAX_PROXY_BODY_BYTES', async () => {
    process.env['BACKEND_ORIGIN'] = 'http://localhost:8000';
    const fetchMock = vi.spyOn(globalThis, 'fetch');

    const oversized = Buffer.alloc(MAX_PROXY_BODY_BYTES + 1024, 'a');
    const req = Readable.from([oversized]) as unknown as Request;
    req.method = 'POST';
    req.headers = { 'content-type': 'application/json' };

    const mock = createMockRes();
    await proxyToBackend(req, mock.res, '/teen-bases/requests');

    expect(mock.statusCode()).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('logs error and returns 503 RFC 9457 when upstream fails', async () => {
    process.env['BACKEND_ORIGIN'] = 'http://localhost:8000';
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const req = Readable.from([]) as unknown as Request;
    req.method = 'GET';
    req.headers = {};

    const mock = createMockRes();
    await proxyToBackend(req, mock.res, '/articles/');

    expect(mock.statusCode()).toBe(503);
    expect((mock.body() as { status: number }).status).toBe(503);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('uses extended timeout for Drive folder import and default timeout for other /api paths', () => {
    expect(resolveApiProxyTimeoutMs('/admin/bundles/import-drive-folder')).toBe(
      LONG_PROXY_TIMEOUT_MS,
    );
    expect(resolveApiProxyTimeoutMs('/admin/bundles/import-drive-folder?dry_run=1')).toBe(
      LONG_PROXY_TIMEOUT_MS,
    );
    expect(resolveApiProxyTimeoutMs('/admin/bundles/bnd-123/regenerate-zip')).toBe(
      LONG_PROXY_TIMEOUT_MS,
    );
    expect(resolveApiProxyTimeoutMs('/admin/bundles/import-drive-folder/')).toBe(
      LONG_PROXY_TIMEOUT_MS,
    );
    expect(resolveApiProxyTimeoutMs('/admin/bundles/bnd-123/regenerate-zip/')).toBe(
      LONG_PROXY_TIMEOUT_MS,
    );
    expect(LONG_PROXY_TIMEOUT_MS).toBeGreaterThanOrEqual(120_000);
    expect(resolveApiProxyTimeoutMs('/articles/')).toBe(DEFAULT_PROXY_TIMEOUT_MS);
    expect(resolveApiProxyTimeoutMs('/admin/bundles')).toBe(DEFAULT_PROXY_TIMEOUT_MS);
    expect(DEFAULT_PROXY_TIMEOUT_MS).toBe(15_000);
  });

  it('includes localhost, custom domain, App Hosting and Cloud Run hosts in getAllowedHosts()', () => {
    const hosts = getAllowedHosts();
    expect(hosts).toContain('localhost');
    expect(hosts).toContain('127.0.0.1');
    expect(hosts).toContain('lamed148.com.br');
    expect(hosts).toContain('www.lamed148.com.br');
    expect(hosts).toContain('lamed-frontend--lamed-148.us-central1.hosted.app');
    expect(hosts).toContain('lamed-frontend-957958728332.us-central1.run.app');

    process.env['NG_ALLOWED_HOSTS'] = '   ';
    expect(getAllowedHosts()).toContain('lamed148.com.br');

    process.env['NG_ALLOWED_HOSTS'] = 'preview.lamed148.com.br, localhost';
    expect(getAllowedHosts()).toEqual(['preview.lamed148.com.br', 'localhost']);
  });

  it('returns default production origin and strips trailing slashes in getBackendOrigin()', () => {
    expect(getBackendOrigin()).toBe('https://lamed-backend-oodcsi22wa-rj.a.run.app');

    process.env['BACKEND_ORIGIN'] = 'https://api.example.com///';
    expect(getBackendOrigin()).toBe('https://api.example.com');
  });

  it('allows Adobe Typekit (Caecilia) stylesheets and fonts in Content-Security-Policy', () => {
    expect(CONTENT_SECURITY_POLICY).toContain(
      "style-src 'self' 'unsafe-inline' https://use.typekit.net https://p.typekit.net",
    );
    expect(CONTENT_SECURITY_POLICY).toContain("font-src 'self' https: data:");
  });

  it('allows Firebase Auth, Analytics, PostHog and VLibras endpoints in Content-Security-Policy', () => {
    expect(CONTENT_SECURITY_POLICY).toContain("default-src 'self'");
    expect(CONTENT_SECURITY_POLICY).toContain(
      "connect-src 'self' https://identitytoolkit.googleapis.com",
    );
    expect(CONTENT_SECURITY_POLICY).toContain('https://www.google-analytics.com');
    expect(CONTENT_SECURITY_POLICY).toContain('https://us.i.posthog.com');
    expect(CONTENT_SECURITY_POLICY).toContain('https://us-assets.i.posthog.com');
    expect(CONTENT_SECURITY_POLICY).toContain('https://vlibras.gov.br');
    expect(CONTENT_SECURITY_POLICY).toContain('https://*.vlibras.gov.br');
    expect(CONTENT_SECURITY_POLICY).toContain(
      'frame-src https://www.youtube-nocookie.com https://vlibras.gov.br https://*.vlibras.gov.br',
    );
    expect(CONTENT_SECURITY_POLICY).toContain("worker-src 'self' blob:");
    expect(CONTENT_SECURITY_POLICY).toContain("'wasm-unsafe-eval'");
  });
});
