import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { db, usersTable, sessionsTable, classroomThreadsTable as threads, classroomRepliesTable as replies } from '@workspace/db';
import { eq } from 'drizzle-orm';
import app from '../app';
import { createSession } from './auth';
import { hashPassword, verifyPassword } from './passwords';
import { consumeAuthLimit } from './auth-rate-limits';
import { provisionInstructors } from './account-provisioning';
import { startAuthTestSchema } from './auth-test-fixture';
import { captureCodeMail, verifiedTestSignup } from './email-code-test-fixture';

const client = request(app);
let cleanup: () => Promise<void>;
let mail: ReturnType<typeof captureCodeMail>;
before(async () => { cleanup = await startAuthTestSchema(); mail = captureCodeMail(); });
after(async () => { mail?.restore(); if (cleanup) await cleanup(); });
const tokenFrom = (response: { headers: Record<string, unknown> }) => {
  const cookies = response.headers['set-cookie'] as string[] | undefined;
  const sid = cookies?.find(value => value.startsWith('sid='))?.split(';')[0].slice(4);
  assert.ok(sid); return sid;
};
const register = (andrewId: string, password = 'Synthetic student password', extra = {}) => verifiedTestSignup(andrewId, password, mail.messages, extra);
test('email-verified registration always creates a student, ignoring forged role fields', async () => {
  const result = await register(' New.Student ', 'Synthetic student password', { role: 'instructor', mustChangePassword: false });
  assert.equal(result.body.user.andrewId, 'new.student'); assert.equal(result.body.user.role, 'student');
  assert.equal(result.body.user.mustChangePassword, false);
  assert.deepEqual(Object.keys(result.body.user).sort(), ['andrewId', 'id', 'mustChangePassword', 'role']);
  const sid = tokenFrom(result);
  const cookie = (result.headers['set-cookie'] as unknown as string[])[0];
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /Secure/); assert.match(cookie, /SameSite=Lax/);
  const [stored] = await db.select().from(usersTable).where(eq(usersTable.andrewId, 'new.student'));
  assert.match(stored.passwordHash!, /^scrypt\$v1\$/); assert.ok(!stored.passwordHash!.includes('Synthetic'));
  assert.equal((await client.get('/api/auth/user').auth(sid, { type: 'bearer' }).expect(200)).body.user.id, stored.id);
  await client.get('/api/instructor/teaching-topics').auth(sid, { type: 'bearer' }).expect(403);
  // The just-used ID is still inside the server's resend cooldown.
  await client.post('/api/auth/registration-code').send({ andrewId: 'NEW.STUDENT' }).expect(429);
});
test('old signup cannot bypass mailbox verification and invalid IDs are rejected', async () => {
  await register('valid-id_2');
  await client.post('/api/auth/registration-code').send({ andrewId: 'invalid name' }).expect(400);
  for (const password of ['short', '        ', 'Synthetic valid password']) {
    await client.post('/api/auth/register').send({ andrewId: 'x', password }).expect(400);
  }
});
test('password login is case-insensitive for IDs; failures and locked users have the same message', async () => {
  await provisionInstructors({ andrewIds: ['locked-prof'] });
  const login = await client.post('/api/auth/login').send({ andrewId: 'NEW.STUDENT', password: 'Synthetic student password' }).expect(200);
  assert.equal(login.body.user.andrewId, 'new.student'); tokenFrom(login);
  const errors: string[] = [];
  for (const andrewId of ['new.student', 'unknown-account', 'locked-prof']) {
    const response = await client.post('/api/auth/login').send({ andrewId, password: 'Synthetic wrong password' }).expect(401);
    assert.equal(response.headers['set-cookie'], undefined); errors.push(response.body.error);
  }
  assert.equal(new Set(errors).size, 1);
  await client.post('/api/auth/registration-code').send({ andrewId: 'locked-prof' }).expect(409);
});
test('password hashes use independent salts and reject incorrect passwords', async () => {
  const first = await hashPassword('Synthetic hash fixture'), second = await hashPassword('Synthetic hash fixture');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('Synthetic hash fixture', first), true);
  assert.equal(await verifyPassword('A different password', first), false);
  assert.equal(await verifyPassword('Anything', null), false);
});
test('logout clears the session and makes old cookies unusable', async () => {
  const registered = await register('logout-student'), sid = tokenFrom(registered);
  const response = await client.post('/api/auth/logout').auth(sid, { type: 'bearer' }).send({}).expect(204);
  assert.match((response.headers['set-cookie'] as unknown as string[])[0], /sid=;/);
  assert.equal((await client.get('/api/auth/user').auth(sid, { type: 'bearer' }).expect(200)).body.user, null);
});
test('student password change rotates sessions, revokes other sessions and rejects reuse', async () => {
  const original = await register('change-student'), first = tokenFrom(original);
  const expectedAccountId = original.body.user.id;
  const another = tokenFrom(await client.post('/api/auth/login').send({ andrewId: 'change-student', password: 'Synthetic student password' }).expect(200));
  await client.post('/api/auth/password').auth(first, { type: 'bearer' }).send({ expectedAccountId: randomUUID(), currentPassword: 'Synthetic student password', newPassword: 'Synthetic changed password' }).expect(409);
  await client.post('/api/auth/password').auth(first, { type: 'bearer' }).send({ expectedAccountId, currentPassword: 'Synthetic wrong password', newPassword: 'Synthetic changed password' }).expect(401);
  await client.post('/api/auth/password').auth(first, { type: 'bearer' }).send({ expectedAccountId, currentPassword: 'Synthetic student password', newPassword: 'Synthetic student password' }).expect(400);
  const changed = await client.post('/api/auth/password').auth(first, { type: 'bearer' }).send({ expectedAccountId, currentPassword: 'Synthetic student password', newPassword: 'Synthetic changed password' }).expect(200);
  const rotated = tokenFrom(changed); assert.notEqual(rotated, first);
  for (const sid of [first, another]) assert.equal((await client.get('/api/auth/user').auth(sid, { type: 'bearer' }).expect(200)).body.user, null);
  assert.ok((await client.get('/api/auth/user').auth(rotated, { type: 'bearer' }).expect(200)).body.user);
  await client.post('/api/auth/login').send({ andrewId: 'change-student', password: 'Synthetic student password' }).expect(401);
});
test('provisioned teachers must change the temporary password before course access', async () => {
  await provisionInstructors({ andrewIds: ['change-prof'], initialPassword: 'Synthetic initial password' });
  const login = await client.post('/api/auth/login').send({ andrewId: 'change-prof', password: 'Synthetic initial password' }).expect(200), sid = tokenFrom(login);
  const expectedAccountId = login.body.user.id;
  assert.equal(login.body.user.mustChangePassword, true); assert.equal(login.body.user.role, 'instructor');
  await client.get('/api/classroom/access').auth(sid, { type: 'bearer' }).expect(403);
  await client.post('/api/quiz').auth(sid, { type: 'bearer' }).send({}).expect(403);
  await client.post('/api/auth/password').auth(sid, { type: 'bearer' }).send({ expectedAccountId, currentPassword: 'Synthetic initial password', newPassword: 'smallpass' }).expect(400);
  const changed = await client.post('/api/auth/password').auth(sid, { type: 'bearer' }).send({ expectedAccountId, currentPassword: 'Synthetic initial password', newPassword: 'Synthetic permanent teacher password' }).expect(200);
  assert.equal(changed.body.user.mustChangePassword, false);
  const current = tokenFrom(changed);
  assert.equal((await client.get('/api/classroom/access').auth(current, { type: 'bearer' }).expect(200)).body.role, 'instructor');
  await client.get('/api/instructor/teaching-topics?scope=demo&period=all_time').auth(current, { type: 'bearer' }).expect(200);
  await provisionInstructors({ andrewIds: ['change-prof'], initialPassword: 'Synthetic replacement password' });
  await client.post('/api/auth/login').send({ andrewId: 'change-prof', password: 'Synthetic permanent teacher password' }).expect(200);
});
test('cross-site account writes are rejected and limits persist in the database', async () => {
  for (const path of ['register', 'login', 'logout', 'password']) {
    await client.post(`/api/auth/${path}`).set('Origin', 'https://attacker.invalid').send({ andrewId: 'new.student', password: 'Synthetic student password' }).expect(403);
  }
  const id = randomUUID();
  assert.equal((await consumeAuthLimit('test', id, 2, 60000)).allowed, true);
  assert.equal((await consumeAuthLimit('test', id, 2, 60000)).allowed, true);
  assert.equal((await consumeAuthLimit('test', id, 2, 60000)).allowed, false);
  for (let i = 0; i < 15; i++) await consumeAuthLimit('login:id', 'limited-account', 15, 15 * 60000);
  const limited = await client.post('/api/auth/login').send({ andrewId: 'limited-account', password: 'Synthetic wrong password' }).expect(429);
  assert.ok(Number(limited.headers['retry-after']) > 0);
});
test('legacy cleanup preserves and anonymizes public posts and does not remove local accounts', async () => {
  const old = randomUUID();
  await db.insert(usersTable).values({ id: old, firstName: 'Legacy fixture' });
  await db.insert(sessionsTable).values({ sid: 'c'.repeat(64), sess: { user: { id: old }, access_token: 'synthetic-obsolete' }, expire: new Date(Date.now() + 60000) });
  const [question] = await db.insert(threads).values({ authorId: old, authorName: 'Old fixture name', authorRole: 'student', body: 'Keep this original question.', clientRequestId: randomUUID() }).returning();
  const [reply] = await db.insert(replies).values({ threadId: question.id, authorId: old, authorName: 'Old fixture professor', authorRole: 'instructor', body: 'Keep this original human reply.', clientRequestId: randomUUID() }).returning();
  const result = await provisionInstructors({ andrewIds: ['reserved-prof-a', 'reserved-prof-b'], removeLegacyAccounts: true });
  assert.equal(result.removedAccounts, 1); assert.equal(result.removedSessions, 1); assert.equal(result.inactiveInstructors, 2);
  const [keptQuestion] = await db.select().from(threads).where(eq(threads.id, question.id));
  const [keptReply] = await db.select().from(replies).where(eq(replies.id, reply.id));
  assert.equal(keptQuestion.body, question.body); assert.equal(keptQuestion.authorId, null); assert.equal(keptQuestion.authorName, 'Former student');
  assert.equal(keptReply.body, reply.body); assert.equal(keptReply.authorId, null); assert.equal(keptReply.authorName, 'Former instructor');
  assert.ok((await db.select().from(usersTable).where(eq(usersTable.andrewId, 'new.student'))).length);
  await assert.rejects(provisionInstructors({ andrewIds: ['new.student'], removeLegacyAccounts: true }), /student/);
});
test('an account without an active password cannot authenticate even with a fabricated stored session', async () => {
  const [locked] = await db.select().from(usersTable).where(eq(usersTable.andrewId, 'locked-prof'));
  const sid = await createSession(locked);
  await client.get('/api/classroom/access').auth(sid, { type: 'bearer' }).expect(401);
});
