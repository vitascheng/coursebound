import { createHmac, timingSafeEqual } from 'node:crypto';

export function codeDigest(kind: string, ...values: string[]) {
  const key = process.env.SESSION_SECRET;
  if (!key) throw new Error('Session security configuration is required');
  return createHmac('sha256', key).update(JSON.stringify([kind, ...values])).digest('hex');
}
export function matchesCodeDigest(stored: string | null, expected: string) {
  return !!stored && /^[a-f0-9]{64}$/.test(stored) && timingSafeEqual(Buffer.from(stored, 'hex'), Buffer.from(expected, 'hex'));
}
