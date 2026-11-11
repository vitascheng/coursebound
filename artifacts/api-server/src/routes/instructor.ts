import { Router, type IRouter } from "express";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { db, contributionsTable, usersTable } from "@workspace/db";
import { SendInstructorMessageBody, SendInstructorMessageResponse } from "@workspace/api-zod";
import { instructorGuard, instructorSnapshot, instructorSummary, reportingWindow } from "../lib/instructor-analytics";
import { instructorAnalysis } from "../lib/instructor-ai";
import { analyzeSharedChats, ChatAnalysisError } from "../lib/shared-chat-analysis";

const router: IRouter = Router();
const limits = new Map<string, { count: number; since: number }>();
let transcriptAnalyses = 0;

router.post("/instructor/chat", async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const input = SendInstructorMessageBody.safeParse(req.body);
  if (!input.success || !input.data.message.trim()) {
    res.status(400).json({ error: "Provide a message of 1–3,000 characters, up to 12 recent turns, a data source, and a reporting window." });
    return;
  }
  let token = req.cookies?.cb_browser;
  if (typeof token !== "string" || !/^[a-f0-9-]{36}$/.test(token)) {
    token = randomUUID();
    res.cookie("cb_browser", token, { httpOnly: true, sameSite: "strict", secure: req.secure || req.get("x-forwarded-proto") === "https", maxAge: 86400000 * 30, path: "/api" });
  }
  const key = createHash("sha256").update(req.user!.id).digest("hex");
  const now = new Date();
  const limit = limits.get(key);
  if (limit && now.getTime() - limit.since < 60000 && limit.count >= 12) {
    res.status(429).json({ error: "Please pause for a minute before requesting another instructor analysis." });
    return;
  }
  if (!limit || now.getTime() - limit.since >= 60000) limits.set(key, { count: 1, since: now.getTime() });
  else limit.count++;
  if (limits.size > 10000) for (const [k, v] of limits) if (now.getTime() - v.since > 60000) limits.delete(k);

  const { message, history, scope, period } = input.data;
  if (input.data.useSharedChats) {
    if (scope !== 'shared') { res.status(400).json({ error: 'Full student conversations require the shared source, never a simulated source.' }); return; }
    if (transcriptAnalyses >= 2) { res.status(429).json({ error: 'Two full-text analyses are already running. Please try again when one finishes.' }); return; }
    transcriptAnalyses++;
    try {
      const result = await analyzeSharedChats(message, period, history.filter(t => t.role === 'user').map(t => t.content));
      const [actor] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.id));
      if (!actor || actor.role !== 'instructor' || actor.mustChangePassword || !actor.passwordHash) { res.status(403).json({ error: 'Instructor access is no longer available.' }); return; }
      res.json(SendInstructorMessageResponse.parse(result));
    } catch (error) {
      if (error instanceof ChatAnalysisError) { res.status(error.status).json({ error: error.message }); return; }
      req.log.warn('Full-chat analysis unavailable; no tag-only substitute or partial report returned');
      res.status(503).json({ error: 'Could not complete a source-checked full-chat analysis. No tag-only or partial summary was substituted. Retry or choose a shorter period.' });
    } finally { transcriptAnalyses--; }
    return;
  }
  const window = reportingWindow(period, now);
  // Query grouped counts only. No row identifiers or free text reach the analyst.
  const counts = scope === "shared" ? await db.select({
    tag: sql<string>`unnest(${contributionsTable.tags})`,
    count: sql<number>`count(*)::int`,
  }).from(contributionsTable).where(and(
    window.start ? gte(contributionsTable.updatedAt, window.start) : undefined,
    lte(contributionsTable.updatedAt, window.end),
  )).groupBy(sql`unnest(${contributionsTable.tags})`) : [];
  const snapshot = instructorSnapshot(scope, period, counts, now);
  if (instructorGuard(message) || !snapshot.themes.length) {
    res.json(SendInstructorMessageResponse.parse({ content: instructorSummary(message, snapshot), mode: "fallback", snapshot }));
    return;
  }
  try {
    const content = await instructorAnalysis(message, history, snapshot);
    res.json(SendInstructorMessageResponse.parse({ content, mode: "live", snapshot }));
  } catch {
    // Do not log model exceptions that could echo request text or reports.
    req.log.warn("Instructor AI unavailable; returning a labeled aggregate-only summary");
    res.json(SendInstructorMessageResponse.parse({
      content: `**Live AI is unavailable. The following is a rule-based summary, not an AI-generated analysis.**\n\n${instructorSummary(message, snapshot)}`,
      mode: "fallback", snapshot,
    }));
  }
});

export default router;
