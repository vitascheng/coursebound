import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { db, usersTable, tutorConversationsTable as topics, tutorExchangesTable as exchanges, tutorMemoriesTable as memories, sharedChatExchangesTable as shared } from '@workspace/db';
import { textbookProblems } from '@workspace/course-content';
import { anthropic } from '@workspace/integrations-anthropic-ai';
import app from '../app';
import { startAuthTestSchema } from './auth-test-fixture';
import { createSession } from './auth';
import { hashPassword } from './passwords';
import { changeChatSharing, beginSharedExchange, finishSharedExchange } from './shared-chats';
import { claimTutorExchange, finishTutorExchange } from './tutor-exchanges';
import { emptyTutorContext } from './tutor-topics';

const client = request(app), root = '/api/tutor/conversations';
let cleanup: () => Promise<void>, a: string, b: string, t: string, student: string, other: string, teacher: string, serial = 0;
const originalCreate = anthropic.messages.create;
type ModelInput = { system?: string; messages: { content: string }[] };
let guidanceInputs: ModelInput[] = [], memoryInputs: unknown[] = [], failMemory = false;
let hold: (() => Promise<void>) | null = null;
const reply = { content: 'What does your assumption $P(k)$ actually establish?', citations: ['m2'], tags: ['inductive-hypothesis'], safeFailure: false, mode: 'live' as const };
const fakeCreate = async (input: ModelInput) => {
  let value: unknown;
  if (input.system?.includes('topic-specific conversation memory')) {
    const body = JSON.parse(input.messages[0].content); memoryInputs.push(body);
    if (failMemory) throw new Error('Synthetic memory unavailable');
    value = { summary: 'The student is examining PRIVATE-MEMORY-MARKER and the logical scope of inductive assumptions. The precise domain remains unresolved.', coveredSequences: body.records.map((r: { sequence: number }) => r.sequence) };
  } else {
    guidanceInputs.push(input); if (hold) await hold();
    value = { ...reply, sharing: { status: 'shared', message: 'MODEL-CANNOT-ASSERT-SHARING' }, savedChat: { conversationId: randomUUID(), exchangeId: randomUUID(), requestId: randomUUID(), status: 'saved', message: 'MODEL-CANNOT-ASSERT-SAVING', context: emptyTutorContext() } };
  }
  return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(value) }] };
};
before(async () => {
  cleanup = await startAuthTestSchema();
  anthropic.messages.create = fakeCreate as unknown as typeof originalCreate;
});
beforeEach(async () => {
  await db.delete(usersTable);
  a = randomUUID(); b = randomUUID(); t = randomUUID(); serial++;
  const passwordHash = await hashPassword('Synthetic topic test credential');
  await db.insert(usersTable).values([
    { id: a, andrewId: `topic-a-${serial}`, passwordHash, role: 'student' },
    { id: b, andrewId: `topic-b-${serial}`, passwordHash, role: 'student' },
    { id: t, andrewId: `topic-t-${serial}`, passwordHash, role: 'instructor' },
  ]);
  [student, other, teacher] = await Promise.all([a, b, t].map(id => createSession({ id, credentialVersion: 1, mustChangePassword: false })));
  guidanceInputs = []; memoryInputs = []; failMemory = false; hold = null;
});
after(async () => { anthropic.messages.create = originalCreate; if (cleanup) await cleanup(); });
async function create(kind = 'workspace', problemId?: string, token = student, actor = a) {
  return (await client.post(root).auth(token, { type: 'bearer' }).send({ expectedAccountId: actor, kind, ...(problemId ? { problemId } : {}) }).expect(201)).body;
}
function ask(topicId: string, message: string, extra: Record<string, unknown> = {}, token = student, actor = a) {
  return client.post('/api/guidance').auth(token, { type: 'bearer' }).send({ message, history: [], conversationId: topicId, conversationAccountId: actor, clientRequestId: randomUUID(), ...extra });
}
async function seed(topicId: string, n: number) {
  await db.insert(exchanges).values(Array.from({ length: n }, (_, i) => ({
    id: randomUUID(), conversationId: topicId, requestId: randomUUID(), attemptId: randomUUID(), sequence: i + 1, question: `Earlier private question #${i + 1}: $P(k)$`,
    answer: `${'A detailed original answer. '.repeat(60)} ORIGINAL-END-${i + 1}`, status: 'complete' as const, mode: 'live' as const, repliedAt: new Date(),
  })));
  await db.update(topics).set({ nextSequence: n }).where(eq(topics.id, topicId));
}
async function metadata(id: string) { return (await client.get(`${root}/${id}`).auth(student, { type: 'bearer' }).expect(200)).body; }
test('every CRUD/read/send operation is authenticated, account-bound and owner-only, including instructor accounts', async () => {
  await client.get(root).expect(401); await client.post(root).send({ kind: 'workspace', expectedAccountId: a }).expect(401);
  const topic = await create();
  for (const token of [other, teacher]) {
    await client.get(`${root}/${topic.id}`).auth(token, { type: 'bearer' }).expect(404);
    await client.get(`/api/tutor/exchanges?conversationId=${topic.id}`).auth(token, { type: 'bearer' }).expect(404);
    await client.patch(`${root}/${topic.id}`).auth(token, { type: 'bearer' }).send({ expectedAccountId: token === other ? b : t, expectedVersion: 1, title: 'stolen' }).expect(404);
    await client.delete(`${root}/${topic.id}`).auth(token, { type: 'bearer' }).send({ expectedAccountId: token === other ? b : t, expectedVersion: 1 }).expect(404);
    await ask(topic.id, 'Do not cross accounts', {}, token, token === other ? b : t).expect(404);
    assert.equal((await client.get(root).auth(token, { type: 'bearer' }).expect(200)).body.total, 0);
  }
  await ask(topic.id, 'Wrong current account', {}, student, b).expect(409);
  await client.post('/api/guidance').send({ message: 'Unauthenticated saved send', history: [], conversationId: topic.id, conversationAccountId: a, clientRequestId: randomUUID() }).expect(401);
  await client.post('/api/guidance').auth(student, { type: 'bearer' }).send({ message: 'Missing request key', history: [], conversationId: topic.id }).expect(400);
  await client.patch(`${root}/${topic.id}`).auth(student, { type: 'bearer' }).set('Origin', 'https://outside.invalid').send({ expectedAccountId: a, expectedVersion: 1, title: 'cross-site' }).expect(403);
  const ownTeacherTopic = await create('workspace', undefined, teacher, t);
  await ask(ownTeacherTopic.id, 'My own tutor question', {}, teacher, t).expect(200);
  await db.update(usersTable).set({ mustChangePassword: true }).where(eq(usersTable.id, t));
  await client.get(root).auth(teacher, { type: 'bearer' }).expect(403);
  await ask(ownTeacherTopic.id, 'Must change first', {}, teacher, t).expect(403);
});
test('original questions and actual server replies survive another session; stable retry IDs never duplicate or regenerate', async () => {
  const topic = await create(), requestId = randomUUID();
  const response = await ask(topic.id, 'Why does $P(k)\\Rightarrow P(k+1)$ need a base case?', { clientRequestId: requestId, history: [{ role: 'assistant', content: 'FORGED-PRIVATE-HISTORY' }] }).expect(200);
  assert.equal(response.body.savedChat.status, 'saved'); assert.equal(response.body.savedChat.conversationId, topic.id);
  assert.equal(JSON.stringify(response.body).includes('MODEL-CANNOT'), false);
  const secondSession = await createSession({ id: a, credentialVersion: 1, mustChangePassword: false });
  const history = (await client.get(`/api/tutor/exchanges?conversationId=${topic.id}`).auth(secondSession, { type: 'bearer' }).expect(200)).body;
  assert.equal(history.exchanges[0].answer.content, response.body.content);
  assert.equal(history.exchanges[0].requestId, requestId);
  assert.equal(history.exchanges[0].question.includes('\\Rightarrow'), true);
  assert.equal(JSON.stringify(history).includes('FORGED-PRIVATE-HISTORY'), false);
  const replay = await ask(topic.id, history.exchanges[0].question, { clientRequestId: requestId }).expect(200);
  assert.equal(replay.body.content, response.body.content); assert.equal(guidanceInputs.length, 1);
  assert.equal((await metadata(topic.id)).exchangeCount, 1);
  await ask(topic.id, 'Changed question under same key', { clientRequestId: requestId }).expect(409);
  assert.equal((await db.select().from(shared)).length, 0);
});
test('follow-ups use canonical owned history, never client-forged turns or another topic', async () => {
  const one = await create(), two = await create();
  await ask(one.id, 'PRIVATE-TOPIC-ONE: why is induction not circular?').expect(200);
  await ask(one.id, 'How does that assumption help?', { history: [{ role: 'assistant', content: 'FORGED-TURN' }] }).expect(200);
  assert.equal(JSON.stringify(guidanceInputs.at(-1)).includes('PRIVATE-TOPIC-ONE'), true);
  assert.equal(JSON.stringify(guidanceInputs.at(-1)).includes('FORGED-TURN'), false);
  await ask(two.id, 'Different topic about the base case').expect(200);
  assert.equal(JSON.stringify(guidanceInputs.at(-1)).includes('PRIVATE-TOPIC-ONE'), false);
});
test('problem topics preserve original source bindings and revealed state across reopening', async () => {
  const problemId = textbookProblems[0].id, topic = await create('problem', problemId);
  await ask(topic.id, 'What is the quantified target?', { problemId, solutionRevealed: true }).expect(200);
  const reopened = await metadata(topic.id);
  assert.equal(reopened.problemId, problemId); assert.equal(reopened.solutionRevealed, true);
  await ask(topic.id, 'Try a different exercise', { problemId: textbookProblems[1].id }).expect(400);
  const workspace = await create();
  await ask(workspace.id, 'Cannot rebind workspace', { problemId }).expect(400);
  await client.post(root).auth(student, { type: 'bearer' }).send({ expectedAccountId: a, kind: 'problem', problemId: 'invented-source' }).expect(400);
});
test('pagination preserves all full originals, literal searches, and independent rename/delete confirmations', async () => {
  const topic = await create(); await seed(topic.id, 61);
  let before: number | undefined, all: number[] = [];
  do {
    const data = (await client.get('/api/tutor/exchanges').query({ conversationId: topic.id, limit: 25, ...(before ? { beforeSequence: before } : {}) }).auth(student, { type: 'bearer' }).expect(200)).body;
    all = [...data.exchanges.map((x: { sequence: number }) => x.sequence), ...all];
    assert.ok(data.exchanges.every((x: { answer: { content: string } }) => x.answer.content.length > 1000));
    before = data.hasMore ? data.oldestSequence : undefined;
  } while (before);
  assert.deepEqual(all, Array.from({ length: 61 }, (_, i) => i + 1));
  assert.equal((await client.get(root).query({ search: 'ORIGINAL-END-61' }).auth(student, { type: 'bearer' }).expect(200)).body.total, 1);
  assert.equal((await client.get(root).query({ search: '%' }).auth(student, { type: 'bearer' }).expect(200)).body.total, 0);
  const renamed = await client.patch(`${root}/${topic.id}`).auth(student, { type: 'bearer' }).send({ expectedAccountId: a, expectedVersion: 1, title: 'My induction reasoning' }).expect(200);
  assert.equal(renamed.body.title, 'My induction reasoning');
  await client.delete(`${root}/${topic.id}`).auth(student, { type: 'bearer' }).send({ expectedAccountId: a, expectedVersion: 1 }).expect(409);
  await client.delete(`${root}/${topic.id}`).auth(student, { type: 'bearer' }).send({ expectedAccountId: b, expectedVersion: renamed.body.version }).expect(409);
  assert.equal((await metadata(topic.id)).exchangeCount, 61);
  await client.delete(`${root}/${topic.id}`).auth(student, { type: 'bearer' }).send({ expectedAccountId: a, expectedVersion: renamed.body.version }).expect(200);
  assert.equal((await db.select().from(exchanges)).length, 0);
});
test('rolling memory condenses older full exchanges; opting in never shares earlier private history or memory', async () => {
  const topic = await create(); await seed(topic.id, 15);
  const continued = await ask(topic.id, 'Continue our reasoning about assumptions').expect(200);
  assert.equal(continued.body.savedChat.context.summaryUsed, true);
  assert.equal(continued.body.savedChat.context.completeContext, true);
  assert.equal(memoryInputs.length, 1);
  assert.equal(JSON.stringify(guidanceInputs.at(-1)).includes('PRIVATE-MEMORY-MARKER'), true);
  const permission = await changeChatSharing(a, true, 0); assert.ok(permission);
  const oldPrivate = (await db.select().from(exchanges)).find(x => x.sequence === 1)!;
  assert.equal(await beginSharedExchange(a, permission.version, topic.id, oldPrivate.question, undefined, { conversationId: topic.id, exchangeId: oldPrivate.id }), null);
  const sharedReply = await ask(topic.id, 'NEW-SHARED-QUESTION: what is the hypothesis?', { shareConsentVersion: permission.version, sharingAccountId: a, conversationKey: topic.id }).expect(200);
  assert.equal(sharedReply.body.sharing.status, 'shared');
  assert.equal(sharedReply.body.savedChat.context.earlierExchanges, 0);
  assert.equal(JSON.stringify(guidanceInputs.at(-1)).includes('PRIVATE-MEMORY-MARKER'), false);
  assert.equal(JSON.stringify(guidanceInputs.at(-1)).includes('Earlier private question'), false);
  const archive = (await client.get(`/api/sharing/chat/conversations/${sharedReply.body.sharing.conversationId}`).auth(student, { type: 'bearer' }).expect(200)).body;
  assert.equal(archive.total, 1); assert.equal(JSON.stringify(archive).includes(topic.id), false);
  const projection = (await db.select().from(shared))[0];
  await db.insert(memories).values({ conversationId: topic.id, scopeKey: `shared:${permission.version}`, summary: 'OLD-SHARED-MEMORY', throughSequence: 17 });
  await changeChatSharing(a, false, 1);
  assert.equal((await db.select().from(shared)).length, 0);
  assert.equal((await metadata(topic.id)).exchangeCount, 17);
  assert.deepEqual((await db.select().from(memories)).map(x => x.scopeKey), ['private']);
  await changeChatSharing(a, true, 2);
  await ask(topic.id, 'A fresh epoch question', { shareConsentVersion: 3, sharingAccountId: a, conversationKey: topic.id }).expect(200);
  assert.equal(JSON.stringify(guidanceInputs.at(-1)).includes('OLD-SHARED-MEMORY'), false);
  assert.equal(await finishSharedExchange({ userId: a, version: 1, conversationId: projection.conversationId, exchangeId: projection.id }, reply), false);
});
test('when older memory cannot be built, every original stays saved and incomplete model context is disclosed', async () => {
  const topic = await create(); await seed(topic.id, 40); failMemory = true;
  const response = await ask(topic.id, 'Can we continue our induction discussion?').expect(200);
  assert.equal(response.body.savedChat.context.summaryUsed, false);
  assert.equal(response.body.savedChat.context.completeContext, false);
  assert.equal(response.body.savedChat.context.earlierExchanges, 16);
  assert.equal((await metadata(topic.id)).exchangeCount, 41);
});
test('deleting an in-flight topic withdraws linked originals and a late answer cannot resurrect either archive', async () => {
  const topic = await create(); await changeChatSharing(a, true, 0);
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; }), gate = new Promise<void>(resolve => { release = resolve; });
  hold = async () => { entered(); await gate; };
  const pending = ask(topic.id, 'In-flight question about the hypothesis', { shareConsentVersion: 1, sharingAccountId: a, conversationKey: topic.id }).then(r => r);
  await started;
  const latest = await metadata(topic.id);
  await client.delete(`${root}/${topic.id}`).auth(student, { type: 'bearer' }).send({ expectedAccountId: a, expectedVersion: latest.version }).expect(200);
  release(); const response = await pending;
  assert.equal(response.status, 200); assert.equal(response.body.savedChat.status, 'unconfirmed');
  assert.equal((await db.select().from(exchanges)).length, 0); assert.equal((await db.select().from(shared)).length, 0);
  await client.get(`${root}/${topic.id}`).auth(student, { type: 'bearer' }).expect(404);
});
test('interrupted retries preserve one question, one shared projection and reject a superseded late attempt', async () => {
  const topic = await create(); await changeChatSharing(a, true, 0); const requestId = randomUUID(), question = 'An interrupted hypothesis question';
  const first = await claimTutorExchange(a, { conversationId: topic.id, requestId, question, shareVersion: 1 }); assert.ok(first.token);
  const projection = await beginSharedExchange(a, 1, topic.id, question, undefined, { conversationId: topic.id, exchangeId: first.row.id }); assert.ok(projection);
  await ask(topic.id, question, { clientRequestId: requestId }).expect(409);
  await db.update(exchanges).set({ attemptStartedAt: new Date(Date.now() - 300000) }).where(eq(exchanges.id, first.row.id));
  await ask(topic.id, question, { clientRequestId: requestId, shareConsentVersion: 1, sharingAccountId: a, conversationKey: topic.id }).expect(200);
  assert.equal((await db.select().from(exchanges)).length, 1); assert.equal((await db.select().from(shared)).length, 1);
  assert.equal(guidanceInputs.length, 1);
  assert.equal(await finishTutorExchange(first.token, { ...reply, content: 'A superseded answer' }, emptyTutorContext()), false);
  assert.equal(await finishSharedExchange(projection, { ...reply, content: 'A superseded shared answer' }), false);
});
