import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { db, emailRegistrationsTable as registrations, usersTable, sessionsTable, authRateLimitsTable, chatSharingTable } from '@workspace/db';
import { eq } from 'drizzle-orm';
import app from '../app';
import { startAuthTestSchema } from './auth-test-fixture';
import { captureCodeMail } from './email-code-test-fixture';
import { andrewMailbox } from './recovery-mail';
import { codeDigest } from './mail-code-security';
import { createSession } from './auth';
import { hashPassword, verifyPassword } from './passwords';
import { provisionInstructors } from './account-provisioning';

const client = request(app), password = 'Synthetic signup password';
let cleanup: () => Promise<void>, mail: ReturnType<typeof captureCodeMail>, ip = 0;
before(async () => { cleanup = await startAuthTestSchema(); mail = captureCodeMail(); });
after(async () => { mail?.restore(); if (cleanup) await cleanup(); });
const post = (path: string) => client.post(`/api/auth/${path}`).set('X-Forwarded-For', `203.0.113.${++ip}`);
const start = (andrewId: string) => post('registration-code').send({ andrewId });
const verify = (requestId: string, code = mail.messages.get(requestId)!.code) => post('registration-code/verify').send({ requestId, code });
const finish = (andrewId: string, requestId: string, registrationToken: string, extra = {}) =>
  post('register').send({ andrewId, requestId, registrationToken, password, confirmPassword: password, ...extra });
async function authorization(andrewId: string) {
  const ch = await start(andrewId).expect(202);
  const grant = await verify(ch.body.requestId).expect(200);
  return { id: ch.body.requestId as string, token: grant.body.registrationToken as string };
}
const account = async (id: string) => (await db.select().from(usersTable).where(eq(usersTable.andrewId, id)))[0];
const cookie = (r: { headers: Record<string, unknown> }) => (r.headers['set-cookie'] as string[])[0].split(';')[0].slice(4);

test('old public signup and fabricated authorization cannot create an account or session', async () => {
  await post('register').send({ andrewId: 'unverified-signup', password, confirmPassword: password, role: 'instructor' }).expect(400);
  await finish('unverified-signup', randomUUID(), 'a'.repeat(64)).expect(403);
  assert.equal(await account('unverified-signup'), undefined);
  assert.equal((await db.select().from(sessionsTable)).length, 0);
  assert.equal(mail.messages.size, 0);
});
test('canonical ID controls the fixed mailbox and issuance alone creates no account or cookie', async () => {
  const ch = await post('registration-code').send({ andrewId: ' NEW.MAIL ', email: 'ignored@attacker.invalid', role: 'instructor' }).expect(202);
  const message = mail.messages.get(ch.body.requestId)!;
  assert.equal(message.purpose, 'registration');
  assert.equal(andrewMailbox(message.andrewId), 'new.mail@andrew.cmu.edu');
  assert.match(message.code, /^\d{6}$/);
  assert.equal(ch.headers['cache-control'], 'no-store'); assert.equal(ch.headers['set-cookie'], undefined);
  assert.equal(ch.body.code, undefined); assert.equal(ch.body.registrationToken, undefined);
  const [row] = await db.select().from(registrations).where(eq(registrations.id, ch.body.requestId));
  assert.match(row.codeHash, /^[a-f0-9]{64}$/); assert.notEqual(row.codeHash, message.code);
  assert.equal(await account('new.mail'), undefined);
  await finish('new.mail', row.id, 'b'.repeat(64)).expect(403);
});
test('leading-zero code is single-use, both passwords must match, and signup is always a student', async () => {
  const ch = await start('zero-signup').expect(202), id = ch.body.requestId;
  // Known leading-zero fixture stays inside this isolated test schema.
  await db.update(registrations).set({ codeHash: codeDigest('registration-code', id, '000042') }).where(eq(registrations.id, id));
  await post('registration-code/verify').send({ requestId: id, code: 42 }).expect(400);
  const grant = await verify(id, '000042').expect(200);
  await verify(id, '000042').expect(400);
  assert.equal(await account('zero-signup'), undefined);
  await finish('zero-signup', id, grant.body.registrationToken, { confirmPassword: 'Synthetic other password' }).expect(400);
  await finish('zero-signup', id, grant.body.registrationToken, { password: '        ', confirmPassword: '        ' }).expect(400);
  const result = await finish('ZERO-SIGNUP', id, grant.body.registrationToken, { role: 'instructor', mustChangePassword: true }).expect(201);
  assert.equal(result.body.user.role, 'student'); assert.equal(result.body.user.mustChangePassword, false);
  const stored = await account('zero-signup');
  assert.ok(stored.emailVerifiedAt); assert.ok(await verifyPassword(password, stored.passwordHash));
  const [sharingChoice] = await db.select().from(chatSharingTable).where(eq(chatSharingTable.userId, stored.id));
  assert.equal(sharingChoice.needsConfirmation, true);
  assert.equal(sharingChoice.enabled, false);
  assert.match((result.headers['set-cookie'] as unknown as string[])[0], /HttpOnly/);
  assert.match((result.headers['set-cookie'] as unknown as string[])[0], /Secure/);
  assert.match((result.headers['set-cookie'] as unknown as string[])[0], /SameSite=Lax/);
  await client.get('/api/instructor/teaching-topics').auth(cookie(result), { type: 'bearer' }).expect(403);
  await finish('zero-signup', id, grant.body.registrationToken).expect(403);
  await post('login').send({ andrewId: 'zero-signup', password }).expect(200);
});
test('grants bind to the verified ID and expire; wrong grants never create another account', async () => {
  const a = await authorization('bound-signup');
  await finish('other-signup', a.id, a.token).expect(403);
  await finish('bound-signup', a.id, 'c'.repeat(64)).expect(403);
  await db.update(registrations).set({ authorizationExpiresAt: new Date(Date.now() - 1000) }).where(eq(registrations.id, a.id));
  await finish('bound-signup', a.id, a.token).expect(403);
  assert.equal(await account('bound-signup'), undefined); assert.equal(await account('other-signup'), undefined);
});
test('five incorrect guesses lock a code; expiry and resend invalidate old codes and grants', async () => {
  const old = await start('locked-signup').expect(202), id = old.body.requestId;
  const wrong = mail.messages.get(id)!.code === '999999' ? '888888' : '999999';
  for (let i = 0; i < 5; i++) await verify(id, wrong).expect(400);
  await verify(id).expect(400);
  const rate = await start('locked-signup').expect(429);
  assert.ok(Number(rate.headers['retry-after']) > 0);
  const prior = await authorization('resend-signup');
  // Simulate time past cooldown only in this test's private schema.
  await db.delete(authRateLimitsTable);
  const next = await start('resend-signup').expect(202);
  await finish('resend-signup', prior.id, prior.token).expect(403);
  const latest = next.body.requestId;
  await db.update(registrations).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(registrations.id, latest));
  await verify(latest).expect(400);
  assert.equal(await account('resend-signup'), undefined);
});
test('existing and reserved identities are not overwritten or activated, including provisioning races', async () => {
  await provisionInstructors({ andrewIds: ['reserved-signup'] });
  const count = mail.messages.size;
  for (const id of ['zero-signup', 'reserved-signup']) await start(id).expect(409);
  assert.equal(mail.messages.size, count);
  const a = await authorization('provision-race');
  await provisionInstructors({ andrewIds: ['provision-race'] });
  await finish('provision-race', a.id, a.token).expect(409);
  for (const id of ['reserved-signup', 'provision-race']) {
    const teacher = await account(id); assert.equal(teacher.role, 'instructor'); assert.equal(teacher.passwordHash, null);
  }
});
test('concurrent completion has one winner, one account and one session', async () => {
  const a = await authorization('concurrent-signup');
  const responses = await Promise.all([finish('concurrent-signup', a.id, a.token), finish('concurrent-signup', a.id, a.token)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [201, 403]);
  const rows = await db.select().from(usersTable).where(eq(usersTable.andrewId, 'concurrent-signup'));
  assert.equal(rows.length, 1);
  const userSessions = (await db.select().from(sessionsTable)).filter(r => (r.sess as { userId?: string }).userId === rows[0].id);
  assert.equal(userSessions.length, 1);
});
test('recovery and registration codes and authorizations cannot be used interchangeably', async () => {
  const a = await authorization('purpose-signup');
  await post('password-recovery/verify').send({ requestId: a.id, code: mail.messages.get(a.id)!.code }).expect(400);
  await post('password-recovery/reset').send({ requestId: a.id, resetToken: a.token, newPassword: password, confirmPassword: password }).expect(403);
  const rec = await post('password-recovery').send({ andrewId: 'zero-signup' }).expect(202);
  await verify(rec.body.requestId, mail.messages.get(rec.body.requestId)!.code).expect(400);
  const grant = await post('password-recovery/verify').send({ requestId: rec.body.requestId, code: mail.messages.get(rec.body.requestId)!.code }).expect(200);
  await finish('purpose-signup', rec.body.requestId, grant.body.resetToken).expect(403);
});
test('signed-in accounts cannot be silently replaced by signup and cross-site requests cannot send mail', async () => {
  const a = await authorization('session-signup');
  const [other] = await db.insert(usersTable).values({ andrewId: 'existing-fixture', passwordHash: await hashPassword(password), role: 'student' }).returning();
  const sid = await createSession(other), sentCount = mail.messages.size;
  for (const path of ['registration-code', 'registration-code/verify', 'register']) {
    await post(path).auth(sid, { type: 'bearer' }).send({}).expect(409);
    await post(path).set('Origin', 'https://attacker.invalid').send({}).expect(403);
    await post(path).type('form').send({}).expect(415);
  }
  await finish('session-signup', a.id, a.token).auth(sid, { type: 'bearer' }).expect(409);
  assert.equal(mail.messages.size, sentCount);
  assert.equal(await account('session-signup'), undefined);
  assert.equal((await client.get('/api/auth/user').auth(sid, { type: 'bearer' })).body.user.id, other.id);
  assert.equal((await account('existing-fixture')).emailVerifiedAt, null);
});
test('invalid destinations and unavailable sender never claim registration success or leave usable codes', async () => {
  for (const andrewId of ['x@elsewhere.invalid', 'x\r\nBcc: bad', 'x y']) await start(andrewId).expect(400);
  mail.state.unavailable = true;
  await start('unavailable-signup').expect(503);
  mail.state.unavailable = false; mail.state.rejectSend = true;
  await start('failed-signup').expect(503);
  mail.state.rejectSend = false;
  const message = [...mail.messages.values()].find(m => m.andrewId === 'failed-signup')!;
  const [failed] = await db.select().from(registrations).where(eq(registrations.id, message.requestId));
  assert.equal(failed.delivery, 'failed'); assert.ok(failed.consumedAt);
  await verify(failed.id).expect(400);
  assert.equal(await account('failed-signup'), undefined);
});
