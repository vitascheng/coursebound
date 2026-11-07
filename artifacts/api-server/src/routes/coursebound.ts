import { Router, type IRouter } from "express";
import { createHash, randomUUID } from "node:crypto";
import { db, contributionsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  GetCourseResponse, SendQuestionBody, SendQuestionResponse,
  SetContributionBody, SetContributionResponse, GetInsightsResponse,
  CreateRecitationBody, CreateRecitationResponse,
} from "@workspace/api-zod";
import { course, themes, allowedTags, planFor } from "../lib/course";
import { fallbackGuidance, liveGuidance } from "../lib/guidance";
import { problemById } from "@workspace/course-content";
import { liveProblemGuidance, unavailableProblemGuidance } from "../lib/problem-guidance";

const router: IRouter = Router();
const limits = new Map<string, { count: number; since: number }>();
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.get("/course", (_req, res) => {
  res.json(GetCourseResponse.parse(course));
});
router.post("/guidance", async (req, res): Promise<void> => {
  const input = SendQuestionBody.safeParse(req.body);
  if (!input.success || !input.data.message.trim()) {
    res.status(400).json({ error: "Please provide a question of 1–3,000 characters and up to 20 recent turns." });
    return;
  }
  if (input.data.problemId !== undefined && !problemById(input.data.problemId)) {
    res.status(404).json({ error: "This exercise is not in the Additional Problem Set." });
    return;
  }
  // Rate-limit an opaque browser identifier, never retain message content.
  let token = req.cookies?.cb_browser;
  if (typeof token !== "string" || !/^[a-f0-9-]{36}$/.test(token)) {
    token = randomUUID();
    res.cookie("cb_browser", token, { httpOnly: true, sameSite: "strict", secure: req.secure || req.get("x-forwarded-proto") === "https", maxAge: 86400000 * 30, path: "/api" });
  }
  const key = createHash("sha256").update(token).digest("hex");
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
    const result = input.data.problemId
      ? await liveProblemGuidance(input.data.message, input.data.history, input.data.problemId, input.data.solutionRevealed === true)
      : await liveGuidance(input.data.message, input.data.history);
    res.json(SendQuestionResponse.parse(result));
  } catch (e) {
    req.log.warn({ err: e instanceof Error ? e.message : String(e) }, "Live guidance unavailable; serving labeled reviewed fallback");
    res.json(SendQuestionResponse.parse(input.data.problemId ? unavailableProblemGuidance() : fallbackGuidance(input.data.message, input.data.history)));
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
    note: "Simulated cohort plus opt-in browser contributions. Themes below 5 are withheld, including their names and counts. Browser deduplication is not verified distinct students. This public demo has no authenticated roles; do not use real student data.",
  }));
});
router.post("/recitation", async (req, res): Promise<void> => {
  const input = CreateRecitationBody.safeParse(req.body);
  if (!input.success || !allowedTags.includes(input.data.tag)) {
    res.status(400).json({ error: "Choose an available concept theme." });
    return;
  }
  if (!(await visibleThemes()).some(t => t.tag === input.data.tag)) {
    res.status(403).json({ error: "This theme has not reached the privacy threshold." });
    return;
  }
  res.json(CreateRecitationResponse.parse(planFor(input.data.tag)));
});
export default router;
