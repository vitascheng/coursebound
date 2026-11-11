export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type PageCursor = { at: Date; id: string };
export function decodeCursor(value: unknown): PageCursor | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > 512) throw new Error('Invalid page cursor');
  try {
    const parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (typeof parsed.at !== 'string' || typeof parsed.id !== 'string' || !UUID_PATTERN.test(parsed.id)) throw new Error();
    const at = new Date(parsed.at);
    if (!Number.isFinite(at.getTime())) throw new Error();
    return { at, id: parsed.id };
  } catch { throw new Error('Invalid page cursor'); }
}
export function encodeCursor(row: { createdAt: Date; id: string }): string {
  return Buffer.from(JSON.stringify({ at: row.createdAt.toISOString(), id: row.id })).toString('base64url');
}
const limits = new Map<string, { since: number; count: number }>();
export function permitClassroomAction(key: string, limit: number, now = Date.now()): boolean {
  if (limits.size > 10000) {
    for (const [id, bucket] of limits) if (now - bucket.since >= 60000) limits.delete(id);
    if (limits.size > 10000 && !limits.has(key)) return false;
  }
  const bucket = limits.get(key);
  if (!bucket || now - bucket.since >= 60000) { limits.set(key, { since: now, count: 1 }); return true; }
  if (bucket.count >= limit) return false;
  bucket.count++;
  return true;
}
