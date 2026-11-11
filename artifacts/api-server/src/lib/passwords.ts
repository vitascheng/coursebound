import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const N = 65536, r = 8, p = 1, LENGTH = 64;
let active = 0;
export class PasswordCapacityError extends Error {}
async function derive(password: string, salt: Buffer): Promise<Buffer> {
  if (active >= 3) throw new PasswordCapacityError('Please wait a moment before trying again.');
  active++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, LENGTH, { N, r, p, maxmem: 128 * 1024 * 1024 }, (error, key) => error ? reject(error) : resolve(key));
    });
  } finally { active--; }
}
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$v1$${salt.toString('base64url')}$${key.toString('base64url')}`;
}
export async function verifyPassword(password: string, encoded?: string | null): Promise<boolean> {
  const parts = encoded?.split('$');
  const valid = parts?.length === 4 && parts[0] === 'scrypt' && parts[1] === 'v1'
    && /^[A-Za-z0-9_-]{22}$/.test(parts[2]) && /^[A-Za-z0-9_-]{86}$/.test(parts[3]);
  // Unknown/locked users do the same expensive work as known users.
  const salt = valid ? Buffer.from(parts[2], 'base64url') : Buffer.alloc(16);
  const expected = valid ? Buffer.from(parts[3], 'base64url') : Buffer.alloc(LENGTH);
  const actual = await derive(password, salt);
  return timingSafeEqual(actual, expected) && !!valid;
}
