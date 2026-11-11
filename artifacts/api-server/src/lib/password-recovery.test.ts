import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { db, usersTable, passwordRecoveriesTable as recoveries, authRateLimitsTable } from '@workspace/db';
import { eq } from 'drizzle-orm';
import app from '../app';
import { startAuthTestSchema } from './auth-test-fixture';
import { provisionInstructors } from './account-provisioning';
import { andrewMailbox, recoveryMail, RecoveryMailUnavailable, type RecoveryCodeMessage } from './recovery-mail';
import { verifiedTestSignup } from './email-code-test-fixture';

const client = request(app), sent = new Map<string, RecoveryCodeMessage>();
let cleanup: () => Promise<void>, mailDown = false, sendDown = false, ip = 0;
before(async () => {
  cleanup = await startAuthTestSchema();
  mock.method(recoveryMail, 'ready', async () => { if (mailDown) throw new RecoveryMailUnavailable(); });
  mock.method(recoveryMail, 'sendCode', async (message: RecoveryCodeMessage) => {
    sent.set(message.requestId, message);
    if (sendDown) throw new RecoveryMailUnavailable();
  });
});
after(async () => { mock.restoreAll(); if (cleanup) await cleanup(); });
const post = (path: string) => client.post(`/api/auth/${path}`).set('X-Forwarded-For', `198.51.100.${++ip}`);
const register = (andrewId: string) => verifiedTestSignup(andrewId, 'Synthetic original password', sent);
const begin = (andrewId: string) => post('password-recovery').send({ andrewId }).expect(202);
const verify = (id: string, code = sent.get(id)!.code) => post('password-recovery/verify').send({ requestId: id, code });
const reset = (requestId: string, resetToken: string, newPassword = 'Synthetic replacement password', confirmPassword = newPassword) =>
  post('password-recovery/reset').send({ requestId, resetToken, newPassword, confirmPassword });
const sid = (response: { headers: Record<string, unknown> }) => {
  const cookie = (response.headers['set-cookie'] as string[]).find(value => value.startsWith('sid='))!;
  return cookie.split(';')[0].slice(4);
};

test('recovery uses the fixed Andrew mailbox, canonical IDs and secret-free generic response', async () => {
  await register('recover-student');
  const active = await post('password-recovery').send({ andrewId: ' RECOVER-STUDENT ', email: 'ignored@attacker.invalid', role: 'instructor' }).expect(202);
  const message = sent.get(active.body.requestId)!;
  assert.equal(andrewMailbox(message.andrewId), 'recover-student@andrew.cmu.edu');
  assert.match(message.code, /^\d{6}$/);
  assert.equal(active.headers['cache-control'], 'no-store');
  assert.equal(active.body.code, undefined); assert.equal(active.body.resetToken, undefined);
  assert.deepEqual(Object.keys(active.body).sort(), ['expiresInSeconds', 'message', 'requestId', 'resendAfterSeconds']);
  const [stored] = await db.select().from(recoveries).where(eq(recoveries.id, active.body.requestId));
  assert.match(stored.codeHash, /^[a-f0-9]{64}$/); assert.notEqual(stored.codeHash, message.code);
  assert.equal(stored.delivery, 'sent'); assert.ok(stored.expiresAt > new Date());
  const count = sent.size;
  const unknown = await begin('unregistered-fixture');
  await provisionInstructors({ andrewIds: ['inactive-recovery-prof'] });
  const inactive = await begin('inactive-recovery-prof');
  assert.equal(sent.size, count);
  assert.equal(active.body.message, unknown.body.message);
  assert.equal(unknown.body.message, inactive.body.message);
  await verify(unknown.body.requestId, '000000').expect(400);
  await verify(inactive.body.requestId, '000000').expect(400);
  const [teacher] = await db.select().from(usersTable).where(eq(usersTable.andrewId, 'inactive-recovery-prof'));
  assert.equal(teacher.passwordHash, null);
});

test('email code is single-use and reset requires two matching passwords before revoking every target session', async () => {
  const account = await register('full-recovery'), oldSid = sid(account);
  const secondSid = sid(await post('login').send({ andrewId: 'full-recovery', password: 'Synthetic original password' }).expect(200));
  const challenge = await begin('full-recovery'), id = challenge.body.requestId;
  await verify(id, 'abcdef').expect(400);
  const authorization = await verify(id).expect(200);
  assert.equal(authorization.body.passwordMinLength, 8);
  await verify(id).expect(400);
  await reset(id, authorization.body.resetToken, 'Synthetic replacement password', 'Mismatching password').expect(400);
  await reset(id, authorization.body.resetToken, 'Synthetic original password').expect(400);
  await reset(id, authorization.body.resetToken).auth(oldSid, { type: 'bearer' }).expect(204);
  await reset(id, authorization.body.resetToken).expect(403);
  for (const cookie of [oldSid, secondSid]) {
    assert.equal((await client.get('/api/auth/user').auth(cookie, { type: 'bearer' }).expect(200)).body.user, null);
  }
  await post('login').send({ andrewId: 'full-recovery', password: 'Synthetic original password' }).expect(401);
  const loggedIn = await post('login').send({ andrewId: 'full-recovery', password: 'Synthetic replacement password' }).expect(200);
  assert.equal(loggedIn.body.user.role, 'student');
});

test('leading-zero verification codes remain strings and malformed destinations are rejected', async () => {
  for (const andrewId of ['x@evil.invalid', 'x\r\nBcc:attacker', 'name with spaces']) await post('password-recovery').send({ andrewId }).expect(400);
  assert.equal(andrewMailbox('valid-id_2'), 'valid-id_2@andrew.cmu.edu');
  assert.throws(() => andrewMailbox('bad@elsewhere.invalid'));
  await post('password-recovery/verify').send({ requestId: randomUUID(), code: 123456 }).expect(400);
  await post('password-recovery/verify').send({ requestId: randomUUID(), code: '012345' }).expect(400);
});

test('five incorrect attempts lock the code, cooldown is server-enforced and resend invalidates the older challenge', async () => {
  await register('attempt-recovery');
  const old = await begin('attempt-recovery'), id = old.body.requestId;
  const rejected = await post('password-recovery').send({ andrewId: 'attempt-recovery' }).expect(429);
  assert.ok(Number(rejected.headers['retry-after']) > 0);
  const wrong = sent.get(id)!.code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await verify(id, wrong).expect(400);
  await verify(id).expect(400);
  const [locked] = await db.select().from(recoveries).where(eq(recoveries.id, id));
  assert.equal(locked.attempts, 5); assert.ok(locked.consumedAt);
  await db.delete(authRateLimitsTable);
  const fresh = await begin('attempt-recovery');
  await verify(id).expect(400);
  await verify(fresh.body.requestId).expect(200);
});

test('expired code and expired or incorrect reset authorization cannot change passwords', async () => {
  await register('expired-recovery');
  const expired = await begin('expired-recovery'), id = expired.body.requestId;
  await db.update(recoveries).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(recoveries.id, id));
  await verify(id).expect(400);
  await db.delete(authRateLimitsTable);
  const challenge = await begin('expired-recovery'), freshId = challenge.body.requestId;
  const authorization = await verify(freshId).expect(200);
  await reset(freshId, 'a'.repeat(64)).expect(403);
  await db.update(recoveries).set({ resetExpiresAt: new Date(Date.now() - 1000) }).where(eq(recoveries.id, freshId));
  await reset(freshId, authorization.body.resetToken).expect(403);
  await post('login').send({ andrewId: 'expired-recovery', password: 'Synthetic original password' }).expect(200);
});

test('a password change after code issuance invalidates recovery; a reset race has exactly one winner', async () => {
  const account = await register('race-recovery');
  const old = await begin('race-recovery');
  await post('password').auth(sid(account), { type: 'bearer' }).send({
    expectedAccountId: account.body.user.id, currentPassword: 'Synthetic original password', newPassword: 'Synthetic intermediate password',
  }).expect(200);
  await verify(old.body.requestId).expect(400);
  await db.delete(authRateLimitsTable);
  const fresh = await begin('race-recovery'), id = fresh.body.requestId;
  const auth = await verify(id).expect(200);
  const outcomes = await Promise.all([
    reset(id, auth.body.resetToken, 'Synthetic race password one'),
    reset(id, auth.body.resetToken, 'Synthetic race password two'),
  ]);
  assert.deepEqual(outcomes.map(r => r.status).sort(), [204, 403]);
});

test('recovery preserves instructor role and requires the stronger personal password', async () => {
  await provisionInstructors({ andrewIds: ['active-recovery-prof'], initialPassword: 'Synthetic initial password' });
  const challenge = await begin('active-recovery-prof'), id = challenge.body.requestId;
  const auth = await verify(id).expect(200);
  assert.equal(auth.body.passwordMinLength, 12);
  await reset(id, auth.body.resetToken, 'eightchr').expect(400);
  await reset(id, auth.body.resetToken, 'Synthetic personal teacher password').expect(204);
  const loggedIn = await post('login').send({ andrewId: 'active-recovery-prof', password: 'Synthetic personal teacher password' }).expect(200);
  assert.equal(loggedIn.body.user.role, 'instructor');
  assert.equal(loggedIn.body.user.mustChangePassword, false);
});

test('resetting one account does not sign an unrelated browser account out', async () => {
  const other = await register('unrelated-recovery');
  await register('target-recovery');
  const challenge = await begin('target-recovery'), id = challenge.body.requestId;
  const auth = await verify(id).expect(200);
  const result = await reset(id, auth.body.resetToken).auth(sid(other), { type: 'bearer' }).expect(204);
  assert.equal(result.headers['set-cookie'], undefined);
  assert.equal((await client.get('/api/auth/user').auth(sid(other), { type: 'bearer' }).expect(200)).body.user.id, other.body.user.id);
});

test('cross-site writes and non-JSON requests cannot issue codes or reset passwords', async () => {
  for (const path of ['password-recovery', 'password-recovery/verify', 'password-recovery/reset']) {
    await post(path).set('Origin', 'https://attacker.invalid').send({ andrewId: 'full-recovery' }).expect(403);
    await post(path).type('form').send({ andrewId: 'full-recovery' }).expect(415);
  }
});

test('mail unavailability is explicit, never returns a dummy code and failed delivery cannot be verified', async () => {
  mailDown = true;
  for (const andrewId of ['full-recovery', 'also-unknown-fixture']) await post('password-recovery').send({ andrewId }).expect(503);
  mailDown = false;
  await register('delivery-recovery'); sendDown = true;
  await post('password-recovery').send({ andrewId: 'delivery-recovery' }).expect(503);
  sendDown = false;
  const [failed] = await db.select().from(recoveries).where(eq(recoveries.userId, (await db.select().from(usersTable).where(eq(usersTable.andrewId, 'delivery-recovery')))[0].id));
  assert.equal(failed.delivery, 'failed'); assert.ok(failed.consumedAt);
  await verify(failed.id).expect(400);
});
