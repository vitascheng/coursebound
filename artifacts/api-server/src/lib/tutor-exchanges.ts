import { randomUUID } from 'node:crypto';
import { and, eq, gte } from 'drizzle-orm';
import { db, tutorConversationsTable as topics, tutorExchangesTable as exchanges, tutorMemoriesTable as memories, chatSharingTable as consent, usersTable as users, type TutorExchangeRow, type TutorConversationRow } from '@workspace/db';
import type { Guidance, TutorContext } from '@workspace/api-zod';
import { TutorError } from './tutor-errors';
import { TUTOR_LEASE_MS } from './tutor-topics';

export type TutorToken = { userId: string; conversationId: string; exchangeId: string; requestId: string; attemptId: string; sequence: number };
export type TutorClaim = { row: TutorExchangeRow; topic: TutorConversationRow; token: TutorToken | null; firstSubmission: boolean };
export async function claimTutorExchange(userId: string, input: { conversationId: string; requestId: string; question: string; problemId?: string; solutionRevealed?: boolean; shareVersion?: number }): Promise<TutorClaim> {
  return db.transaction(async tx => {
    const [topic] = await tx.select().from(topics).where(and(eq(topics.id, input.conversationId), eq(topics.userId, userId))).for('update');
    if (!topic) throw new TutorError(404, 'This topic is missing or not yours.');
    if (input.problemId !== undefined && input.problemId !== topic.problemId) throw new TutorError(400, 'A saved topic cannot be rebound to a different exercise.');
    const [old] = await tx.select().from(exchanges).where(and(eq(exchanges.conversationId, topic.id), eq(exchanges.requestId, input.requestId)));
    if (old && old.question !== input.question) throw new TutorError(409, 'This retry key belongs to a different question. Reload the topic before sending.');
    if (old?.status === 'complete') return { row: old, topic, token: null, firstSubmission: false };
    const pending = await tx.select().from(exchanges).where(and(eq(exchanges.conversationId, topic.id), eq(exchanges.status, 'processing')));
    if (pending.some(row => Date.now() - row.attemptStartedAt.getTime() < TUTOR_LEASE_MS)) throw new TutorError(409, 'A reply is already running in this topic. Reload its history instead of sending a duplicate.');
    for (const row of pending) await tx.update(exchanges).set({ status: 'failed', lastError: 'The previous reply was interrupted. You may retry the original message.' }).where(eq(exchanges.id, row.id));
    const attemptId = randomUUID();
    let row: TutorExchangeRow;
    if (old) {
      [row] = await tx.update(exchanges).set({ status: 'processing', attemptId, attemptStartedAt: new Date(), lastError: null }).where(eq(exchanges.id, old.id)).returning();
    } else {
      let sharedConsentVersion: number | null = null;
      if (input.shareVersion !== undefined) {
        const [permission] = await tx.select({ version: consent.version }).from(consent).innerJoin(users, eq(users.id, consent.userId))
          .where(and(eq(consent.userId, userId), eq(consent.enabled, true), eq(consent.version, input.shareVersion), eq(users.role, 'student'), eq(users.mustChangePassword, false)));
        if (permission) sharedConsentVersion = permission.version;
      }
      [row] = await tx.insert(exchanges).values({ id: randomUUID(), conversationId: topic.id, requestId: input.requestId, sequence: topic.nextSequence + 1, question: input.question, attemptId, sharedConsentVersion }).returning();
    }
    const [updated] = await tx.update(topics).set({
      version: topic.version + 1, updatedAt: new Date(), nextSequence: old ? topic.nextSequence : row.sequence,
      title: !old && topic.nextSequence === 0 && !topic.titleEdited ? input.question.replace(/\s+/g, ' ').slice(0, 100) : topic.title,
      solutionRevealed: topic.solutionRevealed || (topic.kind === 'problem' && input.solutionRevealed === true),
    }).where(eq(topics.id, topic.id)).returning();
    return { row, topic: updated, token: { userId, conversationId: topic.id, exchangeId: row.id, requestId: row.requestId, attemptId, sequence: row.sequence }, firstSubmission: !old };
  });
}
export async function finishTutorExchange(token: TutorToken, reply: Guidance, context: TutorContext) {
  return db.transaction(async tx => {
    const [topic] = await tx.select().from(topics).where(and(eq(topics.id, token.conversationId), eq(topics.userId, token.userId))).for('update');
    if (!topic) return false;
    const changed = await tx.update(exchanges).set({
      answer: reply.content, mode: reply.mode, citations: reply.citations, tags: reply.tags, safeFailure: reply.safeFailure,
      status: 'complete', repliedAt: new Date(), lastError: null, contextInfo: context,
    }).where(and(eq(exchanges.id, token.exchangeId), eq(exchanges.attemptId, token.attemptId), eq(exchanges.status, 'processing'))).returning({ id: exchanges.id });
    if (!changed.length) return false;
    // Recovering an earlier interrupted exchange changes what a rolling memo
    // covers. Drop only derived memory, never the original conversation.
    await tx.delete(memories).where(and(eq(memories.conversationId, topic.id), gte(memories.throughSequence, token.sequence)));
    await tx.update(topics).set({ version: topic.version + 1, updatedAt: new Date() }).where(eq(topics.id, topic.id));
    return true;
  });
}
