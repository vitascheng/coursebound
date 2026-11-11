import { Router, type IRouter } from "express";
import { createHash, randomUUID } from "node:crypto";
import { db, contributionsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  GetCourseResponse, SendQuestionBody, SendQuestionResponse,
  SetContributionBody, SetContributionResponse, GetInsightsResponse,
} from "@workspace/api-zod";
import { course, themes, allowedTags } from "../lib/course";
import { problemById } from "@workspace/course-content";
import { requireSameOrigin } from "../lib/classroom-access";
import { processTutorQuestion } from "../lib/question-processing";
import { TutorError } from "../lib/tutor-errors";

const router: IRouter = Router();
const limits = new Map<string, { count: number; since: number }>();
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.get("/course", (_req, res) => {
  res.json(GetCourseResponse.parse(course));
});
router.post("/guidance", requireSameOrigin, async (req, res): Promise<void> => {
  const input = SendQuestionBody.safeParse(req.body);
  if (!input.success || !input.data.message.trim()) {
    res.status(400).json({ error: "Please provide a question of 1–3,000 characters and up to 20 recent turns." });
    return;
  }
  if (input.data.problemId !== undefined && !problemById(input.data.problemId)) {
    res.status(404).json({ error: "This exercise is not in the Additional Problem Set." });
    return;
  }
  const wantsSharing = input.data.shareConsentVersion !== undefined;
  if (wantsSharing !== (input.data.conversationKey !== undefined) || wantsSharing !== (input.data.sharingAccountId !== undefined)) {
    res.status(400).json({ error: "Provide the full-chat consent version, account ID and conversation key together, or omit all three for private tutoring." });
    return;
  }
  // Rate-limit an opaque browser identifier, never retain message content.
  let token = req.cookies?.cb_browser;
  if (typeof token !== "string" || !/^[a-f0-9-]{36}$/.test(token)) {
    token = randomUUID();
    res.cookie("cb_browser", token, { httpOnly: true, sameSite: "strict", secure: req.secure || req.get("x-forwarded-proto") === "https", maxAge: 86400000 * 30, path: "/api" });
  }
  const key = createHash("sha256").update(req.isAuthenticated() ? `account:${req.user.id}` : `browser:${token}`).digest("hex");
  const now = Date.now();
  const limit = limits.get(key);
  if (limit && now - limit.since < 60000 && limit.count >= 20) {
    res.status(429).json({ error: "Please pause for a minute before asking another question. Offline Demo remains available." });
    return;
  }
  if (!limit || now - limit.since >= 60000) limits.set(key, { count: 1, since: now });
  else limit.count++;
  if (limits.size > 10000) for (const [k, v] of limits) if (now - v.since > 60000) limits.delete(k);
  try {
    const actor = req.isAuthenticated() ? { id: req.user.id, role: req.user.role, mustChangePassword: req.user.mustChangePassword } : null;
    res.json(SendQuestionResponse.parse(await processTutorQuestion(input.data, actor, req.log)));
  } catch (e) {
    if (e instanceof TutorError) { res.status(e.status).json({ error: e.message }); return; }
    req.log.warn('Tutor processing could not be confirmed; no private content logged');
    res.status(503).json({ error: 'Could not confirm this question or its saved context. Your draft should be kept. Reload topic history before retrying to avoid a duplicate.' });
  }
});
router.put("/contribution", async (req, res): Promise<void> => {
  const input = SetContributionBody.safeParse(req.body);
  if (!input.success || input.data.tags.some(tag => !allowedTags.includes(tag))) {
    res.status(400).json({ error: "Only approved concept tags can be shared." });
    return;
  }
  let token = req.cookies?.cb_browser;
  if (typeof token !== "string" || !/^[a-f0-9-]{36}$/.test(token)) {
    token = randomUUID();
    res.cookie("cb_browser", token, { httpOnly: true, sameSite: "strict", secure: req.secure || req.get("x-forwarded-proto") === "https", maxAge: 86400000 * 30, path: "/api" });
  }
  const browserHash = createHash("sha256").update(token).digest("hex");
  const tags = [...new Set(input.data.tags)];
  if (input.data.enabled) {
    await db.insert(contributionsTable).values({ browserHash, tags })
      .onConflictDoUpdate({ target: contributionsTable.browserHash, set: { tags, updatedAt: new Date() } });
  } else {
    await db.delete(contributionsTable).where(eq(contributionsTable.browserHash, browserHash));
  }
  res.json(SetContributionResponse.parse({
    enabled: input.data.enabled,
    tags: input.data.enabled ? tags : [],
    message: input.data.enabled ? "Only the listed concept tags were shared. No transcript or personal identity was stored." : "Your browser's contribution has been withdrawn.",
  }));
});
async function visibleThemes() {
  const counts = await db.select({
    tag: sql<string>`unnest(${contributionsTable.tags})`,
    count: sql<number>`count(*)::int`,
  }).from(contributionsTable).groupBy(sql`unnest(${contributionsTable.tags})`);
  return themes.map(t => ({ ...t, count: t.count + Number(counts.find(c => c.tag === t.tag)?.count ?? 0) }))
    .filter(t => t.count >= 5);
}
router.get("/insights", async (_req, res): Promise<void> => {
  res.json(GetInsightsResponse.parse({
    threshold: 5, themes: await visibleThemes(), demo: true,
    note: "Simulated cohort plus browser contributions with sharing enabled. Themes below 5 are withheld, including their names and counts. Browser deduplication is not verified distinct students. Instructor access is authenticated, but these counts are not verified class observations. Public Class Q&A is separate.",
  }));
});
export default router;
