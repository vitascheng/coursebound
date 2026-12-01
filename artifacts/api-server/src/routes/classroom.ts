import { Router, type IRouter } from 'express';
import {
  CreateClassroomThreadBody, CreateClassroomThreadResponse, GetClassroomAccessResponse,
  GetClassroomThreadsQueryParams, GetClassroomThreadsResponse, GetClassroomThreadParams, GetClassroomThreadResponse,
  GetClassroomRepliesParams, GetClassroomRepliesQueryParams, GetClassroomRepliesResponse,
  CreateClassroomReplyParams, CreateClassroomReplyBody, CreateClassroomReplyResponse, RewriteClassroomQuestionBody,
  DeleteClassroomThreadParams,
} from '@workspace/api-zod';
import { db, classroomThreadsTable as threads, classroomRepliesTable as replies } from '@workspace/db';
import { and, count, desc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import { displayName, requireInstructor, requireLogin } from '../lib/classroom-access';
import { decodeCursor, encodeCursor, permitClassroomAction, type PageCursor } from '../lib/classroom-helpers';
import { rewriteQuestion } from '../lib/classroom-rewrite';

const router: IRouter = Router();
router.use('/classroom', requireLogin);
type ThreadRow = typeof threads.$inferSelect;
function beforeThread(cursor?: PageCursor) {
  return cursor ? or(lt(threads.createdAt, cursor.at), and(eq(threads.createdAt, cursor.at), lt(threads.id, cursor.id))) : undefined;
}
async function publicThreads(rows: ThreadRow[]) {
  if (!rows.length) return [];
  const totals = await db.select({
    threadId: replies.threadId, replyCount: count(),
    instructors: sql<number>`sum(case when ${replies.authorRole} = 'instructor' then 1 else 0 end)::integer`,
  }).from(replies).where(inArray(replies.threadId, rows.map(row => row.id))).groupBy(replies.threadId);
  const byId = new Map(totals.map(total => [total.threadId, total]));
  return rows.map(row => ({
    id: row.id, body: row.body, authorName: row.authorName, authorRole: row.authorRole,
    createdAt: row.createdAt.toISOString(), replyCount: byId.get(row.id)?.replyCount ?? 0,
    hasInstructorReply: (byId.get(row.id)?.instructors ?? 0) > 0,
  }));
}
function publicReply(row: typeof replies.$inferSelect) {
  return { id: row.id, threadId: row.threadId, body: row.body, authorName: row.authorName, authorRole: row.authorRole, createdAt: row.createdAt.toISOString() };
}
function trimmedBody(body: unknown) {
  const input = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  return { ...input, body: typeof input.body === 'string' ? input.body.trim() : input.body };
}
router.get('/classroom/access', (req, res) => {
  const user = req.user!;
  res.json(GetClassroomAccessResponse.parse({ userId: user.id, displayName: displayName(user), role: user.role }));
});
router.get('/classroom/threads', async (req, res) => {
  const params = GetClassroomThreadsQueryParams.safeParse(req.query);
  if (!params.success) { res.status(400).json({ error: 'Invalid page cursor.' }); return; }
  let cursor;
  try { cursor = decodeCursor(params.data.cursor); }
  catch { res.status(400).json({ error: 'Invalid page cursor.' }); return; }
  const found = await db.select().from(threads).where(beforeThread(cursor)).orderBy(desc(threads.createdAt), desc(threads.id)).limit(21);
  const page = found.slice(0, 20);
  res.json(GetClassroomThreadsResponse.parse({ items: await publicThreads(page), nextCursor: found.length > 20 ? encodeCursor(page[page.length - 1]) : null }));
});
router.get('/classroom/threads/:threadId', async (req, res) => {
  const params = GetClassroomThreadParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Invalid question ID.' }); return; }
  const [row] = await db.select().from(threads).where(eq(threads.id, params.data.threadId));
  if (!row) { res.status(404).json({ error: 'Question not found.' }); return; }
  res.json(GetClassroomThreadResponse.parse((await publicThreads([row]))[0]));
});
router.delete('/classroom/threads/:threadId', requireInstructor, async (req, res): Promise<void> => {
  const params = DeleteClassroomThreadParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Invalid question ID.' }); return; }
  // The existing foreign key deletes all replies atomically with their public question.
  const [removed] = await db.delete(threads).where(eq(threads.id, params.data.threadId)).returning({ id: threads.id });
  if (!removed) { res.status(404).json({ error: 'Question not found.' }); return; }
  res.status(204).end();
});
router.post('/classroom/threads', async (req, res) => {
  const parsed = CreateClassroomThreadBody.safeParse(trimmedBody(req.body));
  if (!parsed.success) { res.status(400).json({ error: 'Write a question of 3–8,000 characters and include a valid submission ID.' }); return; }
  const user = req.user!, input = parsed.data;
  let [row] = await db.select().from(threads).where(and(eq(threads.authorId, user.id), eq(threads.clientRequestId, input.clientRequestId)));
  if (!row) {
    if (!permitClassroomAction(`post:${user.id}`, 20)) { res.status(429).json({ error: 'Please wait a minute before posting again.' }); return; }
    [row] = await db.insert(threads).values({ ...input, authorId: user.id, authorName: displayName(user), authorRole: user.role }).onConflictDoNothing().returning();
    if (!row) [row] = await db.select().from(threads).where(and(eq(threads.authorId, user.id), eq(threads.clientRequestId, input.clientRequestId)));
  }
  if (!row || row.body !== input.body) { res.status(409).json({ error: 'That submission ID belongs to a different question. Please start a new submission.' }); return; }
  res.status(201).json(CreateClassroomThreadResponse.parse((await publicThreads([row]))[0]));
});
router.get('/classroom/threads/:threadId/replies', async (req, res) => {
  const params = GetClassroomRepliesParams.safeParse(req.params), query = GetClassroomRepliesQueryParams.safeParse(req.query);
  if (!params.success || !query.success) { res.status(400).json({ error: 'Invalid question or page cursor.' }); return; }
  let cursor;
  try { cursor = decodeCursor(query.data.cursor); }
  catch { res.status(400).json({ error: 'Invalid page cursor.' }); return; }
  const [thread] = await db.select({ id: threads.id }).from(threads).where(eq(threads.id, params.data.threadId));
  if (!thread) { res.status(404).json({ error: 'Question not found.' }); return; }
  const found = await db.select().from(replies).where(and(
    eq(replies.threadId, thread.id),
    cursor ? or(lt(replies.createdAt, cursor.at), and(eq(replies.createdAt, cursor.at), lt(replies.id, cursor.id))) : undefined,
  )).orderBy(desc(replies.createdAt), desc(replies.id)).limit(41);
  const page = found.slice(0, 40).reverse();
  res.json(GetClassroomRepliesResponse.parse({ items: page.map(publicReply), nextCursor: found.length > 40 ? encodeCursor(page[0]) : null }));
});
router.post('/classroom/threads/:threadId/replies', async (req, res) => {
  const params = CreateClassroomReplyParams.safeParse(req.params), parsed = CreateClassroomReplyBody.safeParse(trimmedBody(req.body));
  if (!params.success || !parsed.success) { res.status(400).json({ error: 'Write a reply of 1–8,000 characters and include valid question and submission IDs.' }); return; }
  const user = req.user!, input = parsed.data;
  const outcome = await db.transaction(async (tx) => {
    // A concurrent teacher deletion waits for this submission, or wins first and returns 404.
    // Without the parent lock a successful existence check could become a foreign-key error.
    const [thread] = await tx.select({ id: threads.id }).from(threads).where(eq(threads.id, params.data.threadId)).for('key share');
    if (!thread) return { status: 404, error: 'Question not found.' } as const;
    let [row] = await tx.select().from(replies).where(and(eq(replies.authorId, user.id), eq(replies.clientRequestId, input.clientRequestId)));
    if (!row) {
      if (!permitClassroomAction(`post:${user.id}`, 20)) return { status: 429, error: 'Please wait a minute before posting again.' } as const;
      [row] = await tx.insert(replies).values({ ...input, threadId: thread.id, authorId: user.id, authorName: displayName(user), authorRole: user.role }).onConflictDoNothing().returning();
      if (!row) [row] = await tx.select().from(replies).where(and(eq(replies.authorId, user.id), eq(replies.clientRequestId, input.clientRequestId)));
    }
    if (!row || row.threadId !== thread.id || row.body !== input.body) return { status: 409, error: 'That submission ID belongs to a different reply. Please start a new submission.' } as const;
    return { status: 201, row } as const;
  });
  if ('error' in outcome) { res.status(outcome.status).json({ error: outcome.error }); return; }
  res.status(201).json(CreateClassroomReplyResponse.parse(publicReply(outcome.row)));
});
let rewriting = 0;
router.post('/classroom/rewrite', async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const parsed = RewriteClassroomQuestionBody.safeParse({ text: typeof body.text === 'string' ? body.text.trim() : body.text });
  if (!parsed.success) { res.status(400).json({ error: 'Write a draft of 3–8,000 characters first.' }); return; }
  if (rewriting >= 3 || !permitClassroomAction(`rewrite:${req.user!.id}`, 6)) { res.status(429).json({ error: 'Please wait a minute before requesting another rewrite. Your original draft is unchanged.' }); return; }
  rewriting++;
  try { res.json(await rewriteQuestion(parsed.data.text)); }
  catch { req.log.warn('Question rewrite unavailable; no draft was posted'); res.status(503).json({ error: 'AI rewriting is unavailable. Keep or edit your original draft; nothing has been posted.' }); }
  finally { rewriting--; }
});
export default router;
