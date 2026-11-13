import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { db, usersTable, courseFileResources, courseFileVersions, tutorConversationsTable } from '@workspace/db';
import type { HandoutDocument } from '@workspace/api-zod';
import app from '../app';
import { startAuthTestSchema } from './auth-test-fixture';
import { createSession } from './auth';
import { hashPassword } from './passwords';
import { validateHandout, publishedWidgetContext } from './handout';
import { createTutorTopic, ownedTutorTopic } from './tutor-topics';
import { processTutorQuestion } from './question-processing';
import { anthropic } from '@workspace/integrations-anthropic-ai';

const api = request(app), teacherId = randomUUID(), studentId = randomUUID(), peerId = randomUUID();
const fileId = `handout-file-${randomUUID()}`, versionId = randomUUID();
let teacher: string, student: string, peer: string, cleanup: () => Promise<void>;
const get = (path: string, token = teacher) => api.get(`/api${path}`).auth(token, { type: 'bearer' });
const action = (revision: number) => ({ expectedAccountId: teacherId, expectedRevision: revision });
const save = (revision: number, document: HandoutDocument) => api.put('/api/instructor/handout').auth(teacher, { type: 'bearer' }).send({ ...action(revision), document });
const publish = (revision: number) => api.post('/api/instructor/handout/publish').auth(teacher, { type: 'bearer' }).send(action(revision));
const document: HandoutDocument = { title: 'Handout', description: 'A faculty-authored reading sequence.', nodes: [
  { id: 'sets', parentId: null, type: 'section', title: 'Sets', body: '' },
  { id: 'intersections', parentId: 'sets', type: 'chapter', title: 'Intersections', body: '' },
  { id: 'intro', parentId: 'intersections', type: 'text', title: 'Start here', body: 'Use the definition of $A\\cap B$.' },
  { id: 'file', parentId: 'intersections', type: 'file', title: 'Assigned reading', body: '', resourceId: fileId },
  { id: 'ask', parentId: 'intersections', type: 'chatbot', title: 'Discuss intersections', body: 'Ask one definition question at a time.' },
] };
before(async () => {
  cleanup = await startAuthTestSchema();
  const hash = await hashPassword('Synthetic isolated Handout test password');
  await db.insert(usersTable).values([
    { id: teacherId, andrewId: 'handout-fixture-prof', role: 'instructor', passwordHash: hash },
    { id: studentId, andrewId: 'handout-fixture-student', role: 'student', passwordHash: hash },
    { id: peerId, andrewId: 'handout-fixture-peer', role: 'student', passwordHash: hash },
  ]);
  teacher = await createSession({ id: teacherId, credentialVersion: 1, mustChangePassword: false });
  student = await createSession({ id: studentId, credentialVersion: 1, mustChangePassword: false });
  peer = await createSession({ id: peerId, credentialVersion: 1, mustChangePassword: false });
  await db.insert(courseFileResources).values({ id: fileId, title: 'Assigned reading', kind: 'upload', createdBy: teacherId });
  await db.insert(courseFileVersions).values({ id: versionId, resourceId: fileId, number: 1, title: 'Assigned reading', name: 'sets.pdf', contentType: 'application/pdf', size: 100, status: 'needs_review' });
});
after(async () => { if (cleanup) await cleanup(); });

test('Handout draft is instructor-only and student responses contain no draft data', async () => {
  await api.get('/api/handout').expect(401);
  await get('/instructor/handout', student).expect(403);
  const original = (await get('/handout', student).expect(200)).body;
  assert.equal(original.draft, undefined);
  assert.ok(original.document.nodes.some((n: { collection?: string }) => n.collection === 'notes'));
  const current = (await get('/instructor/handout').expect(200)).body;
  const saved = (await save(current.revision, document).expect(200)).body;
  assert.equal(saved.revision, current.revision + 1);
  assert.equal(saved.hasUnpublishedChanges, true);
  assert.deepEqual(saved.draft, document);
  assert.deepEqual((await get('/handout', peer).expect(200)).body, original);
  assert.deepEqual((await get('/instructor/handout').expect(200)).body.draft, document);
});

test('CAS, account checks, roles and invalid hierarchies cannot overwrite the shared draft', async () => {
  const current = (await get('/instructor/handout').expect(200)).body;
  const input = { ...action(current.revision), document };
  await api.put('/api/instructor/handout').auth(student, { type: 'bearer' }).send(input).expect(403);
  await api.put('/api/instructor/handout').auth(teacher, { type: 'bearer' }).send({ ...input, expectedAccountId: studentId }).expect(409);
  await save(current.revision - 1, document).expect(409);
  await save(current.revision, { ...document, nodes: [...document.nodes, document.nodes[0]] }).expect(422);
  await save(current.revision, { ...document, nodes: document.nodes.map(n => n.id === 'sets' ? { ...n, parentId: 'intersections' } : n) }).expect(422);
  await save(current.revision, { ...document, nodes: document.nodes.map(n => n.id === 'intro' ? { ...n, parentId: 'missing' } : n) }).expect(422);
  await save(current.revision, { ...document, title: '  ' }).expect(422);
  assert.equal((await get('/instructor/handout').expect(200)).body.revision, current.revision);
});

test('publishing cannot expose unreviewed files and succeeds only after the file itself is published', async () => {
  const current = (await get('/instructor/handout').expect(200)).body;
  await publish(current.revision).expect(422);
  assert.equal((await get('/instructor/handout').expect(200)).body.revision, current.revision);
  await db.update(courseFileVersions).set({ status: 'published', reviewedAt: new Date(), publishedAt: new Date() }).where(eq(courseFileVersions.id, versionId));
  await db.update(courseFileResources).set({ activeVersionId: versionId }).where(eq(courseFileResources.id, fileId));
  const result = (await publish(current.revision).expect(200)).body;
  assert.equal(result.hasUnpublishedChanges, false);
  assert.ok(result.publishedAt);
  assert.deepEqual((await get('/handout', student).expect(200)).body.document, document);
});

test('a published Handout remains editable through repeated save, reload and republish cycles', async () => {
  let current = (await get('/instructor/handout').expect(200)).body;
  let live: HandoutDocument = document;
  assert.ok(current.publishedAt);
  assert.deepEqual(current.draft, live);
  for (const description of ['First edit after publishing.', 'Another edit after republishing.', document.description]) {
    const edited: HandoutDocument = { ...document, description };
    const saved = (await save(current.revision, edited).expect(200)).body;
    assert.equal(saved.revision, current.revision + 1);
    assert.equal(saved.hasUnpublishedChanges, true);
    assert.deepEqual(saved.draft, edited);
    assert.deepEqual(saved.document, live);
    assert.deepEqual((await get('/handout', student).expect(200)).body.document, live);

    // A fresh editor load still gets an editable draft, not just the student-visible document.
    const reopened = (await get('/instructor/handout').expect(200)).body;
    assert.equal(reopened.revision, saved.revision);
    assert.deepEqual(reopened.draft, edited);
    assert.deepEqual(reopened.document, live);

    current = (await publish(reopened.revision).expect(200)).body;
    assert.equal(current.revision, reopened.revision + 1);
    assert.equal(current.hasUnpublishedChanges, false);
    assert.deepEqual(current.draft, edited);
    assert.deepEqual(current.document, edited);
    assert.deepEqual((await get('/handout', student).expect(200)).body.document, edited);
    live = edited;
  }
});

test('reordering and moving a chapter persist without changing its children or silently publishing', async () => {
  const current = (await get('/instructor/handout').expect(200)).body;
  const reordered: HandoutDocument = { ...document, nodes: [
    { id: 'proofs', parentId: null, type: 'section', title: 'Proofs', body: '' },
    ...document.nodes.map(n => n.id === 'intersections' ? { ...n, parentId: 'proofs' } : n).reverse(),
  ] };
  const saved = (await save(current.revision, reordered).expect(200)).body;
  assert.deepEqual(saved.draft.nodes, reordered.nodes);
  assert.deepEqual((await get('/handout', peer).expect(200)).body.document, document);
  const conflicts = await Promise.all([save(saved.revision, reordered), save(saved.revision, document)]);
  assert.deepEqual(conflicts.map(r => r.status).sort(), [200, 409]);
  const latest = (await get('/instructor/handout').expect(200)).body;
  const restored = (await save(latest.revision, document).expect(200)).body;
  await publish(restored.revision).expect(200);
});

test('AI widgets resolve only published configuration and create private source-context snapshots', async () => {
  await assert.rejects(publishedWidgetContext('missing'), /not published/);
  const config = await publishedWidgetContext('ask');
  assert.equal(config.chapter, 'Intersections');
  assert.equal(config.instructions, 'Ask one definition question at a time.');
  assert.ok(config.context.some(n => n.resourceId === fileId));
  const topic = await createTutorTopic(studentId, { kind: 'workspace', handoutWidgetId: 'ask' });
  assert.equal(topic.handoutWidgetId, 'ask');
  assert.equal(await ownedTutorTopic(peerId, topic.id), null);
  assert.equal(await ownedTutorTopic(teacherId, topic.id), null);
  const [before] = await db.select().from(tutorConversationsTable).where(eq(tutorConversationsTable.id, topic.id));
  const current = (await get('/instructor/handout').expect(200)).body;
  const changed = { ...document, nodes: document.nodes.map(n => n.id === 'ask' ? { ...n, body: 'New instructions for future chats.' } : n) };
  const saved = (await save(current.revision, changed).expect(200)).body;
  await publish(saved.revision).expect(200);
  const [after] = await db.select().from(tutorConversationsTable).where(eq(tutorConversationsTable.id, topic.id));
  assert.deepEqual(after.handoutContext, before.handoutContext);
  const model = mock.method(anthropic.messages, 'create', (async (input: { system: string }) => {
    assert.ok(input.system.includes('Ask one definition question at a time.'));
    assert.ok(input.system.includes('Intersections'));
    assert.ok(input.system.includes('lower-priority context'));
    assert.ok(input.system.includes('instructor-defined purpose'));
    assert.ok(!input.system.includes('ONE reasoning question'));
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({
      content: 'A configured concept self-check is ready.',
      citations: [], tags: [], safeFailure: true, mode: 'live',
    }) }] };
  }) as never);
  try {
    const reply = await processTutorQuestion({
      message: 'What should I check before proving set equality?', history: [], conversationId: topic.id,
      conversationAccountId: studentId, clientRequestId: randomUUID(),
    }, { id: studentId, role: 'student', mustChangePassword: false }, { warn() {} });
    assert.equal(reply.mode, 'live');
    assert.equal(reply.content, 'A configured concept self-check is ready.');
    assert.equal(reply.savedChat?.status, 'saved');
    assert.equal(model.mock.callCount(), 1);
  } finally { model.mock.restore(); }
  const newTopic = await createTutorTopic(studentId, { kind: 'workspace', handoutWidgetId: 'ask' });
  const [newRow] = await db.select().from(tutorConversationsTable).where(eq(tutorConversationsTable.id, newTopic.id));
  assert.equal(newRow.handoutContext?.instructions, 'New instructions for future chats.');
});

test('hidden files disappear from published Handout links and cannot be republished by a stale reference', async () => {
  await db.update(courseFileResources).set({ deletedAt: new Date() }).where(eq(courseFileResources.id, fileId));
  const publicDocument = (await get('/handout', student).expect(200)).body.document;
  assert.ok(!publicDocument.nodes.some((n: { resourceId?: string }) => n.resourceId === fileId));
  const current = (await get('/instructor/handout').expect(200)).body;
  await publish(current.revision).expect(422);
  assert.equal((await get('/instructor/handout').expect(200)).body.revision, current.revision);
});

test('removing layout items never deletes file bytes/versions or private chats, and empty layouts are valid', async () => {
  const current = (await get('/instructor/handout').expect(200)).body;
  const empty: HandoutDocument = { title: 'Handout', description: '', nodes: [] };
  const saved = (await save(current.revision, empty).expect(200)).body;
  await publish(saved.revision).expect(200);
  assert.deepEqual((await get('/handout', student).expect(200)).body.document.nodes, []);
  assert.equal((await db.select().from(courseFileVersions).where(eq(courseFileVersions.id, versionId))).length, 1);
  assert.equal((await db.select().from(tutorConversationsTable)).length, 2);
});

test('pure hierarchy validation accepts only sections, chapters and correctly bound content', () => {
  assert.doesNotThrow(() => validateHandout(document));
  assert.throws(() => validateHandout({ ...document, nodes: document.nodes.map(n => n.id === 'file' ? { ...n, resourceId: undefined } : n) }));
  assert.throws(() => validateHandout({ ...document, nodes: document.nodes.map(n => n.id === 'ask' ? { ...n, resourceId: fileId } : n) }));
});
