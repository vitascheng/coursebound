import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { db, usersTable, sessionsTable, classroomThreadsTable as threads, classroomRepliesTable as replies } from '@workspace/db';
import { eq } from 'drizzle-orm';
import app from '../app';
import { createSession } from './auth';
import { hashPassword } from './passwords';
import { startAuthTestSchema } from './auth-test-fixture';
import { decodeCursor, encodeCursor, permitClassroomAction } from './classroom-helpers';
import { safeReturnTo } from './request-origin';

const client = request(app), teacherId = randomUUID(), studentId = randomUUID(), peerId = randomUUID();
let teacher: string, student: string, peer: string, threadId: string, cleanup: () => Promise<void>;
const post = (body: string) => ({ body, clientRequestId: randomUUID() });
before(async () => {
  cleanup = await startAuthTestSchema();
  const hash = await hashPassword('Synthetic classroom fixture password');
  await db.insert(usersTable).values([
    { id: teacherId, andrewId: 'fixture-prof', role: 'instructor', passwordHash: hash },
    { id: studentId, andrewId: 'fixture-student', role: 'student', passwordHash: hash },
    { id: peerId, andrewId: 'fixture-peer', role: 'student', passwordHash: hash },
  ]);
  const session = (id: string) => createSession({ id, credentialVersion: 1, mustChangePassword: false });
  teacher = await session(teacherId); student = await session(studentId); peer = await session(peerId);
});
after(async () => { if (cleanup) await cleanup(); });
test('anonymous users cannot read, post, rewrite or call instructor tools', async () => {
  for (const path of ['/api/classroom/access', '/api/classroom/threads', `/api/classroom/threads/${randomUUID()}`, `/api/classroom/threads/${randomUUID()}/replies`, '/api/instructor/teaching-topics', '/api/insights']) await client.get(path).expect(401);
  for (const path of ['/api/classroom/threads', `/api/classroom/threads/${randomUUID()}/replies`, '/api/classroom/rewrite', '/api/instructor/chat', '/api/recitation', '/api/quiz']) await client.post(path).send({}).expect(401);
});
test('roles come from account records, not browser role fields or public signup', async () => {
  const learner = await client.get('/api/classroom/access').auth(student, { type: 'bearer' }).expect(200);
  assert.equal(learner.body.role, 'student'); assert.equal(learner.body.displayName, 'fixture-student');
  assert.equal(learner.body.instructorConfigured, undefined); assert.equal(learner.headers['cache-control'], 'no-store');
  assert.equal((await client.get('/api/classroom/access').auth(teacher, { type: 'bearer' }).expect(200)).body.role, 'instructor');
  await client.get('/api/instructor/teaching-topics?scope=demo&period=all_time').auth(student, { type: 'bearer' }).expect(403);
  await client.get('/api/instructor/teaching-topics?scope=demo&period=all_time').auth(teacher, { type: 'bearer' }).expect(200);
  await client.post('/api/quiz').auth(student, { type: 'bearer' }).send({}).expect(403);
});
test('explicit posts persist across sessions, ignore forged identity and deduplicate retries', async () => {
  const input = { ...post('How should I state injectivity for $f(x)=2x+1$?'), authorRole: 'instructor', authorId: teacherId, authorName: 'Spoofed professor' };
  const result = await client.post('/api/classroom/threads').auth(student, { type: 'bearer' }).send(input).expect(201);
  threadId = result.body.id;
  assert.equal(result.body.authorRole, 'student'); assert.equal(result.body.authorName, 'fixture-student');
  assert.equal(result.body.authorId, undefined); assert.equal(result.body.passwordHash, undefined);
  assert.equal((await client.post('/api/classroom/threads').auth(student, { type: 'bearer' }).send(input).expect(201)).body.id, threadId);
  await client.post('/api/classroom/threads').auth(student, { type: 'bearer' }).send({ ...input, body: 'Changed text' }).expect(409);
  assert.ok((await client.get('/api/classroom/threads').auth(peer, { type: 'bearer' }).expect(200)).body.items.some((row: { id: string }) => row.id === threadId));
});
test('human professor replies are shared; students cannot forge the professor badge', async () => {
  const professor = await client.post(`/api/classroom/threads/${threadId}/replies`).auth(teacher, { type: 'bearer' }).send(post('State both the domain and codomain.')).expect(201);
  assert.equal(professor.body.authorRole, 'instructor');
  const forged = await client.post(`/api/classroom/threads/${threadId}/replies`).auth(student, { type: 'bearer' }).send({ ...post('Thank you.'), authorRole: 'instructor' }).expect(201);
  assert.equal(forged.body.authorRole, 'student');
  const shared = await client.get(`/api/classroom/threads/${threadId}/replies`).auth(peer, { type: 'bearer' }).expect(200);
  assert.equal(shared.body.items.length, 2);
  const question = await client.get(`/api/classroom/threads/${threadId}`).auth(peer, { type: 'bearer' }).expect(200);
  assert.equal(question.body.hasInstructorReply, true); assert.equal(question.body.replyCount, 2);
});
test('revoking a stored role takes effect without trusting a cached session', async () => {
  await db.update(usersTable).set({ role: 'student' }).where(eq(usersTable.id, teacherId));
  await client.get('/api/instructor/teaching-topics').auth(teacher, { type: 'bearer' }).expect(403);
  assert.equal((await client.get('/api/classroom/access').auth(teacher, { type: 'bearer' }).expect(200)).body.role, 'student');
  await db.update(usersTable).set({ role: 'instructor' }).where(eq(usersTable.id, teacherId));
});
test('cross-site writes, malformed drafts, invalid cursors and missing questions fail safely', async () => {
  await client.post('/api/classroom/threads').auth(student, { type: 'bearer' }).set('Origin', 'https://attacker.invalid').send(post('A cross-site question')).expect(403);
  await client.post('/api/classroom/threads').auth(student, { type: 'bearer' }).send(post(' ')).expect(400);
  await client.get('/api/classroom/threads?cursor=bad').auth(student, { type: 'bearer' }).expect(400);
  await client.get(`/api/classroom/threads/${randomUUID()}`).auth(student, { type: 'bearer' }).expect(404);
  await client.post(`/api/classroom/threads/${randomUUID()}/replies`).auth(student, { type: 'bearer' }).send(post('A reply')).expect(404);
});
test('expired, revoked-version and legacy provider sessions cannot authenticate', async () => {
  const expired = await createSession({ id: peerId, credentialVersion: 1, mustChangePassword: false });
  await db.update(sessionsTable).set({ expire: new Date(0) }).where(eq(sessionsTable.sid, expired));
  await client.get('/api/classroom/access').auth(expired, { type: 'bearer' }).expect(401);
  const stale = await createSession({ id: peerId, credentialVersion: 999, mustChangePassword: false });
  await client.get('/api/classroom/access').auth(stale, { type: 'bearer' }).expect(401);
  assert.equal((await db.select().from(sessionsTable).where(eq(sessionsTable.sid, stale))).length, 0);
  const legacy = 'a'.repeat(64);
  await db.insert(sessionsTable).values({ sid: legacy, sess: { user: { id: teacherId, role: 'instructor' }, access_token: 'synthetic-obsolete' }, expire: new Date(Date.now() + 60000) });
  await client.get('/api/classroom/access').auth(legacy, { type: 'bearer' }).expect(401);
  for (const path of ['/api/login', '/api/callback?code=unverified', '/api/logout']) {
    const result = await client.get(path).expect(410); assert.equal(result.headers.location, undefined);
  }
  assert.equal((await client.get('/api/auth/user').expect(200)).body.user, null);
});
test('cursor pagination loses no questions or replies with equal timestamps', async () => {
  const at = new Date('2026-01-01T00:00:00.123Z');
  const inserted = await db.insert(threads).values(Array.from({ length: 24 }, (_, i) => ({
    authorId: studentId, authorName: 'fixture-student', authorRole: 'student' as const, clientRequestId: randomUUID(), body: `Pagination fixture ${i}`, createdAt: at,
  }))).returning();
  const first = await client.get('/api/classroom/threads').auth(peer, { type: 'bearer' }).expect(200);
  const next = await client.get('/api/classroom/threads').query({ cursor: first.body.nextCursor }).auth(peer, { type: 'bearer' }).expect(200);
  assert.equal(first.body.items.length, 20); assert.equal(next.body.items.length, 5);
  assert.equal(new Set([...first.body.items, ...next.body.items].map((row: { id: string }) => row.id)).size, 25);
  const target = inserted[0];
  await db.insert(replies).values(Array.from({ length: 42 }, (_, i) => ({
    threadId: target.id, authorId: peerId, authorName: 'fixture-peer', authorRole: 'student' as const, body: `Reply fixture ${i}`, clientRequestId: randomUUID(), createdAt: at,
  })));
  const latest = await client.get(`/api/classroom/threads/${target.id}/replies`).auth(student, { type: 'bearer' }).expect(200);
  const earlier = await client.get(`/api/classroom/threads/${target.id}/replies`).query({ cursor: latest.body.nextCursor }).auth(student, { type: 'bearer' }).expect(200);
  assert.equal(latest.body.items.length, 40); assert.equal(earlier.body.items.length, 2);
  assert.equal(new Set([...earlier.body.items, ...latest.body.items].map((row: { id: string }) => row.id)).size, 42);
});
test('safe return URLs, stable cursors and bounded action limits', () => {
  for (const value of ['//attacker.example', '/\\attacker.example', 'https://attacker.example', '/api/logout', '/\nattacker']) assert.equal(safeReturnTo(value), '/');
  const row = { id: randomUUID(), createdAt: new Date('2026-01-01T00:00:00.123Z') };
  assert.deepEqual(decodeCursor(encodeCursor(row)), { id: row.id, at: row.createdAt }); assert.throws(() => decodeCursor('bad'));
  const key = randomUUID();
  assert.equal(permitClassroomAction(key, 2, 0), true); assert.equal(permitClassroomAction(key, 2, 1), true); assert.equal(permitClassroomAction(key, 2, 2), false);
});

test('deleting discussions rejects anonymous users, students, forged roles and cross-site requests', async () => {
  const topic = await client.post('/api/classroom/threads').auth(student, { type: 'bearer' }).send(post('Moderation permission fixture')).expect(201);
  const path = `/api/classroom/threads/${topic.body.id}`;
  await client.delete(path).expect(401);
  await client.delete(path).auth(student, { type: 'bearer' }).send({ role: 'instructor', authorRole: 'instructor' }).expect(403);
  await client.delete(path).auth(peer, { type: 'bearer' }).expect(403);
  await client.delete(path).auth(teacher, { type: 'bearer' }).set('Origin', 'https://attacker.invalid').expect(403);
  await client.delete(path).auth(teacher, { type: 'bearer' }).set('Sec-Fetch-Site', 'cross-site').expect(403);
  await client.delete('/api/classroom/threads/not-a-uuid').auth(teacher, { type: 'bearer' }).expect(400);
  assert.equal((await client.get(path).auth(peer, { type: 'bearer' }).expect(200)).body.body, topic.body.body);
});

test('revoked instructor permission blocks deletion even with an existing teacher session', async () => {
  await db.update(usersTable).set({ role: 'student' }).where(eq(usersTable.id, teacherId));
  try {
    await client.delete(`/api/classroom/threads/${threadId}`).auth(teacher, { type: 'bearer' }).expect(403);
    await client.get(`/api/classroom/threads/${threadId}`).auth(peer, { type: 'bearer' }).expect(200);
  } finally {
    await db.update(usersTable).set({ role: 'instructor' }).where(eq(usersTable.id, teacherId));
  }
});

test('teachers delete a public topic and every reply without touching another discussion', async () => {
  const target = await client.post('/api/classroom/threads').auth(student, { type: 'bearer' }).send(post('Delete this fixture and its replies')).expect(201);
  const other = await client.post('/api/classroom/threads').auth(peer, { type: 'bearer' }).send(post('Keep this separate fixture')).expect(201);
  const path = `/api/classroom/threads/${target.body.id}`;
  const first = await client.post(`${path}/replies`).auth(student, { type: 'bearer' }).send(post('Student reply fixture')).expect(201);
  const second = await client.post(`${path}/replies`).auth(teacher, { type: 'bearer' }).send(post('Teacher reply fixture')).expect(201);
  const keepReply = await client.post(`/api/classroom/threads/${other.body.id}/replies`).auth(peer, { type: 'bearer' }).send(post('Keep this reply')).expect(201);
  await client.delete(path).auth(teacher, { type: 'bearer' }).expect(204);
  await client.get(path).auth(peer, { type: 'bearer' }).expect(404);
  await client.get(`${path}/replies`).auth(student, { type: 'bearer' }).expect(404);
  await client.post(`${path}/replies`).auth(student, { type: 'bearer' }).send(post('Too late to reply')).expect(404);
  assert.equal((await db.select().from(replies).where(eq(replies.id, first.body.id))).length, 0);
  assert.equal((await db.select().from(replies).where(eq(replies.id, second.body.id))).length, 0);
  assert.equal((await db.select().from(replies).where(eq(replies.id, keepReply.body.id))).length, 1);
  assert.ok(!(await client.get('/api/classroom/threads').auth(peer, { type: 'bearer' }).expect(200)).body.items.some((row: { id: string }) => row.id === target.body.id));
  await client.get(`/api/classroom/threads/${other.body.id}`).auth(student, { type: 'bearer' }).expect(200);
  await client.delete(path).auth(teacher, { type: 'bearer' }).expect(404);
});

test('a reply racing with moderation either commits before removal or returns question not found', async () => {
  const target = await client.post('/api/classroom/threads').auth(student, { type: 'bearer' }).send(post('Concurrent moderation fixture')).expect(201);
  const path = `/api/classroom/threads/${target.body.id}`;
  const [reply, deletion] = await Promise.all([
    client.post(`${path}/replies`).auth(peer, { type: 'bearer' }).send(post('Concurrent reply fixture')),
    client.delete(path).auth(teacher, { type: 'bearer' }),
  ]);
  assert.equal(deletion.status, 204);
  assert.ok(reply.status === 201 || reply.status === 404, `Unexpected reply response: ${reply.status}`);
  assert.equal((await db.select().from(replies).where(eq(replies.threadId, target.body.id))).length, 0);
});
