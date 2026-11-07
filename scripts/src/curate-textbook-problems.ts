/**
 * Resumable textbook exercise transcription + explicitly labelled reference
 * solutions. Vision crops disambiguate fractions, truth tables and diagrams.
 * Published answers/hints are exact-number matched by the extraction script.
 */
import { readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { batchProcess } from "@workspace/integrations-anthropic-ai/batch";
import { formattedFor, formattedSources, lectureGuides, textbookUnits, type TextbookProblem } from "@workspace/course-content";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const model = "claude-fable-5-1";
type Raw = { number: string; sectionId: string; rawText: string; sourcePages: number[]; images: string[]; publishedSolution?: string; publishedHint?: string; answerPages?: number[] };
const raw: Raw[] = JSON.parse(readFileSync(path.join(root, ".local/textbook-problems/raw.json"), "utf8"));
const chapterContext: Record<string, { section: string; page: number; text: string }[]> = JSON.parse(readFileSync(path.join(root, ".local/textbook-problems/teaching-context.json"), "utf8"));
const progressPath = path.join(root, ".local/textbook-problems/progress.json");
const outPath = path.join(root, "lib/course-content/src/textbook-problems.json");
const progress: Record<string, TextbookProblem> = existsSync(progressPath) ? JSON.parse(readFileSync(progressPath, "utf8")) : {};
const selectors = process.argv.slice(2);
const pending = raw.filter(p => (!selectors.length || selectors.includes(p.number.split(".")[0]) || selectors.includes(p.number)) && (!progress[p.number] || process.env.FORCE === "1"));

const system = `You prepare a faithful English exercise bank from Clive Newstead's An Infinite Descent into Pure Mathematics v0.7 for MATH 128. The user explicitly requests additional, clearly-labelled AI reference solutions following the book and lecture proof style.
Return ONLY valid JSON {"problems":[{"number":string,"title":string,"body":string,"solution":string|null,"hint":string|null,"solutionKind":"published"|"ai"|"unavailable","checks":string[]}]}. Include every requested number exactly once.
Transcription:
- Re-typeset the EXACT complete question and all lettered subparts into Markdown with $...$ and $$...$$ LaTeX. Read the supplied PDF crops to recover fractions, powers, truth-table columns, and diagrams. Do not change the problem, its domain, or its numbering. Include applicable shared instructions (true/false WITH proof, always/sometimes/never, etc.). Do not include neighboring exercises, running headers, subsequent prose, or answers in body/title.
- A short descriptive title, no answer spoilers, use math delimiters if needed. Keep the original statement, not a summary of it.
Solutions:
- When publishedSolution exists, faithfully re-typeset it and set published. If it has a clear source typo, correct it only with an explicit checks note. A publishedHint is only a hint; re-typeset it as hint, never claim it is a complete published solution.
- Otherwise supply an AI reference solution, set ai. Show a complete justified argument for EVERY subpart. Use textbook definitions, its notation (0 belongs to N; [n]={0,...,n-1}), and the supplied lecture proof style. State assumptions/domain, choose the appropriate proof method, justify steps, then conclude. Follow the book's treatment before introducing an advanced method. Aim for 120–250 words per problem but use more when needed to solve every part. It is fine to use displayed algebra and numbered cases. No generic 'apply the theorem' placeholders or instructions instead of a solution.
- Some exercises deliberately concern unresolved questions (Goldbach, irrationality of pi^pi, etc.), false conjectures, missing diagrams, or cannot be settled from supplied information. Do NOT fabricate a proof. Explain which subpart is unresolved/underdetermined and why, set unavailable when the whole problem cannot be resolved, and put the limitation in checks. A valid counterexample is a solution to a false assertion.
- Never copy a different exercise's solution. Do not claim AI text is authored/approved by the professor. Use JSON-escaped backslashes. Avoid invisible control characters. For a genuine ambiguous extraction, note precisely what must be checked; do not guess a problem.
Do not put solution content in checks; checks are visible before reveal.`;

function save() {
  writeFileSync(progressPath, JSON.stringify(progress, null, 1) + "\n");
}
const chunks: Raw[][] = [];
// Keep each request within one chapter and small enough for complete solutions.
for (const chapter of [...new Set(pending.map(p => p.number.split(".")[0]))]) {
  const list = pending.filter(p => p.number.split(".")[0] === chapter);
  for (let i = 0; i < list.length; i += 5) chunks.push(list.slice(i, i + 5));
}
console.log(`${pending.length}/${raw.length} exercises remaining in ${chunks.length} batches (${model}).`);
await batchProcess(chunks, async (chunk) => {
  const unit = textbookUnits.find(u => u.number === chunk[0].number.split(".")[0]);
  const title = unit?.title ?? (chunk[0].number.startsWith("0.") ? "Getting started" : "Mathematical miscellany");
  const references = [...chunk.map(p => p.rawText).join("\n").matchAll(/(?:Definition|Theorem|Proposition|Strategy|Corollary|Example) ([0-9AB]+(?:\.\d+){1,2})/g)].map(m => m[0]);
  const referenceNumbers = [...chunk.map(p => p.rawText).join("\n").matchAll(/\b(?:Exercises?|Questions?)\s+([0-9AB]+\.(?:E|\d+)(?:\.\d+)?)\b/g)].map(m => m[1]);
  const referencedExercises = raw.filter(p => referenceNumbers.includes(p.number) && !chunk.some(c => c.number === p.number)).slice(0, 6).map(({ images: _, ...p }) => p);
  const referencedDefinitions = Object.entries(formattedSources).filter(([id, f]) => id.startsWith("tb-") && references.some(r => f.markdown.includes(r)))
    .slice(0, 3).map(([id, f]) => ({ id, markdown: f.markdown.slice(0, 6000) }));
  const sourceContext = [...new Set(chunk.flatMap(p => p.sourcePages))].map(n => formattedFor(`tb-p${n}`)?.markdown ?? "").join("\n").slice(0, 18000);
  const chapterTeaching = (chapterContext[chunk[0].number.split(".")[0]] ?? []).map(s => ({
    section: s.section, page: s.page, text: (formattedFor(`tb-p${s.page}`)?.markdown ?? s.text).slice(0, 2000),
  }));
  const lectureStyle = lectureGuides.flatMap(l => l.sections.flatMap(s => s.cards.filter(c => c.solution && `${l.title} ${s.title}`.toLowerCase().split(/\W+/).some(w => w.length > 5 && title.toLowerCase().includes(w)))))
    .slice(0, 2).map(c => ({ body: c.body, solution: c.solution }));
  const content: Parameters<typeof anthropic.messages.create>[0]["messages"][number]["content"] = [
    { type: "text", text: JSON.stringify({ chapter: title, problems: chunk.map(({ images: _, ...p }) => p), textbookContext: sourceContext, chapterTeaching, referencedDefinitions, referencedExercises, lectureStyle }) },
  ];
  for (const p of chunk) {
    content.push({ type: "text", text: `Original question ${p.number}:` });
    for (const image of p.images) content.push({ type: "image", source: { type: "base64", media_type: "image/png", data: readFileSync(path.join(root, image)).toString("base64") } });
  }
  const response = await anthropic.messages.create({
    model, max_tokens: 16000, output_config: { effort: "low" }, system,
    messages: [{ role: "user", content }],
  }, { timeout: 240000, maxRetries: 1 });
  if (response.stop_reason === "max_tokens") throw new Error(`Truncated batch ${chunk[0].number}`);
  const text = response.content.filter(b => b.type === "text").map(b => b.text).join("");
  const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { problems: Partial<TextbookProblem>[] };
  if (!Array.isArray(parsed.problems) || parsed.problems.length !== chunk.length) throw new Error("Missing exercises in batch");
  const staged: Record<string, TextbookProblem> = {};
  for (const p of chunk) {
    const result = parsed.problems.find(r => r.number === p.number);
    if (!result || typeof result.body !== "string" || result.body.length < 10 || typeof result.title !== "string"
      || !["published", "ai", "unavailable"].includes(result.solutionKind ?? "")
      || (result.solutionKind === "published" && !p.publishedSolution)
      || (result.solutionKind !== "unavailable" && (typeof result.solution !== "string" || result.solution.length < 15))
      || !Array.isArray(result.checks)) throw new Error(`Invalid result: ${p.number}`);
    staged[p.number] = {
      id: `tb-ex-${p.number.replaceAll(".", "-")}`, number: p.number,
      unitId: `unit-${p.number.split(".")[0]}`, sectionId: p.sectionId,
      title: result.title, body: result.body,
      solution: result.solution ?? null, hint: p.publishedHint ? result.hint ?? null : null,
      solutionKind: result.solutionKind as TextbookProblem["solutionKind"],
      sourcePages: p.sourcePages, answerPages: p.answerPages ?? [],
      rawText: p.rawText, checks: result.checks,
    };
  }
  Object.assign(progress, staged);
  save();
  console.log(`Saved ${chunk.map(p => p.number).join(", ")} (${Object.keys(progress).length}/${raw.length}).`);
}, { concurrency: 8, retries: 2 });

const compare = (a: TextbookProblem, b: TextbookProblem) => a.number.localeCompare(b.number, "en", { numeric: true });
// Hints are labelled "from the book" in the UI. The model occasionally adds
// helpful but unrequested hints; never let those inherit published provenance.
for (const source of raw) {
  if (progress[source.number] && !source.publishedHint) progress[source.number].hint = null;
}
save();
const complete = raw.map(p => progress[p.number]).filter(Boolean).sort(compare);
if (complete.length !== raw.length) throw new Error(`Saved progress, but only ${complete.length}/${raw.length} exercises are complete. Resume to publish.`);
writeFileSync(`${outPath}.tmp`, JSON.stringify(complete, null, 1) + "\n");
renameSync(`${outPath}.tmp`, outPath);
console.log(`Published ${complete.length} complete exercises.`);
