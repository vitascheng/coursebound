import { Router, type IRouter, type Request, type Response } from 'express';
import { ChangeAccountPasswordBody, GetCurrentAuthUserResponse, SignInAccountBody } from '@workspace/api-zod';
import { db, sessionsTable, usersTable } from '@workspace/db';
import { eq, sql } from 'drizzle-orm';
import { authUser, clearSession, createSession, deleteSession, getSessionId, setSessionCookie } from '../lib/auth';
import { requireSameOrigin } from '../lib/classroom-access';
import { hashPassword, PasswordCapacityError, verifyPassword } from '../lib/passwords';
import { consumeAuthLimit } from '../lib/auth-rate-limits';
import recoveryRouter from './password-recovery';
import registrationRouter from './email-registration';

const router: IRouter = Router();
router.use('/auth', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'POST' && !req.is('application/json')) { res.status(415).json({ error: 'Send account requests as JSON.' }); return; }
  requireSameOrigin(req, res, next);
});
const credentials = (body: unknown) => {
  const input = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  return { ...input, andrewId: typeof input.andrewId === 'string' ? input.andrewId.trim().toLowerCase() : input.andrewId };
};
router.use('/auth', recoveryRouter);
router.use('/auth', registrationRouter);
async function allow(req: Request, res: Response, operation: string, andrewId: string) {
  const windowMs = 15 * 60 * 1000;
  for (const [kind, identity, count] of [
    [`${operation}:ip`, req.ip ?? 'unknown', 200],
    [`${operation}:id`, andrewId, operation === 'register' ? 5 : 15],
  ] as const) {
    const result = await consumeAuthLimit(kind, identity, count, windowMs);
    if (!result.allowed) { res.set('Retry-After', String(result.retryAfter)).status(429).json({ error: 'Too many account attempts. Please wait before trying again.' }); return false; }
  }
  return true;
}
function capacity(error: unknown, res: Response) {
  if (!(error instanceof PasswordCapacityError)) return false;
  res.set('Retry-After', '2').status(429).json({ error: 'Sign-in is busy. Please try again in a moment.' });
  return true;
}
router.get('/auth/user', (req, res) => { res.json(GetCurrentAuthUserResponse.parse({ user: req.user ?? null })); });

router.post('/auth/login', async (req, res) => {
  const parsed = SignInAccountBody.safeParse(credentials(req.body));
  if (!parsed.success) { res.status(400).json({ error: 'Enter your Andrew ID and password.' }); return; }
  const input = parsed.data;
  if (!await allow(req, res, 'login', input.andrewId)) return;
  try {
    const [initial] = await db.select().from(usersTable).where(eq(usersTable.andrewId, input.andrewId));
    if (!await verifyPassword(input.password, initial?.passwordHash) || !initial?.passwordHash) {
      res.status(401).json({ error: 'Andrew ID or password is incorrect.' }); return;
    }
    const result = await db.transaction(async tx => {
      const [user] = await tx.select().from(usersTable).where(eq(usersTable.id, initial.id)).for('update');
      if (!user || user.passwordHash !== initial.passwordHash || user.credentialVersion !== initial.credentialVersion) return null;
      const oldSid = getSessionId(req); if (oldSid) await deleteSession(oldSid, tx);
      return { user, sid: await createSession(user, tx) };
    });
    if (!result) { res.status(401).json({ error: 'Andrew ID or password is incorrect.' }); return; }
    setSessionCookie(res, result.sid, result.user);
    res.json(GetCurrentAuthUserResponse.parse({ user: authUser(result.user) }));
  } catch (error) { if (!capacity(error, res)) throw error; }
});

router.post('/auth/logout', async (req, res) => { await clearSession(res, getSessionId(req)); res.status(204).end(); });

router.post('/auth/password', async (req, res) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: 'Please log in before changing your password.' }); return; }
  const parsed = ChangeAccountPasswordBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Enter your current password and a new password.' }); return; }
  if (parsed.data.expectedAccountId !== req.user.id) {
    res.status(409).json({ error: 'The signed-in account changed. Please sign in again before changing a password.' }); return;
  }
  const [initial] = await db.select().from(usersTable).where(eq(usersTable.id, req.user.id));
  if (!initial?.passwordHash || !initial.andrewId) { res.status(401).json({ error: 'Please sign in again.' }); return; }
  const input = parsed.data, minimum = initial.role === 'instructor' ? 12 : 8;
  if (input.newPassword.length < minimum || !input.newPassword.trim() || input.newPassword === input.currentPassword) {
    res.status(400).json({ error: `Choose a different password of ${minimum}–128 characters.` }); return;
  }
  if (!await allow(req, res, 'password', initial.andrewId)) return;
  try {
    if (!await verifyPassword(input.currentPassword, initial.passwordHash)) { res.status(401).json({ error: 'Current password is incorrect.' }); return; }
    const passwordHash = await hashPassword(input.newPassword);
    const result = await db.transaction(async tx => {
      const [current] = await tx.select().from(usersTable).where(eq(usersTable.id, initial.id)).for('update');
      if (!current || current.passwordHash !== initial.passwordHash || current.credentialVersion !== initial.credentialVersion || current.role !== initial.role) return null;
      const [user] = await tx.update(usersTable).set({ passwordHash, mustChangePassword: false, credentialVersion: current.credentialVersion + 1 }).where(eq(usersTable.id, current.id)).returning();
      await tx.delete(sessionsTable).where(sql`${sessionsTable.sess}->>'userId' = ${current.id}`);
      return { user, sid: await createSession(user, tx) };
    });
    if (!result) { res.status(409).json({ error: 'Your account changed during this request. Please sign in again.' }); return; }
    setSessionCookie(res, result.sid, result.user);
    res.json(GetCurrentAuthUserResponse.parse({ user: authUser(result.user) }));
  } catch (error) { if (!capacity(error, res)) throw error; }
});
// Old provider URLs must never re-create accounts or redirect to a provider.
for (const path of ['/login', '/callback', '/logout']) router.get(path, (_req, res) => {
  res.set('Cache-Control', 'no-store').status(410).json({ error: 'Use the Andrew ID login page.' });
});
export default router;
