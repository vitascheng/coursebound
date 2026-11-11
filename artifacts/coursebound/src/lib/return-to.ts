const AUTH_ROUTES = ['/login', '/register', '/account/password', '/forgot-password'];

export function appBase(): string {
  return import.meta.env.BASE_URL.replace(/\/$/, '');
}

/** Returns a safe app-local path (without base), or '/' when the value is unsafe. */
export function safeReturnTo(raw: string | null | undefined): string {
  if (!raw || raw.length > 512) return '/';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return '/';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/';
  let path = raw;
  const base = appBase();
  if (base && (path === base || path.startsWith(base + '/') || path.startsWith(base + '?'))) path = path.slice(base.length) || '/';
  if (!path.startsWith('/') || path.startsWith('//')) return '/';
  let url: URL;
  try { url = new URL(path, 'https://coursebound.invalid'); } catch { return '/'; }
  if (url.origin !== 'https://coursebound.invalid') return '/';
  const p = url.pathname.toLowerCase();
  if (p === '/api' || p.startsWith('/api/')) return '/';
  if (AUTH_ROUTES.some((r) => p === r || p.startsWith(r + '/'))) return '/';
  return url.pathname + url.search;
}

export function readReturnTo(search: string): string {
  return safeReturnTo(new URLSearchParams(search).get('returnTo'));
}

/** Full-page navigation to an app-local path, replacing history so no form page lingers. */
export function goTo(path: string) {
  window.location.replace(appBase() + safeReturnTo(path));
}

export function withReturn(route: string, returnTo: string) {
  return returnTo === '/' ? route : `${route}?returnTo=${encodeURIComponent(returnTo)}`;
}

/** Trusted fixed-route navigation to the password-change page, carrying a sanitized post-change destination. */
export function goToPasswordChange(returnTo: string) {
  window.location.replace(appBase() + withReturn('/account/password', safeReturnTo(returnTo)));
}
