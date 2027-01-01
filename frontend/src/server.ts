import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express, { type NextFunction, type Request, type Response } from 'express';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TRACKING_PARAM_EXACT = new Set(['fbclid', 'igshid', 'gclid']);
const SEO_PROXY_PATHS = new Set([
  '/sitemap.xml',
  '/rss.xml',
  '/llms.txt',
  '/llms-full.txt',
]);
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

export const MAX_PROXY_BODY_BYTES = 16 * 1024 * 1024;
export const DEFAULT_PROXY_TIMEOUT_MS = 15_000;
export const LONG_PROXY_TIMEOUT_MS = 180_000;

const LONG_PROXY_TIMEOUT_PATHS = new Set([
  '/admin/bundles/import-drive-folder',
]);
const REGENERATE_ZIP_PATH_RE = /^\/admin\/bundles\/[^/]+\/regenerate-zip$/;

export function resolveApiProxyTimeoutMs(targetPath: string): number {
  const queryIndex = targetPath.indexOf('?');
  const rawPathname = queryIndex === -1 ? targetPath : targetPath.slice(0, queryIndex);
  const pathname = rawPathname.replace(/\/+$/, '') || '/';
  return LONG_PROXY_TIMEOUT_PATHS.has(pathname) || REGENERATE_ZIP_PATH_RE.test(pathname)
    ? LONG_PROXY_TIMEOUT_MS
    : DEFAULT_PROXY_TIMEOUT_MS;
}

const BLOCKED_PROXY_HEADERS = new Set([
  ...HOP_BY_HOP_HEADERS,
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
  'forwarded',
]);

export class PayloadTooLargeError extends Error {
  constructor() {
    super('Request body exceeds maximum allowed proxy payload size.');
    this.name = 'PayloadTooLargeError';
  }
}

export function getAllowedHosts(): string[] {
  const raw =
    process.env['NG_ALLOWED_HOSTS']?.trim() ||
    'localhost,127.0.0.1,lamed148.com.br,www.lamed148.com.br,lamed-frontend--lamed-148.us-central1.hosted.app,lamed-frontend-957958728332.us-central1.run.app';
  return raw
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
}

export function getSiteOrigin(): string {
  return (process.env['SITE_ORIGIN'] ?? 'https://lamed148.com.br').replace(/\/+$/, '');
}

export function getBackendOrigin(): string {
  return (
    process.env['BACKEND_ORIGIN'] ?? 'https://lamed-backend-oodcsi22wa-rj.a.run.app'
  ).replace(/\/+$/, '');
}

/**
 * Remove query params de tracking (?utm_*, ?fbclid, ?igshid, ?gclid)
 * para maximizar cache hit rate no SSR/CDN sem quebrar parâmetros funcionais.
 */
export function stripTrackingParams(rawUrl: string): string {
  const queryIndex = rawUrl.indexOf('?');
  if (queryIndex === -1) {
    return rawUrl;
  }

  const pathname = rawUrl.slice(0, queryIndex) || '/';
  const search = rawUrl.slice(queryIndex + 1);
  const params = new URLSearchParams(search);
  let changed = false;

  for (const key of Array.from(params.keys())) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAM_EXACT.has(lower)) {
      params.delete(key);
      changed = true;
    }
  }

  if (!changed) {
    return rawUrl;
  }

  const normalizedSearch = params.toString();
  return normalizedSearch ? `${pathname}?${normalizedSearch}` : pathname;
}

export function buildRobotsTxt(siteOrigin: string): string {
  const aiBots = [
    'GPTBot',
    'ChatGPT-User',
    'PerplexityBot',
    'ClaudeBot',
    'Anthropic-AI',
    'Google-Extended',
  ];

  const blocks = [
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /admin/',
      'Disallow: /api/',
    ].join('\n'),
    ...aiBots.map((bot) =>
      [
        `User-agent: ${bot}`,
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /admin/',
        'Disallow: /api/',
      ].join('\n'),
    ),
    `Sitemap: ${siteOrigin}/sitemap.xml`,
    `# LLMs: ${siteOrigin}/llms.txt`,
    `# LLMs-Full: ${siteOrigin}/llms-full.txt`,
  ];

  return `${blocks.join('\n\n')}\n`;
}

async function readRawBody(req: Request): Promise<Uint8Array | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') {
    return undefined;
  }

  const contentLengthHeader = req.headers['content-length'];
  const declaredLength =
    typeof contentLengthHeader === 'string' ? Number.parseInt(contentLengthHeader, 10) : NaN;
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PROXY_BODY_BYTES) {
    throw new PayloadTooLargeError();
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk);
    totalBytes += buf.byteLength;
    if (totalBytes > MAX_PROXY_BODY_BYTES) {
      throw new PayloadTooLargeError();
    }
    chunks.push(buf);
  }

  if (chunks.length === 0) {
    return undefined;
  }

  return new Uint8Array(Buffer.concat(chunks));
}

function copyRequestHeaders(req: Request): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (!value || BLOCKED_PROXY_HEADERS.has(key.toLowerCase())) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else {
      headers.set(key, value);
    }
  }
  return headers;
}

function writeUpstreamResponseHeaders(upstream: globalThis.Response, res: Response): void {
  const setCookies =
    typeof upstream.headers.getSetCookie === 'function'
      ? upstream.headers.getSetCookie()
      : [];

  upstream.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower) || lower === 'set-cookie') {
      return;
    }
    res.setHeader(key, value);
  });

  if (setCookies.length > 0) {
    res.setHeader('Set-Cookie', setCookies);
  }
}

export async function proxyToBackend(
  req: Request,
  res: Response,
  targetPath: string,
  options: { timeoutMs?: number; defaultCacheControl?: string } = {},
): Promise<void> {
  const backendOrigin = getBackendOrigin();
  const targetUrl = `${backendOrigin}${targetPath}`;
  const timeoutMs = options.timeoutMs ?? 15_000;

  try {
    const body = await readRawBody(req);
    const headers = copyRequestHeaders(req);

    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: body as BodyInit | undefined,
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'manual',
    });

    res.status(upstream.status);
    writeUpstreamResponseHeaders(upstream, res);

    if (upstream.status >= 500) {
      res.setHeader('Cache-Control', 'no-store');
    } else if (
      upstream.status === 200 &&
      options.defaultCacheControl &&
      !upstream.headers.has('cache-control')
    ) {
      res.setHeader('Cache-Control', options.defaultCacheControl);
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    res.send(buffer);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      res.status(413);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/problem+json; charset=utf-8');
      res.json({
        type: 'https://lamed148.com.br/problems/payload-too-large',
        title: 'Payload Too Large',
        status: 413,
        detail: 'Request body exceeds 16 MiB limit.',
      });
      return;
    }

    const reason = err instanceof Error ? err.message : 'Unknown upstream error';
    console.error(`[SSR Proxy Error] path=${targetPath} reason=${reason}`);
    res.status(503);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/problem+json; charset=utf-8');
    res.json({
      type: 'about:blank',
      title: 'Service Unavailable',
      status: 503,
      detail: 'Upstream backend service is temporarily unavailable.',
    });
  }
}

export interface CreateAppOptions {
  angularApp?: {
    handle(req: Request): Promise<globalThis.Response | null>;
  };
}

// TODO(csp): restringir https://cdn.jsdelivr.net ao prefixo exato do redirect 302 do VLibras após validar na aba Network em produção.
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; img-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://www.googletagmanager.com https://us-assets.i.posthog.com https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://use.typekit.net https://p.typekit.net https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net; font-src 'self' https: data:; connect-src 'self' https://identitytoolkit.googleapis.com https://www.google-analytics.com https://analytics.google.com https://*.google-analytics.com https://*.analytics.google.com https://us.i.posthog.com https://us-assets.i.posthog.com https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net blob: data:; worker-src 'self' blob:; frame-src https://www.youtube-nocookie.com https://vlibras.gov.br https://*.vlibras.gov.br; frame-ancestors 'none'; object-src 'none'; base-uri 'self'";

export function createApp(options: CreateAppOptions = {}): express.Express {
  const serverDistFolder = dirname(fileURLToPath(import.meta.url));
  const browserDistFolder = resolve(serverDistFolder, '../browser');

  const app = express();
  const angularApp =
    options.angularApp ??
    new AngularNodeAppEngine({
      allowedHosts: getAllowedHosts(),
    });

  app.disable('x-powered-by');

  // Security headers baseline
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Normalize tracking query params before SSR/proxy routing
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const normalized = stripTrackingParams(req.url);
    if (normalized !== req.url) {
      req.url = normalized;
    }
    next();
  });

  // Legacy route 301 redirect
  app.get(['/bases-adolescentes', '/bases-adolescentes/'], (_req: Request, res: Response) => {
    res.redirect(301, '/abracos');
  });

  // Local robots.txt allowing AI search bots and blocking /admin & /api/
  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildRobotsTxt(getSiteOrigin()));
  });

  // SEO/GEO endpoints proxied from FastAPI backend under primary domain
  app.get(Array.from(SEO_PROXY_PATHS), (req: Request, res: Response) => {
    void proxyToBackend(req, res, req.path, {
      timeoutMs: 8_000,
      defaultCacheControl: 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600',
    });
  });

  // Same-origin proxy /api/* -> Cloud Run FastAPI backend (strip /api prefix via req.url)
  app.use('/api', (req: Request, res: Response) => {
    const normalizedPath = stripTrackingParams(req.url);
    void proxyToBackend(req, res, normalizedPath, {
      timeoutMs: resolveApiProxyTimeoutMs(normalizedPath),
    });
  });

  // Static files from /browser (1y for hashed chunks, 1h for unhashed /assets/*)
  app.use(
    express.static(browserDistFolder, {
      maxAge: '1y',
      index: false,
      redirect: false,
      setHeaders: (res, filePath) => {
        if (filePath.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
      },
    }),
  );

  // Angular SSR handler for all remaining routes
  app.use('/**', (req: Request, res: Response, next: NextFunction) => {
    angularApp
      .handle(req)
      .then((response) => {
        if (!response) {
          next();
          return;
        }

        if (response.status >= 500) {
          res.setHeader('Cache-Control', 'no-store');
        } else if (
          response.status === 200 &&
          !req.path.startsWith('/admin') &&
          !response.headers.has('Cache-Control')
        ) {
          res.setHeader(
            'Cache-Control',
            'public, max-age=60, s-maxage=300, stale-while-revalidate=3600',
          );
        }

        writeResponseToNodeResponse(response, res);
      })
      .catch(next);
  });

  return app;
}

let cachedApp: express.Express | undefined;
function getApp(): express.Express {
  if (!cachedApp) {
    cachedApp = createApp();
  }
  return cachedApp;
}

if (isMainModule(import.meta.url)) {
  const port = Number(process.env['PORT'] ?? 4000);
  getApp().listen(port, () => {
    console.log(`Lamed SSR server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler((req, res, next) =>
  getApp()(req as Request, res as Response, next as NextFunction),
);
