// Explicit live-provider smoke check, never included in the routine test suite.
// Run with: pnpm --filter @workspace/scripts exec tsx verify-handout-chat.ts
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { db, usersTable } from '@workspace/db';
import { startAuthTestSchema } from '../artifacts/api-server/src/lib/auth-test-fixture';
import { hashPassword } from '../artifacts/api-server/src/lib/passwords';
import { getHandout, writeHandout } from '../artifacts/api-server/src/lib/handout';
import { createTutorTopic, ownedTutorTopic } from '../artifacts/api-server/src/lib/tutor-topics';
import { processTutorQuestion } from '../artifacts/api-server/src/lib/question-processing';

const cleanup = await startAuthTestSchema();
try {
  const teacher = randomUUID(), student = randomUUID(), peer = randomUUID();
  const hash = await hashPassword('Isolated live Handout smoke fixture');
  await db.insert(usersTable).values([
    { id: teacher, andrewId: 'live-handout-prof', role: 'instructor', passwordHash: hash },
    { id: student, andrewId: 'live-handout-student', role: 'student', passwordHash: hash },
    { id: peer, andrewId: 'live-handout-peer', role: 'student', passwordHash: hash },
  ]);
  const actor = { id: teacher, role: 'instructor' };
  const original = await getHandout(true);
  const draft = await writeHandout(actor, {
    expectedAccountId: teacher, expectedRevision: original.revision,
    document: { title: 'Handout', description: '', nodes: [
      { id: 'sets', parentId: null, type: 'section', title: 'Sets and intersections', body: '' },
      { id: 'checklist', parentId: 'sets', type: 'chatbot', title: 'Set membership checklist', body: 'Give a concise checklist for checking set membership. Use bullet points. Do not require a follow-up question.' },
    ] },
  }, false);
  await writeHandout(actor, { expectedAccountId: teacher, expectedRevision: draft.revision }, true);
  const topic = await createTutorTopic(student, { kind: 'workspace', handoutWidgetId: 'checklist' });
  const reply = await processTutorQuestion({
    message: 'Give a short checklist for deciding if an element belongs to the intersection of two sets.',
    history: [], conversationId: topic.id, conversationAccountId: student, clientRequestId: randomUUID(),
  }, { id: student, role: 'student', mustChangePassword: false }, { warn(message) { console.warn(message); } });
  assert.equal(reply.mode, 'live', 'The real model must respond, not an offline fallback.');
  assert.equal(reply.savedChat?.status, 'saved');
  assert.ok(reply.content.trim());
  assert.match(reply.content, /(^|\n)\s*(?:[-*]|\d+[.)])\s/, 'The reply should respect the configured checklist format.');
  assert.equal((await ownedTutorTopic(student, topic.id))?.exchangeCount, 1);
  assert.equal(await ownedTutorTopic(teacher, topic.id), null);
  assert.equal(await ownedTutorTopic(peer, topic.id), null);
  console.log(JSON.stringify({ liveReply: true, configuredChecklist: true, privateHistorySaved: true, otherAccountsDenied: true }));
} finally { await cleanup(); }
