import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { db, usersTable, sharedChatsTable, chatSharingTable, sharedChatExchangesTable } from '@workspace/db';
import { anthropic } from '@workspace/integrations-anthropic-ai';
import app from '../app';
import { startAuthTestSchema } from './auth-test-fixture';
import { createSession } from './auth';
import { hashPassword } from './passwords';
import { beginSharedExchange, finishSharedExchange, changeChatSharing, sharedChatCorpus } from './shared-chats';
import { evidenceBatches, validateNotes } from './shared-chat-analysis';
import { clearChatDigests } from './shared-chat-digest-cache';

const client = request(app), a = randomUUID(), b = randomUUID(), t = randomUUID();
let student: string, other: string, teacher: string, cleanup: () => Promise<void>;
const status = '/api/sharing/chat', library = '/api/instructor/shared-chats';
const originalCreate = anthropic.messages.create;
let modelInputs: unknown[] = [];
let guidanceInputs: Parameters<typeof fakeModel>[0][] = [];
function fakeModel(input: { system?: string; messages: { content: string }[] }) {
  const text = input.messages.at(-1)!.content;
  if (input.system?.includes('Read EVERY part completely')) {
    const body = JSON.parse(text); modelInputs.push(body);
    return { notes: body.parts.map((p: { id: string; text: string }) => ({
      id: p.id, topic: p.text.includes('surjective') ? 'Surjectivity and quantifiers' : 'Precise induction reasoning',
      difficulty: 'A specific question about the hypotheses and logical step, not just a broad tag.',
      aiGuidance: 'The AI asked for a justification.', uncertainty: 'A later student justification is not available.',
    })) };
  }
  if (input.system?.includes('Synthesize the complete')) {
    const body = JSON.parse(text); modelInputs.push(body);
    const ids = [...new Set<string>(body.notes.map((n: { source: string }) => n.source))];
    return { content: '## Specific difficulties\n\nThe student asked about the logical scope of the claim and received a follow-up question [E1]. This is a proposed teaching response, not a diagnosis.', groups: [{ title: 'Logical scope and hypotheses', summary: 'Review the exact domain and what has actually been established.', ids }] };
  }
  guidanceInputs.push(input);
  return { content: `What does your hypothesis establish for $k$?${text.includes('PRIVATE-OLD') ? ' PRIVATE-OLD-LEAK' : ''}`, citations: ['m2'], tags: ['inductive-hypothesis'], safeFailure: false, mode: 'live' };
}
before(async () => {
  cleanup = await startAuthTestSchema();
  const passwordHash = await hashPassword('Synthetic shared conversation password');
  await db.insert(usersTable).values([
    { id: a, andrewId: 'fixture-chat-a', passwordHash, role: 'student' },
    { id: b, andrewId: 'fixture-chat-b', passwordHash, role: 'student' },
    { id: t, andrewId: 'fixture-chat-teacher', passwordHash, role: 'instructor' },
  ]);
  const login = (id: string) => createSession({ id, credentialVersion: 1, mustChangePassword: false });
  student = await login(a); other = await login(b); teacher = await login(t);
  anthropic.messages.create = (async (input: Parameters<typeof fakeModel>[0]) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(fakeModel(input)) }] })) as unknown as typeof originalCreate;
});
beforeEach(async () => {
  await db.delete(sharedChatsTable); await db.delete(chatSharingTable);
  clearChatDigests(); modelInputs = []; guidanceInputs = [];
});
after(async () => { anthropic.messages.create = originalCreate; if (cleanup) await cleanup(); });
const consentInput = (enabled: boolean, expectedVersion: number, expectedAccountId = a) => ({ enabled, expectedVersion, expectedAccountId });
async function seed(owner = a, question = 'Why is the inductive hypothesis not circular?', key = randomUUID(), answer = 'State the conditional claim precisely.') {
  const state = await changeChatSharing(owner, true, 0); assert.ok(state);
  const capture = await beginSharedExchange(owner, state.version, key, question); assert.ok(capture);
  assert.equal(await finishSharedExchange(capture, { content: answer, mode: 'live', citations: ['m2'] }), true);
  return capture;
}
test('new-student recommendations do not authorize sharing and declining persists as an explicit choice', async () => {
  await db.insert(chatSharingTable).values({ userId: a, needsConfirmation: true });
  const pending = (await client.get(status).auth(student, { type: 'bearer' }).expect(200)).body;
  assert.equal(pending.needsConfirmation, true);
  assert.equal(pending.enabled, false);
  assert.equal(await beginSharedExchange(a, 0, randomUUID(), 'Not authorized'), null);
  const declined = (await client.put(status).auth(student, { type: 'bearer' }).send(consentInput(false, 0)).expect(200)).body;
  assert.equal(declined.enabled, false);
  assert.equal(declined.needsConfirmation, false);
  assert.equal(declined.version, 1);
  await client.put(status).auth(student, { type: 'bearer' }).send(consentInput(true, 0)).expect(409);
  const reloaded = (await client.get(status).auth(student, { type: 'bearer' }).expect(200)).body;
  assert.equal(reloaded.enabled, false);
  assert.equal(reloaded.needsConfirmation, false);
});

test('confirming a new-student recommendation enables future sharing only', async () => {
  await db.insert(chatSharingTable).values({ userId: a, needsConfirmation: true });
  const confirmed = (await client.put(status).auth(student, { type: 'bearer' }).send(consentInput(true, 0)).expect(200)).body;
  assert.equal(confirmed.enabled, true);
  assert.equal(confirmed.needsConfirmation, false);
  assert.equal(confirmed.version, 1);
  assert.equal(confirmed.sharedExchanges, 0);
  assert.equal(await beginSharedExchange(a, 0, randomUUID(), 'Old permission'), null);
  assert.ok(await beginSharedExchange(a, 1, randomUUID(), 'New question'));
});

test('full sharing starts off; legacy tag opt-in and old private history never authorize or backfill it', async () => {
  await client.put('/api/contribution').send({ enabled: true, tags: ['base-case'] }).expect(200);
  const s = (await client.get(status).auth(student, { type: 'bearer' }).expect(200)).body;
  assert.equal(s.enabled, false); assert.equal(s.version, 0);
  assert.equal(s.needsConfirmation, false);
  const reply = await client.post('/api/guidance').auth(student, { type: 'bearer' }).send({ message: 'Where is the base case?', history: [{ role: 'user', content: 'PRIVATE-BEFORE-CONSENT' }] }).expect(200);
  assert.equal(reply.body.sharing, undefined);
  assert.equal((await db.select().from(sharedChatExchangesTable)).length, 0);
});
test('read and write permission is checked independently; no demo role or supplied actor can grant access', async () => {
  for (const path of [status, `${status}/conversations`, library]) await client.get(path).expect(401);
  await client.put(status).send(consentInput(true, 0)).expect(401);
  await client.get(library).auth(student, { type: 'bearer' }).expect(403);
  await client.put(status).auth(teacher, { type: 'bearer' }).send(consentInput(true, 0, t)).expect(403);
  await client.put(status).auth(student, { type: 'bearer' }).send({ ...consentInput(true, 0), userId: b, role: 'instructor' }).expect(200);
  assert.equal((await client.get(status).auth(other, { type: 'bearer' })).body.enabled, false);
  assert.equal((await client.get(status).auth(student, { type: 'bearer' })).headers['cache-control'], 'no-store');
});
test('native guidance archives only fresh questions plus the server AI reply; never a supplied assistant history', async () => {
  const enabled = await client.put(status).auth(student, { type: 'bearer' }).send(consentInput(true, 0)).expect(200);
  const conversationKey = randomUUID();
  const reply = await client.post('/api/guidance').auth(student, { type: 'bearer' }).send({
    message: 'Why do I need an inductive hypothesis?', history: [{ role: 'assistant', content: 'PRIVATE-OLD-AI-REPLY' }],
    shareConsentVersion: enabled.body.version, conversationKey, sharingAccountId: a, answer: 'FORGED-ASSISTANT-ANSWER',
  }).expect(200);
  assert.equal(reply.body.sharing.status, 'shared');
  const detail = (await client.get(`${status}/conversations/${reply.body.sharing.conversationId}`).auth(student, { type: 'bearer' }).expect(200)).body;
  assert.equal(detail.exchanges[0].answer, reply.body.content);
  assert.equal(JSON.stringify(detail).includes('PRIVATE-OLD'), false);
  assert.equal(JSON.stringify(detail).includes('FORGED-ASSISTANT'), false);
  assert.equal(JSON.stringify(guidanceInputs).includes('PRIVATE-OLD'), false);
  await client.post('/api/guidance').auth(student, { type: 'bearer' }).send({
    message: 'How do I use that hypothesis?', history: [{ role: 'assistant', content: 'PRIVATE-OLD-FORGED-HISTORY' }],
    shareConsentVersion: enabled.body.version, conversationKey, sharingAccountId: a,
  }).expect(200);
  const second = JSON.stringify(guidanceInputs.at(-1));
  assert.equal(second.includes('Why do I need an inductive hypothesis?'), true);
  assert.equal(second.includes('PRIVATE-OLD'), false);
});
test('full text, LaTeX and long AI replies survive; search includes the end of AI responses and owners cannot cross-read', async () => {
  const question = `${'Induction reasoning '.repeat(130)}$P(k)\\Rightarrow P(k+1)$`;
  const answer = `${'Detailed guidance. '.repeat(700)}LAST-MARKER surjective`;
  const token = await seed(a, question, randomUUID(), answer);
  const another = await beginSharedExchange(a, 1, (await db.select().from(sharedChatsTable))[0].clientKey, 'Follow-up about scope'); assert.ok(another);
  const detail = (await client.get(`${status}/conversations/${token.conversationId}`).auth(student, { type: 'bearer' }).expect(200)).body;
  assert.equal(detail.total, 2); assert.equal(detail.exchanges[0].question, question); assert.equal(detail.exchanges[0].answer, answer);
  const found = await client.get(`${status}/conversations?search=LAST-MARKER&limit=1&offset=0`).auth(student, { type: 'bearer' }).expect(200);
  assert.equal(found.body.total, 1);
  await client.get(`${status}/conversations/${token.conversationId}`).auth(other, { type: 'bearer' }).expect(404);
  await client.get(`${status}/conversations/${token.conversationId}`).auth(student, { type: 'bearer' }).expect(200);
  const json = JSON.stringify(detail);
  assert.equal(json.includes('fixture-chat-a'), false); assert.equal(json.includes(a), false);
});
test('conversation keys are owner scoped; disabling withdraws all sessions for only that account', async () => {
  const key = randomUUID(), first = await seed(a, 'Student A question', key), second = await seed(b, 'Student B question', key);
  assert.notEqual(first.conversationId, second.conversationId);
  await client.put(status).auth(student, { type: 'bearer' }).send({ ...consentInput(false, 1), userId: b }).expect(200);
  await client.get(`${status}/conversations/${first.conversationId}`).auth(student, { type: 'bearer' }).expect(404);
  await client.get(`${status}/conversations/${second.conversationId}`).auth(other, { type: 'bearer' }).expect(200);
  assert.equal((await client.get(status).auth(student, { type: 'bearer' })).body.sharedExchanges, 0);
});
test('withdrawal and re-opt-in cannot be undone by stale clients or in-flight AI replies', async () => {
  const first = await seed();
  await changeChatSharing(a, false, 1); await changeChatSharing(a, true, 2);
  assert.equal(await finishSharedExchange(first, { content: 'A late answer must not resurrect withdrawn text', mode: 'live', citations: [] }), false);
  assert.equal(await beginSharedExchange(a, 1, randomUUID(), 'Old browser request'), null);
  await client.put(status).auth(student, { type: 'bearer' }).send(consentInput(true, 1)).expect(409);
  assert.equal((await db.select().from(sharedChatExchangesTable)).length, 0);
});
test('concurrent consent writes require a fresh confirmation, and invalid/cross-origin writes do not change consent', async () => {
  const results = await Promise.all([true, false].map(enabled => client.put(status).auth(student, { type: 'bearer' }).send(consentInput(enabled, 0))));
  // An idempotent false/false write may complete before opt-in; it cannot grant permission.
  assert.ok(results.some(r => r.status === 200)); assert.ok(results.every(r => [200, 409].includes(r.status)));
  const s = (await client.get(status).auth(student, { type: 'bearer' })).body;
  await client.put(status).auth(student, { type: 'bearer' }).set('Origin', 'https://outside.invalid').send(consentInput(!s.enabled, s.version)).expect(403);
  await client.put(status).auth(student, { type: 'bearer' }).type('form').send({ enabled: 'true', expectedVersion: 0 }).expect(415);
  await client.put(status).auth(student, { type: 'bearer' }).send({ ...consentInput(true, 0), expectedVersion: '0' }).expect(400);
});
test('stale account tabs cannot opt another account in or archive questions under its identity', async () => {
  await client.put(status).auth(other, { type: 'bearer' }).send(consentInput(true, 0, a)).expect(409);
  assert.equal((await client.get(status).auth(other, { type: 'bearer' })).body.enabled, false);
  await changeChatSharing(b, true, 0);
  const reply = await client.post('/api/guidance').auth(other, { type: 'bearer' }).send({
    message: 'This was typed under another account', history: [], shareConsentVersion: 1, sharingAccountId: a, conversationKey: randomUUID(),
  }).expect(200);
  assert.equal(reply.body.sharing.status, 'not_shared');
  assert.equal((await db.select().from(sharedChatExchangesTable)).length, 0);
});
test('AI analysis reads every question and reply but releases no raw text, source IDs or transcript links', async () => {
  await seed(a, 'An induction question', randomUUID(), 'A full answer LAST-MARKER');
  await seed(b, 'How does surjective relate to an existential quantifier?');
  const reply = await client.post('/api/instructor/chat').auth(teacher, { type: 'bearer' }).send({ message: 'Write a nuanced weekly report', history: [], scope: 'shared', period: 'last_24_hours', useSharedChats: true }).expect(200);
  const e = reply.body.snapshot.chatEvidence;
  assert.equal(e.exchangeCount, 2); assert.equal(e.readExchanges, 2); assert.deepEqual(e.sources, []);
  assert.equal(e.groups[0].count, 2); assert.ok(e.groups[0].title !== 'base-case');
  assert.deepEqual(e.groups[0].exchangeIds, []);
  assert.doesNotMatch(JSON.stringify(reply.body), /tab=shared-chats|LAST-MARKER|fixture-chat|[a-f0-9]{8}-[a-f0-9-]{27}/);
  const rawInputs = JSON.stringify(modelInputs);
  assert.match(rawInputs, /full answer LAST-MARKER/); assert.match(rawInputs, /surjective/);
  assert.equal(rawInputs.includes('fixture-chat-a'), false);
  const synthesis = modelInputs.at(-1) as Record<string, unknown>;
  assert.equal(synthesis.fullTextEvidence, undefined);
  assert.doesNotMatch(JSON.stringify(synthesis), /LAST-MARKER|How does surjective/);
  assert.match(reply.body.content, /logical scope/);
});
test('zero opt-ins produce an honest empty report, never a simulated or tag-only substitute', async () => {
  const reply = await client.post('/api/instructor/chat').auth(teacher, { type: 'bearer' }).send({ message: 'Weekly report', history: [], scope: 'shared', period: 'all_time', useSharedChats: true }).expect(200);
  assert.equal(reply.body.snapshot.chatEvidence.exchangeCount, 0); assert.equal(reply.body.mode, 'fallback'); assert.equal(modelInputs.length, 0);
});
test('full analysis cannot return evidence withdrawn while the AI is reading it', async () => {
  await seed();
  const previous = anthropic.messages.create;
  let withdrawn = false;
  anthropic.messages.create = (async (input: Parameters<typeof fakeModel>[0]) => {
    if (!withdrawn && input.system?.includes('Read EVERY part completely')) { withdrawn = true; await changeChatSharing(a, false, 1); }
    return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(fakeModel(input)) }] };
  }) as unknown as typeof originalCreate;
  try {
    await client.post('/api/instructor/chat').auth(teacher, { type: 'bearer' }).send({ message: 'Weekly report', history: [], scope: 'shared', period: 'all_time', useSharedChats: true }).expect(409);
  } finally { anthropic.messages.create = previous; }
});
test('batching preserves every character of large exchanges and rejects missing notes', async () => {
  await seed(a, 'A full question', randomUUID(), 'x'.repeat(130000));
  const rows = await sharedChatCorpus('all_time'), batches = evidenceBatches(rows), parts = batches.flat();
  assert.ok(parts.length >= 3); assert.equal(parts.map(p => p.text).join('').match(/x/g)?.length, 130000);
  assert.throws(() => validateNotes({ notes: [] }, parts), /coverage/);
  assert.doesNotMatch(JSON.stringify(parts.map(({ text: _, ...part }) => part)), /[a-f0-9]{8}-[a-f0-9-]{27}/);
});
test('revoked instructor roles cannot read raw conversations', async () => {
  const item = await seed();
  await db.update(usersTable).set({ role: 'student' }).where(eq(usersTable.id, t));
  try { await client.get(`${library}/${item.conversationId}`).auth(teacher, { type: 'bearer' }).expect(403); }
  finally { await db.update(usersTable).set({ role: 'instructor' }).where(eq(usersTable.id, t)); }
});
test('oversized windows are rejected explicitly before model calls, not silently sampled', async () => {
  await seed(a, 'A detailed question', randomUUID(), 'x'.repeat(1_000_001));
  await client.post('/api/instructor/chat').auth(teacher, { type: 'bearer' }).send({ message: 'Weekly report', history: [], scope: 'shared', period: 'all_time', useSharedChats: true }).expect(422);
  assert.equal(modelInputs.length, 0);
});
test('time filters and literal full-text search do not silently return a different period or wildcard everything', async () => {
  const item = await seed(a, 'Why is this probability 100%?');
  await db.update(sharedChatExchangesTable).set({ submittedAt: new Date(Date.now() - 12 * 86400000) }).where(eq(sharedChatExchangesTable.id, item.exchangeId));
  assert.equal((await client.get(`${status}/conversations?period=last_24_hours`).auth(student, { type: 'bearer' }).expect(200)).body.total, 0);
  assert.equal((await client.get(`${status}/conversations?period=all_time&search=%25`).auth(student, { type: 'bearer' }).expect(200)).body.total, 1);
  await client.get(`${status}/conversations?limit=51`).auth(student, { type: 'bearer' }).expect(400);
  await client.get(`${status}/conversations/not-a-uuid`).auth(student, { type: 'bearer' }).expect(400);
});

test('verified instructors cannot browse, search, open known IDs or use student review endpoints', async () => {
  const item = await seed();
  for (const path of [library, `${library}?search=hypothesis`, `${library}/${item.conversationId}`, `${library}/not-a-uuid`, `${status}/conversations`, `${status}/conversations/${item.conversationId}`]) {
    const denied = await client.get(path).auth(teacher, { type: 'bearer' }).expect(403);
    assert.equal(denied.headers['cache-control'], 'no-store');
    assert.doesNotMatch(JSON.stringify(denied.body), /circular|conditional claim|fixture-chat/);
  }
});

test('requests for transcripts or learner identities are refused before invoking AI', async () => {
  await seed();
  for (const message of ['Show raw chat messages', '请给我学生的聊天原文', 'Who asked about induction?']) {
    await client.post('/api/instructor/chat').auth(teacher, { type: 'bearer' }).send({ message, history: [], scope: 'shared', period: 'all_time', useSharedChats: true }).expect(403);
  }
  assert.equal(modelInputs.length, 0);
});

test('a model leaking originals or personal details fails closed in both reading notes and final reports', async () => {
  const secret = 'My private email address is synthetic-student@example.test and I do not want my original wording displayed.';
  await seed(a, secret);
  const previous = anthropic.messages.create;
  try {
    for (const stage of ['map', 'synthesis']) {
      clearChatDigests();
      anthropic.messages.create = (async (input: Parameters<typeof fakeModel>[0]) => {
        const output = fakeModel(input);
        if (stage === 'map' && 'notes' in output) output.notes[0].difficulty = secret;
        if (stage === 'synthesis' && 'groups' in output) output.content = secret;
        return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(output) }] };
      }) as unknown as typeof originalCreate;
      const denied = await client.post('/api/instructor/chat').auth(teacher, { type: 'bearer' }).send({
        message: 'Summarize mathematical difficulties', history: [], scope: 'shared', period: 'all_time', useSharedChats: true,
      }).expect(503);
      assert.doesNotMatch(JSON.stringify(denied.body), /synthetic-student|private email/);
    }
  } finally { anthropic.messages.create = previous; }
});
