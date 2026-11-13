import { randomUUID } from 'node:crypto';
import { and, asc, count, countDistinct, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db, chatSharingTable as consent, sharedChatsTable as chats, sharedChatExchangesTable as exchanges, usersTable as users, tutorConversationsTable as topics, tutorExchangesTable as tutorExchanges, tutorMemoriesTable as memories } from '@workspace/db';
import type { ChatCapture, Guidance, InstructorPeriod } from '@workspace/api-zod';
import { reportingWindow } from './instructor-analytics';
import { clearChatDigests } from './shared-chat-digest-cache';

const eligible = () => and(eq(consent.enabled, true), eq(consent.needsConfirmation, false), eq(consent.version, chats.consentVersion), eq(users.role, 'student'), eq(users.mustChangePassword, false), isNotNull(users.passwordHash));
function joined() {
  return db.select({
    id: exchanges.id, conversationId: chats.id, question: exchanges.question, answer: exchanges.answer,
    replyMode: exchanges.replyMode, citations: exchanges.citations, submittedAt: exchanges.submittedAt,
    repliedAt: exchanges.repliedAt, problemId: exchanges.problemId,
  }).from(exchanges).innerJoin(chats, eq(chats.id, exchanges.conversationId))
    .innerJoin(consent, eq(consent.userId, chats.userId)).innerJoin(users, eq(users.id, chats.userId));
}
export async function chatSharingStatus(userId: string) {
  return db.transaction(async tx => {
    const [row] = await tx.select().from(consent).where(eq(consent.userId, userId)).for('share');
    if (!row) return { enabled: false, needsConfirmation: false, version: 0, sharedConversations: 0, sharedExchanges: 0, updatedAt: null };
    const [totals] = await tx.select({ chats: countDistinct(chats.id), exchanges: count(exchanges.id) }).from(chats)
      .leftJoin(exchanges, eq(exchanges.conversationId, chats.id))
      .where(and(eq(chats.userId, userId), eq(chats.consentVersion, row.version)));
    return { enabled: row.enabled && !row.needsConfirmation, needsConfirmation: row.needsConfirmation, version: row.version, sharedConversations: totals.chats, sharedExchanges: totals.exchanges, updatedAt: row.updatedAt.toISOString() };
  });
}
export async function changeChatSharing(userId: string, enabled: boolean, expectedVersion: number) {
  const changed = await db.transaction(async tx => {
    await tx.insert(consent).values({ userId }).onConflictDoNothing();
    const [row] = await tx.select().from(consent).where(eq(consent.userId, userId)).for('update');
    if (row.version !== expectedVersion) return false;
    if (row.enabled !== enabled || row.needsConfirmation) await tx.update(consent).set({ enabled, needsConfirmation: false, version: row.version + 1, updatedAt: new Date() }).where(eq(consent.userId, userId));
    if (!enabled) await tx.delete(chats).where(eq(chats.userId, userId));
    if (!enabled) await tx.delete(memories).where(and(ilike(memories.scopeKey, 'shared:%'), inArray(memories.conversationId, tx.select({ id: topics.id }).from(topics).where(eq(topics.userId, userId)))));
    return true;
  });
  if (changed && !enabled) clearChatDigests();
  return changed ? chatSharingStatus(userId) : null;
}
export type CaptureToken = { userId: string; version: number; exchangeId: string; conversationId: string };
export async function beginSharedExchange(userId: string, version: number, clientKey: string, question: string, problemId?: string, saved?: { conversationId: string; exchangeId: string }): Promise<CaptureToken | null> {
  return db.transaction(async tx => {
    const [permission] = await tx.select().from(consent).where(eq(consent.userId, userId)).for('update');
    if (!permission?.enabled || permission.needsConfirmation || permission.version !== version) return null;
    // Recheck role under the same transaction; never accept client actor/role.
    const [student] = await tx.select().from(users).where(eq(users.id, userId));
    if (!student || student.role !== 'student' || student.mustChangePassword || !student.passwordHash) return null;
    if (saved) {
      const [owned] = await tx.select({ question: tutorExchanges.question, version: tutorExchanges.sharedConsentVersion }).from(tutorExchanges).innerJoin(topics, eq(topics.id, tutorExchanges.conversationId))
        .where(and(eq(tutorExchanges.id, saved.exchangeId), eq(topics.id, saved.conversationId), eq(topics.userId, userId)));
      if (!owned || owned.question !== question || owned.version !== version) return null;
    }
    await tx.insert(chats).values({ id: randomUUID(), userId, consentVersion: version, clientKey, title: question.slice(0, 160), tutorConversationId: saved?.conversationId }).onConflictDoNothing();
    const [chat] = await tx.select({ id: chats.id }).from(chats).where(and(eq(chats.userId, userId), eq(chats.consentVersion, version), eq(chats.clientKey, clientKey)));
    const exchangeId = randomUUID();
    await tx.insert(exchanges).values({ id: exchangeId, conversationId: chat.id, question, problemId, tutorExchangeId: saved?.exchangeId }).onConflictDoNothing();
    const [entry] = saved ? await tx.select({ id: exchanges.id, conversationId: exchanges.conversationId }).from(exchanges).where(eq(exchanges.tutorExchangeId, saved.exchangeId)) : [{ id: exchangeId, conversationId: chat.id }];
    return { userId, version, exchangeId: entry.id, conversationId: entry.conversationId };
  });
}
export async function finishSharedExchange(token: CaptureToken, reply: Pick<Guidance, 'content' | 'mode' | 'citations'>) {
  return db.transaction(async tx => {
    const [permission] = await tx.select().from(consent).where(eq(consent.userId, token.userId)).for('update');
    if (!permission?.enabled || permission.version !== token.version) return false;
    const rows = await tx.update(exchanges).set({ answer: reply.content, replyMode: reply.mode, citations: reply.citations, repliedAt: new Date() })
      .where(and(eq(exchanges.id, token.exchangeId), eq(exchanges.conversationId, token.conversationId), isNull(exchanges.answer))).returning({ id: exchanges.id });
    return rows.length === 1;
  });
}
export async function listSharedChats(input: { offset?: number; limit?: number; search?: string; period?: InstructorPeriod }, ownerId: string) {
  if (!ownerId) throw new Error('An owner is required to review chat records');
  const offset = input.offset ?? 0, limit = input.limit ?? 10;
  const window = reportingWindow(input.period ?? 'all_time');
  const term = input.search?.trim().replace(/[\\%_]/g, '\\$&');
  const where = and(eligible(), eq(chats.userId, ownerId),
    window.start ? gte(exchanges.submittedAt, window.start) : undefined, lte(exchanges.submittedAt, window.end),
    term ? or(ilike(exchanges.question, `%${term}%`), ilike(exchanges.answer, `%${term}%`)) : undefined);
  const base = () => db.select({ id: chats.id, title: chats.title, exchanges: count(exchanges.id), updatedAt: sql<Date>`max(${exchanges.submittedAt})` })
    .from(chats).innerJoin(consent, eq(consent.userId, chats.userId)).innerJoin(users, eq(users.id, chats.userId))
    .innerJoin(exchanges, eq(exchanges.conversationId, chats.id)).where(where).groupBy(chats.id);
  const [rows, totals] = await Promise.all([base().orderBy(desc(sql`max(${exchanges.submittedAt})`), chats.id).limit(limit).offset(offset), db.select({ n: count() }).from(base().as('matching_chats'))]);
  return { conversations: rows.map(row => ({ ...row, updatedAt: new Date(row.updatedAt).toISOString() })), total: totals[0].n, offset, limit };
}
export async function readSharedChat(id: string, ownerId: string) {
  if (!ownerId) throw new Error('An owner is required to review chat records');
  const rows = await joined().where(and(eligible(), eq(chats.id, id), eq(chats.userId, ownerId))).orderBy(asc(exchanges.submittedAt), asc(exchanges.id));
  if (!rows.length) return null;
  return { id, exchanges: rows.map(({ conversationId: _, ...row }) => ({ ...row, submittedAt: row.submittedAt.toISOString(), repliedAt: row.repliedAt?.toISOString() ?? null })), total: rows.length, offset: 0, limit: rows.length };
}
/** No LIMIT: analysis must read the entire selected corpus or explicitly reject it. */
export async function sharedChatCorpus(period: InstructorPeriod, now = new Date()) {
  const window = reportingWindow(period, now);
  return joined().where(and(eligible(), window.start ? gte(exchanges.submittedAt, window.start) : undefined, lte(exchanges.submittedAt, window.end))).orderBy(asc(chats.id), asc(exchanges.submittedAt), asc(exchanges.id));
}
/** Reject oversized analyses before materializing their full text in Node. */
export async function sharedChatCorpusSize(period: InstructorPeriod, now = new Date()) {
  const window = reportingWindow(period, now);
  const [size] = await db.select({ exchanges: count(exchanges.id), characters: sql<number>`coalesce(sum(length(${exchanges.question}) + length(coalesce(${exchanges.answer}, ''))), 0)`.mapWith(Number) })
    .from(exchanges).innerJoin(chats, eq(chats.id, exchanges.conversationId)).innerJoin(consent, eq(consent.userId, chats.userId)).innerJoin(users, eq(users.id, chats.userId))
    .where(and(eligible(), window.start ? gte(exchanges.submittedAt, window.start) : undefined, lte(exchanges.submittedAt, window.end)));
  return size;
}
export type SharedEvidenceRow = Awaited<ReturnType<typeof sharedChatCorpus>>[number];
/** Never indirectly backfill private client history through an archived AI reply. */
export async function sharedGuidanceHistory(token: CaptureToken, problemId?: string) {
  const rows = await joined().where(and(eligible(), eq(chats.id, token.conversationId), eq(chats.userId, token.userId), eq(chats.consentVersion, token.version),
    ne(exchanges.id, token.exchangeId), isNotNull(exchanges.answer), problemId ? eq(exchanges.problemId, problemId) : isNull(exchanges.problemId)))
    .orderBy(desc(exchanges.submittedAt), desc(exchanges.id)).limit(10);
  return rows.reverse().flatMap(row => [
    { role: 'user' as const, content: row.question.slice(0, 3000) },
    { role: 'assistant' as const, content: row.answer!.slice(0, 3000) },
  ]);
}
export async function evidenceStillShared(ids: string[]) {
  if (!ids.length) return true;
  const rows = await db.select({ id: exchanges.id }).from(exchanges).innerJoin(chats, eq(chats.id, exchanges.conversationId))
    .innerJoin(consent, eq(consent.userId, chats.userId)).innerJoin(users, eq(users.id, chats.userId)).where(and(eligible(), inArray(exchanges.id, ids)));
  return rows.length === new Set(ids).size;
}
/** Student-owned history receives only the current sharing status, never a stale saved claim. */
export async function linkedTutorSharing(ids: string[]) {
  const result = new Map<string, ChatCapture>();
  if (!ids.length) return result;
  const rows = await db.select({ id: exchanges.tutorExchangeId, answer: exchanges.answer, conversationId: chats.id }).from(exchanges)
    .innerJoin(chats, eq(chats.id, exchanges.conversationId)).innerJoin(consent, eq(consent.userId, chats.userId)).innerJoin(users, eq(users.id, chats.userId))
    .where(and(eligible(), inArray(exchanges.tutorExchangeId, ids)));
  for (const row of rows) result.set(row.id!, { status: row.answer === null ? 'partial' : 'shared', conversationId: row.conversationId,
    message: row.answer === null ? 'Your question is saved for AI teaching analysis; the AI reply is not yet available.' : 'This question and AI reply contribute to AI teaching analysis. Instructors cannot browse the originals.' });
  return result;
}
