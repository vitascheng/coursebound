import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { db, passwordRecoveriesTable as recoveries, sessionsTable, usersTable, type PasswordRecovery } from '@workspace/db';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { hashPassword, verifyPassword } from './passwords';
import { recoveryMail } from './recovery-mail';
import { codeDigest as digest, matchesCodeDigest as matches } from './mail-code-security';

export const CODE_TTL_SECONDS = 600, RESET_TTL_SECONDS = 300, RESEND_SECONDS = 60;
export class RecoveryError extends Error {
  constructor(public status: 400 | 403, message: string) { super(message); }
}
const invalidCode = () => new RecoveryError(400, 'The code is incorrect, expired, already used or has reached its attempt limit. Request a new code.');
const invalidReset = () => new RecoveryError(403, 'Password reset authorization expired or is no longer valid. Request a new code.');
function usable(row: PasswordRecovery | undefined): row is PasswordRecovery & { userId: string } {
  return !!row?.userId && row.delivery === 'sent' && !row.consumedAt;
}
let requests = 0;

export async function requestRecovery(andrewId: string) {
  // Check sender configuration for EVERY identifier, not only known users.
  await recoveryMail.ready();
  const requestId = randomUUID(), code = String(randomInt(0, 1000000)).padStart(6, '0');
  const identifierKey = digest('recovery-identifier', andrewId), now = new Date();
  const row = await db.transaction(async tx => {
    const [user] = await tx.select().from(usersTable).where(eq(usersTable.andrewId, andrewId)).for('update');
    const eligible = !!user?.passwordHash;
    await tx.update(recoveries).set({ consumedAt: now }).where(and(eq(recoveries.identifierKey, identifierKey), isNull(recoveries.consumedAt)));
    const [inserted] = await tx.insert(recoveries).values({
      id: requestId, identifierKey, userId: eligible ? user.id : null,
      credentialVersion: eligible ? user.credentialVersion : null,
      codeHash: digest('recovery-code', requestId, code), delivery: eligible ? 'pending' : 'ineligible',
      expiresAt: new Date(now.getTime() + CODE_TTL_SECONDS * 1000),
    }).returning();
    return inserted;
  });
  if (row.userId) {
    try {
      await recoveryMail.sendCode({ andrewId, code, requestId });
      await db.update(recoveries).set({ delivery: 'sent' }).where(eq(recoveries.id, requestId));
    } catch (error) {
      await db.update(recoveries).set({ delivery: 'failed', consumedAt: new Date() }).where(eq(recoveries.id, requestId));
      throw error;
    }
  }
  if (++requests % 32 === 0) {
    await db.execute(sql`delete from ${recoveries} where ${recoveries.id} in
      (select ${recoveries.id} from ${recoveries} where ${recoveries.expiresAt} < now() - interval '1 day' limit 256)`);
  }
  return {
    requestId, expiresInSeconds: Math.max(1, Math.floor((row.expiresAt.getTime() - Date.now()) / 1000)),
    resendAfterSeconds: RESEND_SECONDS,
    message: 'If this Andrew ID has an active account, a six-digit code will be emailed to its @andrew.cmu.edu mailbox. Use only the newest code.',
  };
}

export async function verifyRecovery(requestId: string, code: string) {
  const now = new Date(), resetToken = randomBytes(32).toString('hex');
  const result = await db.transaction(async tx => {
    const [row] = await tx.select().from(recoveries).where(eq(recoveries.id, requestId)).for('update');
    if (!usable(row) || row.verifiedAt || row.expiresAt <= now || row.attempts >= 5) return null;
    const [user] = await tx.select().from(usersTable).where(eq(usersTable.id, row.userId!));
    if (!user?.passwordHash || user.credentialVersion !== row.credentialVersion) return null;
    const attempts = row.attempts + 1;
    if (!matches(row.codeHash, digest('recovery-code', requestId, code))) {
      await tx.update(recoveries).set({ attempts, ...(attempts >= 5 ? { consumedAt: now } : {}) }).where(eq(recoveries.id, requestId));
      return null;
    }
    await tx.update(recoveries).set({
      attempts, verifiedAt: now, resetTokenHash: digest('recovery-reset', requestId, resetToken),
      resetExpiresAt: new Date(now.getTime() + RESET_TTL_SECONDS * 1000),
    }).where(eq(recoveries.id, requestId));
    return { resetToken, expiresInSeconds: RESET_TTL_SECONDS, passwordMinLength: user.role === 'instructor' ? 12 : 8 };
  });
  if (!result) throw invalidCode();
  return result;
}

export async function completeRecovery(input: { requestId: string; resetToken: string; newPassword: string; confirmPassword: string }) {
  if (input.newPassword !== input.confirmPassword) throw new RecoveryError(400, 'The two new passwords must match.');
  const now = new Date(), tokenHash = digest('recovery-reset', input.requestId, input.resetToken);
  const [initial] = await db.select().from(recoveries).where(eq(recoveries.id, input.requestId));
  const valid = (row: PasswordRecovery | undefined): row is PasswordRecovery & { userId: string } => usable(row) && !!row.verifiedAt
    && !!row.resetExpiresAt && row.resetExpiresAt > new Date() && matches(row.resetTokenHash, tokenHash);
  if (!valid(initial)) throw invalidReset();
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, initial.userId!));
  if (!user?.passwordHash || user.credentialVersion !== initial.credentialVersion) throw invalidReset();
  const minimum = user.role === 'instructor' ? 12 : 8;
  if (input.newPassword.length < minimum || input.newPassword.length > 128 || !input.newPassword.trim()) {
    throw new RecoveryError(400, `Use a new password of ${minimum}–128 characters.`);
  }
  if (await verifyPassword(input.newPassword, user.passwordHash)) throw new RecoveryError(400, 'Choose a password different from your previous password.');
  const passwordHash = await hashPassword(input.newPassword);
  const result = await db.transaction(async tx => {
    // Same lock order as sign-in/password changes: account before recovery.
    const [current] = await tx.select().from(usersTable).where(eq(usersTable.id, user.id)).for('update');
    const [row] = await tx.select().from(recoveries).where(eq(recoveries.id, input.requestId)).for('update');
    if (!valid(row) || !current?.passwordHash || current.credentialVersion !== initial.credentialVersion || current.role !== user.role) return false;
    await tx.update(usersTable).set({
      passwordHash, mustChangePassword: false, credentialVersion: current.credentialVersion + 1, emailVerifiedAt: row.verifiedAt,
    }).where(eq(usersTable.id, current.id));
    await tx.delete(sessionsTable).where(sql`${sessionsTable.sess}->>'userId' = ${current.id}`);
    // The version increment invalidates every other outstanding code/token.
    await tx.update(recoveries).set({ consumedAt: now, resetTokenHash: null }).where(eq(recoveries.id, row.id));
    return true;
  });
  if (!result) throw invalidReset();
  return user.id;
}
