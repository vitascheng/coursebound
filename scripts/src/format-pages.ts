/**
 * Convert flattened PDF text (textbook pages, lecture slides, supplementary notes)
 * into readable Markdown with LaTeX math, using claude-fable-5-1.
 *
 * Resumable: existing entries in lib/course-content/src/formatted.json are kept.
 *   pnpm --filter @workspace/scripts run format-pages            # everything missing
 *   pnpm --filter @workspace/scripts run format-pages -- tb-p160  # specific IDs / prefixes
 *   FORCE=1 ... re-formats the selected IDs even if present.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { batchProcess } from "@workspace/integrations-anthropic-ai/batch";
import { coursePages, supplementaryNotes } from "@workspace/course-content";

const MODEL = "claude-fable-5-1";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outPath = path.join(root, "lib/course-content/src/formatted.json");

type Formatted = { markdown: string; checks: string[]; model: string };
const existing: Record<string, Formatted> = existsSync(outPath) ? JSON.parse(readFileSync(outPath, "utf8")) : {};

const selectors = process.argv.slice(2);
const force = process.env.FORCE === "1";
const all = [...supplementaryNotes, ...coursePages];
const items = all.filter(p =>
  (selectors.length === 0 || selectors.some(s => p.id === s || p.id.startsWith(s))) && (force || !existing[p.id]),
);
console.log(`${items.length} of ${all.length} sources to format with ${MODEL}`);

const SYSTEM = `You convert text extracted from mathematics PDFs into clean Markdown with LaTeX so students can read it. The extraction flattened the layout: fractions, sums, exponents, subscripts, set-builder notation, cases, and alignment were spread across lines or lost; ligatures (ﬁ ﬀ) and stray column/page numbers appear.

Rules:
- Preserve the content faithfully. Do not add explanations, do not solve exercises, do not complete proofs, do not omit sentences. If a formula is ambiguous, choose the most plausible reconstruction for the stated context and list it under checks.
- Use $...$ for inline math and $$...$$ on its own lines for display math. Use standard LaTeX (\\frac, \\sum_{k=0}^{n}, \\binom{n}{k}, \\mathbb{N}, \\mathbb{Z}, \\mathbb{R}, \\in, \\subseteq, \\Rightarrow, \\iff, \\forall, \\exists, \\equiv, \\pmod{n}, \\gcd, \\circ, \\varphi, \\psi, \\sqrt{}, \\cdots, \\neq, \\le, \\ge). Keep prose words outside math.
- Structure: use ## for the page or slide heading, ### for labelled items such as Definition 4.2.1, Example, Proposition, Proof, Exercise, Your turn. End a proof with $\\blacksquare$ only when the source does. Use paragraphs, bullet lists for ▶ bullets, and numbered lists where the source numbers items. Keep theorem names and numbers exactly.
- Drop running headers, standalone page numbers, slide counters like "3 / 13", and the course line "21-128 and 15-151" when it is just a header. Keep homework/exam announcements if they are the page's content.
- Output ONLY the Markdown. After it, append one line per uncertain reconstruction in the form <!-- check: ... -->. No code fences, no preamble.`;

function save() {
  const ordered = Object.fromEntries(all.filter(p => existing[p.id]).map(p => [p.id, existing[p.id]]));
  writeFileSync(outPath, JSON.stringify(ordered, null, 1) + "\n");
  return Object.keys(ordered).length;
}

await batchProcess(
  items,
  async (page) => {
    const response = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 8192,
      output_config: { effort: "low" },
      system: SYSTEM,
      messages: [{ role: "user", content: `Source ID: ${page.id}\nTitle: ${page.title}\nSection: ${page.section}\n\nExtracted text:\n${page.text}` }],
    }, { timeout: 120000 });
    const text = response.content.filter(b => b.type === "text").map(b => b.text).join("").trim();
    const checks = [...text.matchAll(/<!--\s*check:\s*([\s\S]*?)-->/g)].map(m => m[1].trim());
    const markdown = text.replace(/<!--\s*check:[\s\S]*?-->/g, "").replace(/^```(?:markdown|md)?\s*|\s*```$/g, "").trim();
    if (markdown.length < Math.min(40, page.text.length * 0.3)) throw new Error(`Suspiciously short output for ${page.id}`);
    existing[page.id] = { markdown, checks, model: MODEL } satisfies Formatted;
    return page.id;
  },
  {
    concurrency: 4,
    retries: 4,
    onProgress: (done, total, item) => {
      const { id } = item as { id: string };
      if (done % 10 === 0 || done === total) { save(); console.log(`${done}/${total} (${id})`); }
    },
  },
).catch((e) => { save(); throw e; });

console.log(`Saved ${save()} formatted sources to ${path.relative(root, outPath)}`);
