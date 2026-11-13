import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { db, emailRegistrationsTable as registrations, usersTable, chatSharingTable, type EmailRegistration } from '@workspace/db';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { StudentRegistration } from '@workspace/api-zod';
import { createSession } from './auth';
import { hashPassword } from './passwords';
import { recoveryMail } from './recovery-mail';
import { codeDigest as digest, matchesCodeDigest as matches } from './mail-code-security';

export class RegistrationError extends Error {
  constructor(public status: 400 | 403 | 409, message: string) { super(message); }
}
const invalidGrant = () => new RegistrationError(403, 'Registration authorization is invalid, expired or already used. Request a new code.');
const existingAccount = () => new RegistrationError(409, 'This Andrew ID is already registered or reserved. Sign in or use password recovery.');
const usable = (row: EmailRegistration | undefined): row is EmailRegistration => !!row && row.delivery === 'sent' && !row.consumedAt;
let requests = 0;

export async function requestRegistration(andrewId: string) {
  const [existing] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.andrewId, andrewId));
  if (existing) throw existingAccount();
  await recoveryMail.ready();
  const id = randomUUID(), code = String(randomInt(0, 1000000)).padStart(6, '0');
  const identifierKey = digest('registration-identifier', andrewId);
  const row = await db.transaction(async tx => {
    // Serialize issuance/completion for an ID even before its account exists.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${identifierKey}, 0))`);
    const [current] = await tx.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.andrewId, andrewId));
    if (current) throw existingAccount();
    const now = new Date();
    await tx.update(registrations).set({ consumedAt: now }).where(and(eq(registrations.identifierKey, identifierKey), isNull(registrations.consumedAt)));
    const [inserted] = await tx.insert(registrations).values({
      id, identifierKey, codeHash: digest('registration-code', id, code), delivery: 'pending',
      expiresAt: new Date(now.getTime() + 600000),
    }).returning();
    return inserted;
  });
  try {
    await recoveryMail.sendCode({ andrewId, code, requestId: id, purpose: 'registration' });
    await db.update(registrations).set({ delivery: 'sent' }).where(eq(registrations.id, id));
  } catch (error) {
    await db.update(registrations).set({ delivery: 'failed', consumedAt: new Date() }).where(eq(registrations.id, id));
    throw error;
  }
  if (++requests % 32 === 0) await db.execute(sql`delete from ${registrations} where ${registrations.id} in
    (select ${registrations.id} from ${registrations} where ${registrations.expiresAt} < now() - interval '1 day' limit 256)`);
  return {
    requestId: id, expiresInSeconds: Math.max(1, Math.floor((row.expiresAt.getTime() - Date.now()) / 1000)), resendAfterSeconds: 60,
    message: 'A six-digit registration code was accepted by the email sender for your @andrew.cmu.edu mailbox. Use only the newest code.',
  };
}

export async function verifyRegistration(requestId: string, code: string) {
  const registrationToken = randomBytes(32).toString('hex');
  const result = await db.transaction(async tx => {
    const [row] = await tx.select().from(registrations).where(eq(registrations.id, requestId)).for('update');
    const now = new Date();
    if (!usable(row) || row.verifiedAt || row.expiresAt <= now || row.attempts >= 5) return null;
    const attempts = row.attempts + 1;
    if (!matches(row.codeHash, digest('registration-code', requestId, code))) {
      await tx.update(registrations).set({ attempts, ...(attempts >= 5 ? { consumedAt: now } : {}) }).where(eq(registrations.id, requestId));
      return null;
    }
    await tx.update(registrations).set({
      attempts, verifiedAt: now, authorizationHash: digest('registration-grant', requestId, registrationToken),
      authorizationExpiresAt: new Date(now.getTime() + 300000),
    }).where(eq(registrations.id, requestId));
    return { registrationToken, expiresInSeconds: 300 };
  });
  if (!result) throw new RegistrationError(400, 'The registration code is incorrect, expired, used or locked. Request a new code.');
  return result;
}

export async function completeRegistration(input: StudentRegistration) {
  if (input.password !== input.confirmPassword) throw new RegistrationError(400, 'The two passwords must match.');
  if (!input.password.trim() || input.password.length < 8 || input.password.length > 128) throw new RegistrationError(400, 'Use a password of 8–128 characters.');
  const identifierKey = digest('registration-identifier', input.andrewId);
  const grantHash = digest('registration-grant', input.requestId, input.registrationToken);
  const valid = (row: EmailRegistration | undefined): row is EmailRegistration => usable(row) && row.identifierKey === identifierKey
    && !!row.verifiedAt && !!row.authorizationExpiresAt && row.authorizationExpiresAt > new Date() && matches(row.authorizationHash, grantHash);
  const [initial] = await db.select().from(registrations).where(eq(registrations.id, input.requestId));
  if (!valid(initial)) throw invalidGrant();
  const passwordHash = await hashPassword(input.password);
  const result = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${identifierKey}, 0))`);
    const [row] = await tx.select().from(registrations).where(eq(registrations.id, input.requestId)).for('update');
    if (!valid(row)) throw invalidGrant();
    const [user] = await tx.insert(usersTable).values({
      andrewId: input.andrewId, passwordHash, role: 'student', mustChangePassword: false,
      credentialVersion: 1, emailVerifiedAt: row.verifiedAt,
    }).onConflictDoNothing().returning();
    await tx.update(registrations).set({ consumedAt: new Date() }).where(eq(registrations.id, row.id));
    if (!user) return null;
    // Recommendations are not permission: only future registrations get the
    // welcome review, and their full-chat sharing remains off until confirmation.
    await tx.insert(chatSharingTable).values({ userId: user.id, needsConfirmation: true });
    return { user, sid: await createSession(user, tx) };
  });
  if (!result) throw existingAccount();
  return result;
}
