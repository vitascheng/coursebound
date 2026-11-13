import pages from "./textbook.json";
export * from "./material-catalogue";
import slides from "./slides.json";
import formatted from "./formatted.json";
export * from "./lecture-study";
export * from "./textbook-study";
export * from "./textbook-reading";
export * from "./supplementary-materials";
export * from "./course-file-upload-policy";
export * from "./supplementary-readings";
export * from "./markdown-math";

export const textbookPages = pages;
export const slidePages = slides;
export const SLIDES = {
  title: "21-128 / 15-151 lecture slides, Classes 1–28",
  course: "Mathematical Concepts and Proofs (21-128) / Mathematical Foundations for Computer Science (15-151)",
  instructors: "Bill Kuszmaul and John Mackey (and course staff)",
  term: "Fall 2026",
  attribution: "User-supplied lecture slides for Classes 1–28. Class 12 is Midterm 1 and Class 24 is Midterm 2, not missing teaching lectures; exam papers are not included. Rights remain with the instructors; no reuse licence has been confirmed, so slide text is shown only as retrieved excerpts for this demo. Incremental-reveal duplicates and logistics-only slides were removed. Not endorsed by the instructors.",
};
export const supplementaryNotes = [
  { id: "m1", title: "Mathematical Induction", section: "1. The base case",
    text: "To prove a statement P(n) for every integer n ≥ n₀, first verify P(n₀) directly. The starting integer comes from the statement, not from habit. A checked base case establishes only the first instance; it does not establish all later instances. Practice statement: 1 + 2 + ⋯ + n = n(n + 1)/2 for n ≥ 1. Start by substituting n = 1 on both sides." },
  { id: "m2", title: "Mathematical Induction", section: "2. The inductive hypothesis",
    text: "Choose an arbitrary integer k ≥ n₀. Temporarily assume P(k), then prove the conditional P(k) ⇒ P(k + 1). This assumption is local to the conditional, not a claim that P(n) is already true for all n. For the practice sum, P(k) is 1 + 2 + ⋯ + k = k(k + 1)/2. Do not assume P(k + 1), because that is the target." },
  { id: "m3", title: "Mathematical Induction", section: "3. The inductive step",
    text: "State the target P(k + 1). Relate it to P(k) and identify exactly where the hypothesis is used. In the practice sum, the left-hand side for k + 1 consists of the sum through k followed by the new term (k + 1). Replace only the sum through k using P(k), and then simplify toward (k + 1)(k + 2)/2. Check your own algebra. This handout intentionally does not provide a completed proof." },
  { id: "m4", title: "Mathematical Induction", section: "4. Structure, scope, and integrity",
    text: "A complete induction argument needs the base case and the conditional step for arbitrary k ≥ n₀. Neither alone is sufficient. Conclude the statement for all integers in the stated domain only after both are justified. This handout covers ordinary induction and the sum of the first n positive integers only. Strong induction, graph theory, calculus, and other exercises require additional approved materials. Learning support should ask one reasoning question at a time, not supply a finished assignment proof." },
];
export const coursePages = [...pages, ...slides];

export type FormattedSource = { markdown: string; checks: string[]; model: string };
/** Markdown + LaTeX rendering of a source, produced from the extracted text by claude-fable-5-1. Absent until the formatter has run for that ID. */
export const formattedSources = formatted as Record<string, FormattedSource>;
export const formattedFor = (id: string): FormattedSource | undefined => formattedSources[id];
export const TEXTBOOK = {
  title: "An Infinite Descent into Pure Mathematics",
  author: "Clive Newstead",
  version: "0.7",
  website: "https://infinitedescent.org",
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  attribution: "Clive Newstead, An Infinite Descent into Pure Mathematics, v0.7 (2026). Text extracted from the user-supplied PDF; formatting changed. Textbook extracts and adaptations are licensed CC BY-SA 4.0. Not endorsed by the author or a real instructor.",
};
const stop = new Set("the a an is are be to of for and in on i my me can could how why what does do that this it with from about you we please explain help understand book textbook".split(" "));
const tokens = (s: string) => s.toLowerCase().match(/[a-z][a-z0-9-]{2,}/g)?.filter(w => !stop.has(w)) ?? [];

const PHRASES = ["strong induction", "weak induction", "quantifier", "injective", "surjective", "set operations", "proof-writing", "pigeonhole", "modular", "fermat", "euclid", "bézout", "bezout", "fibonacci", "binomial", "equivalence relation", "rsa", "prime factorization", "permutation", "combination"];

/** Search textbook pages and lecture slides together. Explicit IDs, PDF/book pages, sections and class numbers short-circuit ranking. */
export function searchTextbook(query: string, limit = 6) {
  const exactId = query.match(/\b(tb-p\d+|s\d+-p\d+)\b/i)?.[1]?.toLowerCase();
  if (exactId) return coursePages.filter(p => p.id === exactId);
  const pdfPage = query.match(/(?:pdf\s*(?:page|p\.?)?)\s*(\d+)/i)?.[1];
  const bookPage = query.match(/(?:book|printed)\s*(?:page|p\.?)\s*(\d+)/i)?.[1];
  const requested = pdfPage ? Number(pdfPage) : bookPage ? Number(bookPage) + 14 : null;
  if (requested !== null) return textbookPages.filter(p => p.id === `tb-p${requested}`).slice(0, limit);
  const classRequest = query.match(/\b(?:class|lecture)\s*(\d+)\b/i)?.[1];
  const slideRequest = query.match(/\bslide\s*(\d+)\b/i)?.[1];
  if (classRequest && slideRequest) {
    const hit = slidePages.find(p => p.id === `s${classRequest}-p${slideRequest}`);
    if (hit) return [hit];
  }
  const terms = [...new Set(tokens(query))];
  if (!terms.length && !classRequest) return [];
  const sectionRequest = query.match(/(?:section|§)\s*([0-9A]+\.[0-9]+)/i)?.[1];
  const lowered = query.toLowerCase();
  const ranked = coursePages.map(page => {
    const heading = `${page.section} ${page.id.startsWith("s") ? page.title : ""}`.toLowerCase();
    const body = page.text.toLowerCase();
    let score = terms.reduce((s, word) => s + (heading.includes(word) ? 6 : 0) + (body.includes(word) ? 1 : 0), 0);
    if (sectionRequest && page.section.startsWith(`${sectionRequest} `)) score += 30;
    if (classRequest && page.id.startsWith(`s${classRequest}-`)) score += 20;
    for (const phrase of PHRASES) {
      if (lowered.includes(phrase) && (heading.includes(phrase) || body.includes(phrase))) score += heading.includes(phrase) ? 15 : 4;
    }
    return { page, score };
  }).filter(r => r.score >= 3).sort((a, b) => b.score - a.score).map(r => r.page);
  // Start an explicitly requested section at its actual opening page.
  const opening = sectionRequest ? textbookPages.find(p => p.section.startsWith(`${sectionRequest} `)) : undefined;
  const ordered = opening ? [opening, ...ranked.filter(p => p.id !== opening.id)] : ranked;
  // Keep both sources represented when both match.
  const books = ordered.filter(p => p.id.startsWith("tb-")).slice(0, Math.ceil(limit * 2 / 3));
  const decks = ordered.filter(p => p.id.startsWith("s")).slice(0, Math.ceil(limit / 2));
  return ordered.filter(p => books.includes(p) || decks.includes(p)).slice(0, limit);
}

export const textbookStarters = [
  { label: "Weak vs. strong induction", prompt: "In section 4.3, why can strong induction use earlier cases when weak induction cannot? Help me identify the hypothesis, one step at a time." },
  { label: "Negating quantifiers", prompt: "In section 1.3, how do I begin negating a statement with a universal quantifier? Ask me one step at a time." },
  { label: "Injective or surjective?", prompt: "In section 3.2, what is the difference between injectivity and surjectivity? Help me decide what I must show." },
  { label: "Writing a proof in sentences", prompt: "In Appendix A.1, how can I turn a chain of symbols into a proof written in complete sentences?" },
  { label: "Strong induction for Fibonacci", prompt: "In Class 15, why does Binet's formula need two base cases and a strong inductive hypothesis? Help me see which earlier cases the step uses." },
  { label: "Inverses mod n", prompt: "From Class 22, why is a invertible modulo n exactly when gcd(a, n) = 1? Help me connect it to Bézout one step at a time." },
];

// Reviewed teaching adaptations. They never reproduce a complete exercise proof.
export function textbookFallback(message: string, history: { role: string; content: string }[]) {
  const context = message.toLowerCase();
  let content = "", citations: string[] = [], tags: string[] = [];
  const previous = history.filter(t => t.role === "assistant").at(-1);
  const followup = history.length > 0 && /^(yes|no|i think|i don.t|not sure|because|for all|there exists)/i.test(message);
  const subject = followup ? `${context} ${previous?.content ?? ""}`.toLowerCase() : context;
  if (/binet|fibonacci/.test(subject)) {
    content = followup
      ? "The recurrence F(n) = F(n − 1) + F(n − 2) reaches back two places, so the step for n + 1 needs both F(n) and F(n − 1) to already match the formula. That is why the hypothesis must cover earlier cases, and why the starting checks must cover two consecutive values. Which two values must you verify by hand before the step applies?"
      : "Class 15 proves Binet's formula by strong induction. Before the algebra, notice how far back the recurrence reaches: F(n + 1) is defined from the previous two terms. How many earlier cases must your hypothesis guarantee, and how many starting values does that force you to check directly?";
    citations = ["s15-p2", "s15-p4", "tb-p174"]; tags = ["inductive-hypothesis", "base-case"];
  } else if (/invertible|inverse.*mod|mod.*inverse|bézout|bezout|gcd/.test(subject)) {
    content = followup
      ? "Bézout gives integers s, t with sa + tn = gcd(a, n). Reduce that equation modulo n and look at what happens to the tn term. If the gcd is 1, what does the remaining equation say about s?"
      : "Class 22 ties invertibility modulo n to Bézout: a has an inverse mod n exactly when gcd(a, n) = 1. Rather than memorising the equivalence, trace both directions. If sa ≡ 1 (mod n), what integer equation does that give you, and what does it force the gcd to divide?";
    citations = ["s22-p11", "s18-p1"]; tags = ["proof-structure"];
  } else if (/pigeonhole/.test(subject)) {
    content = "The pigeonhole principle in Class 25 is a statement about functions between finite sets: if the domain is larger than the codomain, the function cannot be injective. Before applying it, name the pigeons, the holes, and the function. In your problem, which set is the domain and why is it the larger one?";
    citations = ["s25-p4", "s25-p5"]; tags = ["proof-structure"];
  } else if (/strong induction|earlier cases|all earlier/.test(subject)) {
    content = followup
      ? "In strong induction the hypothesis covers every index from the starting value through n, rather than just the single case n. Before using it, check that the index you need is inside that range. Which earlier index appears in your target?"
      : "Section 4.3 changes the hypothesis: instead of assuming only P(n), you may assume P(k) for every starting index ≤ k ≤ n. The conclusion is still P(n + 1). Strong and weak induction are equivalent principles, despite the name. Which earlier case does your reasoning need that P(n) alone does not provide?";
    citations = ["tb-p174", "tb-p175", "s14-p1"]; tags = ["inductive-hypothesis"];
  } else if (/quantifier|universal|existential|negat.*(all|every|exist)/.test(subject)) {
    content = followup
      ? "To negate a universally quantified statement, change the outer quantifier to existence and negate its predicate. Keep the domain fixed. What predicate remains after you move past the first quantifier?"
      : "The textbook's de Morgan laws for quantifiers distinguish 'not every' from 'none'. Work from the outermost quantifier, keeping its domain explicit. If a universal claim is false, would a counterexample need to be every element or just one element?";
    citations = ["tb-p84", "tb-p85"]; tags = ["proof-structure"];
  } else if (/injectiv|surjectiv|one-to-one|onto/.test(subject)) {
    content = followup
      ? "For injectivity, begin with two domain elements whose images are equal and identify the equality you must derive. For surjectivity, begin with an arbitrary codomain element and look for a preimage. Which kind of starting object does your claim require?"
      : "In section 3.2, injectivity concerns whether different inputs can share an output; surjectivity concerns whether every element of the stated codomain is reached. Before doing algebra, specify the domain and codomain. Are you checking uniqueness of inputs or coverage of outputs?";
    citations = ["tb-p136", "tb-p137"]; tags = ["proof-structure"];
  } else if (/proof.*(sentence|prose)|complete sentences|symbols|writing a proof/.test(subject)) {
    content = "Writing Principle A.1.1 asks that a proof be readable aloud as prose. Rather than adding more symbols, make the chosen objects, assumptions, and justification explicit. Which line in your argument first needs a sentence saying what you are assuming?";
    citations = ["tb-p487"]; tags = ["proof-structure"];
  } else if (/set operations|union|intersection|subset/.test(subject)) {
    content = "The textbook develops set operations by asking what membership means. To compare two sets, start with an arbitrary element and translate membership into a logical statement. Does the operation in your question require both conditions or at least one?";
    citations = ["tb-p104", "tb-p106"]; tags = ["proof-structure"];
  } else return null;
  return { content, citations, tags, mode: "fallback" as const, safeFailure: false };
}
