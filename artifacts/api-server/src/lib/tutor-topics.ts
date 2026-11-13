import { randomUUID } from 'node:crypto';
import { publishedWidgetContext } from './handout';
import { CourseFileError } from './course-file-data';
import { and, asc, count, desc, eq, exists, ilike, lt, or } from 'drizzle-orm';
import { db, usersTable, tutorConversationsTable as topics, tutorExchangesTable as exchanges, type TutorConversationRow, type TutorExchangeRow } from '@workspace/db';
import type { Guidance, TutorConversation, TutorExchange, TutorContext } from '@workspace/api-zod';
import { problemById } from '@workspace/course-content';
import { TutorError } from './tutor-errors';
import { clearChatDigests } from './shared-chat-digest-cache';
import { linkedTutorSharing } from './shared-chats';
import { hasCourseProblem } from './course-file-sources';

export const TUTOR_LEASE_MS = 240000;
export const emptyTutorContext = (shared = false): TutorContext => ({ scope: shared ? 'shared' : 'private', earlierExchanges: 0, summaryThroughSequence: 0, summaryUsed: false, completeContext: true });
function dto(row: TutorConversationRow, n: number): TutorConversation {
  return { id: row.id, title: row.title, kind: row.kind, problemId: row.problemId, handoutWidgetId: row.handoutContext?.widgetId ?? null, solutionRevealed: row.solutionRevealed,
    version: row.version, createdAt: row.createdAt, updatedAt: row.updatedAt, exchangeCount: n, latestSequence: row.nextSequence };
}
export async function ownedTutorTopic(userId: string, id: string) {
  const [row] = await db.select({ topic: topics, n: count(exchanges.id) }).from(topics).leftJoin(exchanges, eq(exchanges.conversationId, topics.id))
    .where(and(eq(topics.id, id), eq(topics.userId, userId))).groupBy(topics.id);
  return row ? dto(row.topic, row.n) : null;
}
export async function listTutorTopics(userId: string, input: { offset?: number; limit?: number; search?: string; kind?: 'workspace' | 'problem'; problemId?: string }) {
  const offset = input.offset ?? 0, limit = input.limit ?? 20;
  const term = input.search?.trim().replace(/[\\%_]/g, '\\$&'), pattern = `%${term}%`;
  const where = and(eq(topics.userId, userId), input.kind ? eq(topics.kind, input.kind) : undefined, input.problemId ? eq(topics.problemId, input.problemId) : undefined,
    term ? or(ilike(topics.title, pattern), exists(db.select({ id: exchanges.id }).from(exchanges).where(and(eq(exchanges.conversationId, topics.id), or(ilike(exchanges.question, pattern), ilike(exchanges.answer, pattern)))))) : undefined);
  const [rows, totals] = await Promise.all([
    db.select({ topic: topics, n: count(exchanges.id) }).from(topics).leftJoin(exchanges, eq(exchanges.conversationId, topics.id)).where(where).groupBy(topics.id).orderBy(desc(topics.updatedAt), asc(topics.id)).offset(offset).limit(limit),
    db.select({ n: count() }).from(topics).where(where),
  ]);
  return { conversations: rows.map(r => dto(r.topic, r.n)), total: totals[0].n, offset, limit };
}
export async function createTutorTopic(userId: string, input: { kind: 'workspace' | 'problem'; problemId?: string; title?: string; handoutWidgetId?: string }) {
  if ((input.kind === 'problem') !== !!input.problemId) throw new TutorError(400, 'Choose a source-bound exercise for a problem topic.');
  if (input.problemId && !problemById(input.problemId)) {
    const [actor] = await db.select({ id: usersTable.id, role: usersTable.role }).from(usersTable).where(eq(usersTable.id, userId));
    if (!actor || !await hasCourseProblem(actor, input.problemId)) throw new TutorError(400, 'Choose an available, verified exercise from its original source version.');
  }
  if (input.title !== undefined && !input.title.trim()) throw new TutorError(400, 'Enter a non-empty topic title.');
  let handoutContext;
  if (input.handoutWidgetId) {
    if (input.kind !== 'workspace') throw new TutorError(400, 'Handout widgets start private workspace topics, not exercise-bound topics.');
    try { handoutContext = await publishedWidgetContext(input.handoutWidgetId); }
    catch (e) { if (e instanceof CourseFileError) throw new TutorError(e.status, e.message); throw e; }
  }
  const [row] = await db.insert(topics).values({ id: randomUUID(), userId, kind: input.kind, problemId: input.problemId, handoutContext, title: input.title?.trim() ?? handoutContext?.title ?? (input.kind === 'problem' ? 'New problem discussion' : 'New topic'), titleEdited: input.title !== undefined }).returning();
  return dto(row, 0);
}
export async function renameTutorTopic(userId: string, id: string, version: number, title: string) {
  if (!title.trim()) throw new TutorError(400, 'Enter a non-empty topic title.');
  await db.transaction(async tx => {
    const [row] = await tx.select().from(topics).where(and(eq(topics.id, id), eq(topics.userId, userId))).for('update');
    if (!row) throw new TutorError(404, 'This topic is missing or not yours.');
    if (row.version !== version) throw new TutorError(409, 'This topic changed elsewhere. Reload it and confirm the rename again.');
    await tx.update(topics).set({ title: title.trim(), titleEdited: true, version: row.version + 1, updatedAt: new Date() }).where(eq(topics.id, id));
  });
  return (await ownedTutorTopic(userId, id))!;
}
export async function deleteTutorTopic(userId: string, id: string, version: number) {
  await db.transaction(async tx => {
    const [row] = await tx.select().from(topics).where(and(eq(topics.id, id), eq(topics.userId, userId))).for('update');
    if (!row) throw new TutorError(404, 'This topic is missing or not yours.');
    if (row.version !== version) throw new TutorError(409, 'This topic has new activity. Reload it and confirm deletion again.');
    await tx.delete(topics).where(eq(topics.id, id));
  });
  clearChatDigests();
}
export function storedTutorGuidance(row: TutorExchangeRow, sharing?: Guidance['sharing']): Guidance | null {
  if (row.answer === null) return null;
  return {
    content: row.answer, citations: row.citations, tags: row.tags, mode: row.mode ?? 'fallback', safeFailure: row.safeFailure,
    sharing: sharing ?? { status: 'not_shared', message: 'This personal record is not currently contributed to teaching analysis.' },
    savedChat: { conversationId: row.conversationId, exchangeId: row.id, requestId: row.requestId, status: 'saved', message: 'Saved in your account. You can reopen this topic and continue.', context: row.contextInfo ?? emptyTutorContext() },
  };
}
export async function tutorExchangeDto(rows: TutorExchangeRow[]): Promise<TutorExchange[]> {
  const sharing = await linkedTutorSharing(rows.map(r => r.id));
  return rows.map(row => {
    const expired = row.status === 'processing' && Date.now() - row.attemptStartedAt.getTime() > TUTOR_LEASE_MS;
    return { id: row.id, requestId: row.requestId, sequence: row.sequence, question: row.question, answer: storedTutorGuidance(row, sharing.get(row.id)),
      status: expired ? 'failed' : row.status, submittedAt: row.submittedAt, repliedAt: row.repliedAt,
      lastError: expired ? 'This reply was interrupted. Retry this same message to recover it without creating another question.' : row.lastError };
  });
}
export async function listOwnedTutorExchanges(userId: string, input: { conversationId: string; beforeSequence?: number; limit?: number }) {
  if (!await ownedTutorTopic(userId, input.conversationId)) throw new TutorError(404, 'This topic is missing or not yours.');
  const limit = input.limit ?? 25;
  const rows = await db.select().from(exchanges).where(and(eq(exchanges.conversationId, input.conversationId), input.beforeSequence ? lt(exchanges.sequence, input.beforeSequence) : undefined)).orderBy(desc(exchanges.sequence)).limit(limit + 1);
  const page = rows.slice(0, limit).reverse();
  return { exchanges: await tutorExchangeDto(page), hasMore: rows.length > limit, oldestSequence: page[0]?.sequence ?? null };
}
