/** Generate explicitly labelled, course-style reference answers to lecture practice.
 * Original curated slides/examples remain unchanged; every answer is bound to
 * the exact question body, with resumable progress and atomic publication.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { anthropic } from "@workspace/integrations-anthropic-ai";
import { batchProcess } from "@workspace/integrations-anthropic-ai/batch";
import { slidePages, formattedFor, type LectureGuide, type LecturePracticeAnswer } from "@workspace/course-content";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const guides: LectureGuide[] = JSON.parse(readFileSync(path.join(root, "lib/course-content/src/lecture-study.json"), "utf8"));
const out = path.join(root, "lib/course-content/src/lecture-practice-solutions.json");
const cache = path.join(root, ".local/lecture-practice/progress.json");
mkdirSync(path.dirname(cache), { recursive: true });
const answers: Record<string, LecturePracticeAnswer> = existsSync(cache) ? JSON.parse(readFileSync(cache, "utf8"))
  : existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
const model = "claude-fable-5-1";
const all = guides.flatMap(lecture => lecture.sections.flatMap(section => section.cards
  .filter(card => card.kind === "practice").map(card => ({ lecture, section, card }))));
const selectors = process.argv.slice(2);
const pending = all.filter(({ card }) => (!selectors.length || selectors.includes(card.id))
  && (process.env.FORCE === "1" || answers[card.id]?.problem !== card.body));
const review: Record<string, string> = {
  "l8-s4-c1": "Compute the four corners, then justify the full image, not just its vertices. With output (u,v), solve x=(u+v)/3, y=(u-2v)/3 and establish both directions of the resulting inequalities. Do not use an advanced linear algebra theorem in place of the function/image definition.",
  "l10-s2-c3": "Solve ALL THREE challenges. For 1 recall P consists of paths to (7,7); the involution that swaps every U and R step sends area A to 49-A, toggling parity, and is distinct from the lecture's rotation. For 2 assume positive integer side lengths a,b with a+b=p prime (zero side lengths make the claim false, state this necessary clarification explicitly). Take a horizontal steps and b vertical steps. Moving last step to front changes area by +a for U or -b for R, hence always +a mod p. Rotation is bijective and gcd(a,p)=1, so residue class sizes are equal. For 3 use the diagonal-hook bijection: a self-conjugate Young diagram has disjoint diagonal hooks of lengths 2r_i+1, strictly decreasing positive odd integers whose sum is n. Inverse: for each odd row length h_i put symmetric right/down arms (h_i-1)/2 at diagonal square (i,i); justify that strict decrease makes a valid non-increasing-row diagram and the constructions are inverse. Explain every definition, well-definedness, and inverse, no vague 'use a known bijection'. A small example is optional, not a replacement for proof.",
  "l25-s3-c1": "Take S={n+1,...,2n}. For distinct a<b in S, b<2a, so a cannot divide b; the larger cannot divide the smaller either. Explicitly account for n=0 or state the intended positive n.",
  "l25-s3-c2": "Follow the slide's suggested chains indexed by the n odd numbers in {1,...,2n}. Every positive integer has a unique odd part after removing powers of two. Pigeonhole n+1 chosen elements into n chains, order their powers and conclude divisibility of distinct elements.",
};

console.log(`${pending.length}/${all.length} lecture practice answers to prepare.`);
await batchProcess(pending, async ({ lecture, section, card }) => {
  const excluded = new Set(lecture.excluded.flatMap(e => e.sourceIds));
  const pages = slidePages.filter(p => p.id.startsWith(`s${lecture.number}-`) && !excluded.has(p.id));
  const sourceIds = pages.map(p => p.id);
  const response = await anthropic.messages.create({
    model, max_tokens: 8192, output_config: { effort: "low" },
    system: `Write an English AI reference solution for an ungraded MATH128 lecture practice card. The creator explicitly authorized generating the missing answers. The supplied lecture definitions, notation, proof techniques and worked answers are the style authority: mirror their level, structure and method, not a generic advanced solution. These are AI solutions, NOT instructor-written/approved answers.
Return ONLY JSON {"solution":string,"checks":string[]}. Do NOT rewrite the question or include any other fields.
Solve every numbered/lettered challenge completely. Begin from givens and definitions, justify each step, explicitly verify bijections/inverses where relevant, then conclude. Explain counting assumptions (repetition allowed vs without replacement), include numeric results and formulas, cover boundary cases. Use Markdown with $...$ and $$...$$ LaTeX (JSON-escaped backslashes), readable steps and cases. Ordinary answers should be concise (100-250 words as needed); the three-part challenge may use up to900 words to give complete proofs. Do not replace arguments with 'apply a theorem' or an unsolved suggestion.
Respect the course conventions 0 in N and [n]={0,...,n-1}; a list encoded by f:[3]→X has entries f(0),f(1),f(2), NOT f(1),f(2),f(3). Only supplement original ungraded practice, not excluded homework/exam solutions. Do not fabricate missing diagram data or resolve open problems. If a statement needs a mathematical hypothesis, make the necessary interpretation explicit in solution and list a short checks note; never silently prove a changed claim. Checks appear only inside the revealed solution. The displayed problem has no answer yet; it is not evidence of an instructor solution.
Follow the supplied editorial review instructions, and re-check arithmetic, all subparts, and inverse constructions before returning.`,
    messages: [{ role: "user", content: JSON.stringify({
      lecture: lecture.title, section: section.title, problem: card.body,
      review: review[card.id],
      lectureTeaching: lecture.sections,
      sourceSlides: pages.map(p => ({ id: p.id, markdown: formattedFor(p.id)?.markdown ?? p.text,
        rawWhenUncertain: formattedFor(p.id)?.checks.length ? p.text : undefined })),
    }) }],
  }, { timeout: 180000, maxRetries: 1 });
  if (response.stop_reason === "max_tokens") throw new Error(`Truncated solution ${card.id}`);
  const text = response.content.filter(b => b.type === "text").map(b => b.text).join("");
  const result = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { solution: string; checks: string[] };
  if (typeof result.solution !== "string" || result.solution.length < 100 || !Array.isArray(result.checks)
    || !result.checks.every(c => typeof c === "string")) throw new Error(`Invalid solution for ${card.id}`);
  answers[card.id] = { problem: card.body, solution: result.solution, checks: result.checks, contextSourceIds: sourceIds, model };
  writeFileSync(cache, JSON.stringify(answers, null, 2) + "\n");
  console.log(`Saved ${card.id}`);
}, { concurrency: 3, retries: 2 });

const complete: Record<string, LecturePracticeAnswer> = {};
function editorialReview(id: string, answer: LecturePracticeAnswer) {
  if (id === "l7-s4-c1") answer.solution = answer.solution.replace(/\n\n\*\*Remark on simplicity\.\*\*[\s\S]*$/, "");
  if (id === "l8-s4-c1") {
    // An image/preimage exercise does not need untaught determinant machinery.
    answer.solution = answer.solution.replace(/\s*\(Its area is[^\n]*\)/, "");
    answer.solution = answer.solution.replace(/\n\n\*\*Remark \(inverse\)\.\*\*[\s\S]*$/, "");
  }
  if (id === "l25-s3-c1") answer.solution = String.raw`**Construction.** If $n=0$, take $S=\emptyset$; the condition is vacuous. For $n\ge1$, take
$$S=\{n+1,n+2,\ldots,2n\}.$$
This is a subset of $\{1,\ldots,2n\}$. The map $f:[n]\to S$, $f(i)=n+1+i$, is a bijection (recall $[n]=\{0,\ldots,n-1\}$), so $|S|=n$.

**Verify divisibility.** Let $a,b\in S$ be distinct.
- If $a>b$, then $a\nmid b$: a positive multiple of $a$ is at least $a>b$.
- If $a<b$, suppose $a\mid b$. Then $b=ka$ for a positive integer $k$. Since $b>a$, we have $k\ge2$, and therefore
$$b\ge2a\ge2(n+1)>2n,$$
contrary to $b\in S$.

Thus $a\nmid b$ for every pair of distinct $a,b\in S$. This constructs the required $n$-element subset. $\blacksquare$`;
  if (id === "l26-s4-c2") answer.solution = String.raw`**1. Permutations of $\{1,2,3\}$.** A permutation is a bijection $f:[3]\to\{1,2,3\}$, where $[3]=\{0,1,2\}$. Its ordered list is $(f(0),f(1),f(2))$.

- There are $3$ choices for $f(0)$.
- Once $f(0)$ is chosen, there are $2$ choices for $f(1)$, since the entries must be distinct.
- Once those two entries are chosen, there is $1$ choice for $f(2)$.

The sets of remaining choices depend on the preceding choices, but their **sizes** are always $3,2,1$. The dependent multiplication principle gives
$$3\cdot2\cdot1=3!=\boxed{6}.$$
Indeed, the six ordered lists are $(1,2,3),(1,3,2),(2,1,3),(2,3,1),(3,1,2),(3,2,1)$.

**2. Ordered two-card hands.** Let $D$ be a standard deck of $52$ distinct cards, with no jokers. An ordered hand drawn without replacement is an injection $g:[2]\to D$, with entries $(g(0),g(1))$.

There are $52$ choices for the first card. Whichever card it is, exactly $51$ cards remain available for the second. The allowed second-card set changes, but its size is always $51$. Again, the dependent multiplication principle gives
$$52\cdot51=\boxed{2652}.$$

We do **not** divide by $2!$: the question says order matters, so $(A,B)$ and $(B,A)$ are different hands.`;
  if (id === "l10-s2-c3" && !answer.solution.includes("**Empty diagram.**")) {
    answer.solution = answer.solution.replace("**Setup.**", "**Empty diagram.** If $n=0$, each set contains just the empty diagram, and the bijection sends it to itself. For the construction below, assume $n>0$.\n\n**Setup.**");
  }
  if (id === "l28-s4-c2") {
    answer.solution = answer.solution.replace(String.raw`S=[n]=\{1,\dots,n\}`, String.raw`S=[n]=\{0,\dots,n-1\}`);
    answer.solution = answer.solution.replace("whose $i$-th character", "whose character with index $i$");
  }
  return answer;
}
for (const { card, lecture } of all) {
  if (!answers[card.id]?.solution || answers[card.id].problem !== card.body) throw new Error(`Unfinished practice answer: ${card.id}; resume this job.`);
  answers[card.id] = editorialReview(card.id, answers[card.id]);
  const excluded = new Set(lecture.excluded.flatMap(e => e.sourceIds));
  answers[card.id].contextSourceIds = answers[card.id].contextSourceIds.filter(id => lecture.sourceIds.includes(id) && !excluded.has(id));
  complete[card.id] = answers[card.id];
}
writeFileSync(cache, JSON.stringify(answers, null, 2) + "\n");
writeFileSync(`${out}.tmp`, JSON.stringify(complete, null, 2) + "\n");
renameSync(`${out}.tmp`, out);
console.log(`Published ${all.length} complete lecture practice answers.`);
