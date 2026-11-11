import { randomBytes } from 'node:crypto';
import type { AuthUser } from '@workspace/api-zod';
import { db, sessionsTable, type User } from '@workspace/db';
import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';

export const SESSION_COOKIE = 'sid';
export const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
const CHANGE_PASSWORD_TTL = 10 * 60 * 1000;
export interface SessionData { kind: 'password-v1'; userId: string; credentialVersion: number }
type SessionUser = Pick<User, 'id' | 'credentialVersion' | 'mustChangePassword'>;
type Executor = Pick<typeof db, 'insert' | 'delete'>;
export function authUser(user: Pick<User, 'id' | 'andrewId' | 'role' | 'mustChangePassword'>): AuthUser {
  if (!user.andrewId) throw new Error('Local account identity is missing');
  return { id: user.id, andrewId: user.andrewId, role: user.role, mustChangePassword: user.mustChangePassword };
}
export async function createSession(user: SessionUser, executor: Executor = db): Promise<string> {
  const sid = randomBytes(32).toString('hex');
  const data: SessionData = { kind: 'password-v1', userId: user.id, credentialVersion: user.credentialVersion };
  await executor.insert(sessionsTable).values({ sid, sess: data as unknown as Record<string, unknown>, expire: new Date(Date.now() + (user.mustChangePassword ? CHANGE_PASSWORD_TTL : SESSION_TTL)) });
  return sid;
}
export async function deleteSession(sid: string, executor: Executor = db) {
  if (/^[a-f0-9]{64}$/.test(sid)) await executor.delete(sessionsTable).where(eq(sessionsTable.sid, sid));
}
export async function getSession(sid: string): Promise<SessionData | null> {
  if (!/^[a-f0-9]{64}$/.test(sid)) return null;
  const [row] = await db.select().from(sessionsTable).where(eq(sessionsTable.sid, sid));
  const data = row?.sess as Record<string, unknown> | null | undefined;
  if (!row || row.expire <= new Date() || data?.kind !== 'password-v1' || typeof data.userId !== 'string'
    || typeof data.credentialVersion !== 'number' || !Number.isSafeInteger(data.credentialVersion) || data.credentialVersion < 1) {
    if (row) await deleteSession(sid);
    return null;
  }
  return { kind: 'password-v1', userId: data.userId, credentialVersion: data.credentialVersion };
}
export function getSessionId(req: Request): string | undefined {
  const header = req.get('authorization');
  const sid = header?.startsWith('Bearer ') ? header.slice(7) : req.cookies?.[SESSION_COOKIE];
  return typeof sid === 'string' ? sid : undefined;
}
export function setSessionCookie(res: Response, sid: string, user: Pick<User, 'mustChangePassword'>) {
  res.cookie(SESSION_COOKIE, sid, { path: '/', httpOnly: true, secure: true, sameSite: 'lax', maxAge: user.mustChangePassword ? CHANGE_PASSWORD_TTL : SESSION_TTL });
}
export async function clearSession(res: Response, sid?: string) {
  if (sid) await deleteSession(sid);
  res.clearCookie(SESSION_COOKIE, { path: '/', httpOnly: true, secure: true, sameSite: 'lax' });
}
