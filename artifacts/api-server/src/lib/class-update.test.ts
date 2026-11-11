import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { db, classUpdatesTable, usersTable, sessionsTable } from '@workspace/db';
import { eq } from 'drizzle-orm';
import app from '../app';
import { createSession } from './auth';
import { hashPassword } from './passwords';
import { startAuthTestSchema } from './auth-test-fixture';

const client = request(app);
const teacherId = randomUUID(), peerId = randomUUID(), studentId = randomUUID(), temporaryId = randomUUID();
let teacher: string, peer: string, student: string, temporary: string, cleanup: () => Promise<void>;
const path = '/api/classroom/update';
before(async () => {
  cleanup = await startAuthTestSchema();
  const passwordHash = await hashPassword('Synthetic announcement test password');
  await db.insert(usersTable).values([
    { id: teacherId, andrewId: 'fixture-teacher', role: 'instructor', passwordHash },
    { id: peerId, andrewId: 'fixture-peer', role: 'instructor', passwordHash },
    { id: studentId, andrewId: 'fixture-student', role: 'student', passwordHash },
    { id: temporaryId, andrewId: 'fixture-temporary', role: 'instructor', passwordHash, mustChangePassword: true },
  ]);
  const session = (id: string, mustChangePassword = false) => createSession({ id, credentialVersion: 1, mustChangePassword });
  teacher = await session(teacherId); peer = await session(peerId); student = await session(studentId); temporary = await session(temporaryId, true);
});
after(async () => { if (cleanup) await cleanup(); });
test('only authenticated class members read; only verified instructors publish', async () => {
  await client.get(path).expect(401);
  await client.put(path).send({ body: 'Unverified', expectedVersion: 0, role: 'instructor' }).expect(401);
  await client.put(`${path}?role=instructor`).auth(student, { type: 'bearer' }).send({ body: 'Forged role', expectedVersion: 0, role: 'instructor' }).expect(403);
  const empty = await client.get(path).auth(student, { type: 'bearer' }).expect(200);
  assert.deepEqual(empty.body, { body: '', version: 0, updatedAt: null });
  assert.equal(empty.headers['cache-control'], 'no-store');
  assert.equal((await db.select().from(classUpdatesTable)).length, 0);
});
test('published Markdown and resource links persist across accounts and fresh sessions without author-ID disclosure', async () => {
  const body = 'Please review [the textbook](/materials?collection=textbook) and [the external handout](https://example.test/handout.pdf).';
  const saved = await client.put(path).auth(teacher, { type: 'bearer' }).send({ body, expectedVersion: 0, updatedBy: studentId }).expect(200);
  assert.equal(saved.body.body, body); assert.equal(saved.body.version, 1);
  assert.ok(Number.isFinite(Date.parse(saved.body.updatedAt)));
  assert.deepEqual(Object.keys(saved.body).sort(), ['body', 'updatedAt', 'version']);
  const fresh = await createSession({ id: studentId, credentialVersion: 1, mustChangePassword: false });
  assert.deepEqual((await client.get(path).auth(fresh, { type: 'bearer' }).expect(200)).body, saved.body);
  assert.deepEqual((await client.get(path).auth(peer, { type: 'bearer' }).expect(200)).body, saved.body);
  assert.equal((await db.select().from(classUpdatesTable))[0].updatedBy, teacherId);
});
test('stale and concurrent publications cannot silently overwrite another teacher', async () => {
  await client.put(path).auth(peer, { type: 'bearer' }).send({ body: 'Stale initial editor', expectedVersion: 0 }).expect(409);
  const results = await Promise.all([teacher, peer].map((token, i) => client.put(path).auth(token, { type: 'bearer' }).send({ body: `Concurrent update ${i}`, expectedVersion: 1 })));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const saved = (await client.get(path).auth(student, { type: 'bearer' }).expect(200)).body;
  assert.equal(saved.version, 2);
  assert.equal(saved.body, results.find(r => r.status === 200)!.body.body);
});
test('clearing is shared and retains its version so stale editors cannot resurrect content', async () => {
  const cleared = await client.put(path).auth(teacher, { type: 'bearer' }).send({ body: ' \n ', expectedVersion: 2 }).expect(200);
  assert.equal(cleared.body.body, ''); assert.equal(cleared.body.version, 3);
  assert.deepEqual((await client.get(path).auth(student, { type: 'bearer' }).expect(200)).body, cleared.body);
  for (const expectedVersion of [0, 1, 2]) await client.put(path).auth(peer, { type: 'bearer' }).send({ body: 'Old content', expectedVersion }).expect(409);
});
test('cross-site, non-JSON and invalid content cannot change the published update', async () => {
  const input = { body: 'Not allowed', expectedVersion: 3 };
  await client.put(path).auth(teacher, { type: 'bearer' }).set('Origin', 'https://attacker.invalid').send(input).expect(403);
  await client.put(path).auth(teacher, { type: 'bearer' }).set('Sec-Fetch-Site', 'cross-site').send(input).expect(403);
  await client.put(path).auth(teacher, { type: 'bearer' }).type('form').send(input).expect(415);
  for (const extra of [{ body: 'x'.repeat(6001) }, { body: null }, { expectedVersion: -1 }, { expectedVersion: '3' }, { expectedVersion: 1.5 }]) {
    await client.put(path).auth(teacher, { type: 'bearer' }).send({ ...input, ...extra }).expect(400);
  }
  assert.equal((await client.get(path).auth(student, { type: 'bearer' }).expect(200)).body.version, 3);
});
test('revocation, expired sessions and mandatory password change block publication immediately', async () => {
  await db.update(usersTable).set({ role: 'student' }).where(eq(usersTable.id, teacherId));
  await client.put(path).auth(teacher, { type: 'bearer' }).send({ body: 'Revoked', expectedVersion: 3 }).expect(403);
  await db.update(usersTable).set({ role: 'instructor' }).where(eq(usersTable.id, teacherId));
  await client.get(path).auth(temporary, { type: 'bearer' }).expect(403);
  await client.put(path).auth(temporary, { type: 'bearer' }).send({ body: 'Temporary', expectedVersion: 3 }).expect(403);
  await db.update(sessionsTable).set({ expire: new Date(0) }).where(eq(sessionsTable.sid, peer));
  await client.get(path).auth(peer, { type: 'bearer' }).expect(401);
  await client.put(path).auth(peer, { type: 'bearer' }).send({ body: 'Expired', expectedVersion: 3 }).expect(401);
});
