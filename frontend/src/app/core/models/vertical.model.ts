export type Vertical = 'adolescentes' | 'exploradores';

export const DEFAULT_VERTICAL: Vertical = 'adolescentes';

const DUMMY_ORIGIN = 'https://lamed148.com.br';

function normalizeRoutePathname(urlOrPath: string): string {
  const raw = urlOrPath.trim();
  if (!raw) {
    return '/';
  }

  try {
    const collapsed = raw.replace(/^\/+/, '/');
    const normalizedInput =
      collapsed.startsWith('http://') ||
      collapsed.startsWith('https://') ||
      collapsed.startsWith('/')
        ? collapsed
        : `/${collapsed}`;
    const rawPathname = new URL(normalizedInput, DUMMY_ORIGIN).pathname;
    let decoded = rawPathname;
    try {
      decoded = decodeURIComponent(rawPathname);
    } catch {
      decoded = rawPathname;
    }
    return decoded.replace(/^\/+/, '/').toLowerCase() || '/';
  } catch {
    return '/';
  }
}

export function isExploradoresPath(urlOrPath: string): boolean {
  if (!urlOrPath.trim()) {
    return false;
  }
  const pathname = normalizeRoutePathname(urlOrPath);
  return pathname === '/exploradores' || pathname.startsWith('/exploradores/');
}

export function isAdminPath(urlOrPath: string): boolean {
  if (!urlOrPath.trim()) {
    return false;
  }
  const pathname = normalizeRoutePathname(urlOrPath);
  return pathname === '/admin' || pathname.startsWith('/admin/');
}
