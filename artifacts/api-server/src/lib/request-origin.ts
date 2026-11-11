import type { Request } from 'express';

export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || /[\\\u0000-\u0020]/.test(value)) return '/';
  try {
    const url = new URL(value, 'https://return.invalid');
    if (url.origin !== 'https://return.invalid' || url.pathname.startsWith('/api/')) return '/';
    return url.pathname + url.search + url.hash;
  } catch { return '/'; }
}

export function requestOrigin(req: Request): string {
  const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol;
  const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host');
  if (!host || !['https', 'http'].includes(proto) || /[\\/@\s]/.test(host)) throw new Error('Invalid request origin');
  const url = new URL(`${proto}://${host}`);
  const configured = [process.env.REPLIT_DEV_DOMAIN, ...(process.env.REPLIT_DOMAINS || '').split(',')].filter(Boolean);
  const local = process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (configured.length && !local && !configured.includes(url.host)) throw new Error('Unrecognized request host');
  return url.origin;
}
