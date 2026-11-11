/** Pure link policy for class updates. No React, no env access: safe to unit test directly. */

export type SafeLink = { href: string; external: boolean };

/** Normalise a Vite BASE_URL-style value ("/", "/app/", "") to "" or "/app". */
export function normalizeBasePath(base: string | null | undefined): string {
  const b = (base ?? '').trim().replace(/\/+$/, '');
  return b === '' || b === '/' ? '' : b.startsWith('/') ? b : `/${b}`;
}

/**
 * Accepts only:
 * - absolute http:/https: URLs with a host (returned normalised, external)
 * - app-internal paths starting with a single "/" (prefixed with basePath unless already prefixed)
 * Rejects protocol-relative, javascript:, data:, blob:, file:, any other scheme, relative paths,
 * whitespace/control characters, backslashes, and percent-encoded slashes/backslashes at the path start.
 */
export function safeLink(raw: string | null | undefined, basePath = ''): SafeLink | null {
  if (typeof raw !== 'string') return null;
  const url = raw.trim();
  // eslint-disable-next-line no-control-regex
  if (!url || /[\u0000-\u001f\u007f\s\\]/.test(url)) return null;
  const base = normalizeBasePath(basePath);
  if (url.startsWith('/')) {
    if (url.startsWith('//') || /^\/%(2f|5c)/i.test(url)) return null;
    let path: string;
    try { path = decodeURIComponent(url.split(/[?#]/)[0]); } catch { return null; }
    if (path.includes('\\') || path.split('/').some(part => part === '.' || part === '..')) return null;
    if (base && (url === base || url.startsWith(`${base}/`) || url.startsWith(`${base}?`) || url.startsWith(`${base}#`))) return { href: url, external: false };
    return { href: `${base}${url}`, external: false };
  }
  let parsed: URL;
  try { parsed = new URL(url); } catch { return null; }
  if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || !parsed.hostname) return null;
  if (!/^https?:\/\//i.test(url)) return null;
  return { href: parsed.href, external: true };
}

/** Extracts link targets from Markdown inline links, autolinks and reference definitions. */
export function findLinkTargets(md: string): string[] {
  const out: string[] = [];
  const patterns = [
    /\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/g,
    /<([a-zA-Z][a-zA-Z0-9+.-]*:[^>\s]*)>/g,
    /^\s*\[[^\]]+\]:\s*<?(\S+?)>?(?:\s|$)/gm,
  ];
  for (const re of patterns) { let m: RegExpExecArray | null; while ((m = re.exec(md))) out.push(m[1]); }
  return out;
}

/** Link targets in the Markdown that safeLink would reject. */
export function unsafeLinks(md: string, basePath = ''): string[] {
  return [...new Set(findLinkTargets(md).filter((t) => !safeLink(t, basePath)))];
}
