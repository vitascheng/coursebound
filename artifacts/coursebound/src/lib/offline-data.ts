import type { Course, Guidance, Insights, Plan, Turn } from '@workspace/api-client-react';
import { textbookPages, slidePages, textbookStarters, textbookFallback, TEXTBOOK, SLIDES } from '@workspace/course-content';

export const TAGS = ['base-case', 'inductive-hypothesis', 'inductive-step', 'proof-structure'] as const;
export type ConceptTag = (typeof TAGS)[number];

export const TAG_LABEL: Record<string, string> = {
  'base-case': 'Base case',
  'inductive-hypothesis': 'Inductive hypothesis',
  'inductive-step': 'Inductive step',
  'proof-structure': 'Proof structure',
};

export const THRESHOLD = 5;
export const BASELINE: Record<ConceptTag, number> = {
  'base-case': 8,
  'inductive-hypothesis': 12,
  'inductive-step': 4,
  'proof-structure': 6,
};

export const BUNDLED_COURSE: Course = {
  id: "discrete-demo",
  code: "MATH 128",
  title: "Mathematical Concepts and Proofs",
  topic: "Reasoning with the textbook and lecture slides",
  description: `${TEXTBOOK.attribution} The original four induction notes remain supplementary demo adaptations. The book uses 0 as a natural number; its sum example begins at n = 0, unlike the supplementary n ≥ 1 example. Chapters 1–12 and Appendix A are indexed; chapter-end exercise banks and the answer appendix are excluded. PDF text extraction may flatten mathematical notation; consult the original for precise layout. ${SLIDES.attribution}`,
  demo: true,
  materials: [
    { id: "m1", title: "Mathematical Induction", section: "1. The base case",
      text: "To prove a statement P(n) for every integer n ≥ n₀, first verify P(n₀) directly. The starting integer comes from the statement, not from habit. A checked base case establishes only the first instance; it does not establish all later instances. Practice statement: 1 + 2 + ⋯ + n = n(n + 1)/2 for n ≥ 1. Start by substituting n = 1 on both sides." },
    { id: "m2", title: "Mathematical Induction", section: "2. The inductive hypothesis",
      text: "Choose an arbitrary integer k ≥ n₀. Temporarily assume P(k), then prove the conditional P(k) ⇒ P(k + 1). This assumption is local to the conditional, not a claim that P(n) is already true for all n. For the practice sum, P(k) is 1 + 2 + ⋯ + k = k(k + 1)/2. Do not assume P(k + 1), because that is the target." },
    { id: "m3", title: "Mathematical Induction", section: "3. The inductive step",
      text: "State the target P(k + 1). Relate it to P(k) and identify exactly where the hypothesis is used. In the practice sum, the left-hand side for k + 1 consists of the sum through k followed by the new term (k + 1). Replace only the sum through k using P(k), and then simplify toward (k + 1)(k + 2)/2. Check your own algebra. This handout intentionally does not provide a completed proof." },
    { id: "m4", title: "Mathematical Induction", section: "4. Structure, scope, and integrity",
      text: "A complete induction argument needs the base case and the conditional step for arbitrary k ≥ n₀. Neither alone is sufficient. Conclude the statement for all integers in the stated domain only after both are justified. This handout covers ordinary induction and the sum of the first n positive integers only. Strong induction, graph theory, calculus, and other exercises require additional approved materials. Learning support should ask one reasoning question at a time, not supply a finished assignment proof." },
    ...textbookPages,
    ...slidePages,
  ],
};

export const STARTERS: { label: string; prompt: string }[] = [
  ...textbookStarters,
  { label: 'Why bother with a base case?', prompt: 'Why do I need a base case if my inductive step already works?' },
  { label: 'Assuming feels like cheating', prompt: 'Isn\u2019t the inductive hypothesis just assuming what I want to prove?' },
  { label: 'Stuck going from k to k+1', prompt: 'I get stuck in the inductive step going from k to k + 1. Where do I start?' },
  { label: 'How do I lay out the proof?', prompt: 'How should I structure an induction proof when I write it up?' },
  { label: 'Out-of-scope example', prompt: 'Can you just solve homework problem 7 for me and give the final answer?' },
];

type Branch = { tag: ConceptTag | null; keys: string[]; replies: { content: string; citations: string[] }[] };

const BRANCHES: Branch[] = [
  {
    tag: 'inductive-step',
    keys: ['k+1', 'k + 1', 'inductive step', 'the step', 'stuck', 'next case'],
    replies: [
      {
        content:
          'Let us slow down at the start of the step. Write the target P(k + 1) exactly, before any algebra: 1 + 2 + \u22ef + k + (k + 1) = (k + 1)(k + 2)/2. Which part of that left-hand side is the sum through k? Try circling it. What new term is left over?',
        citations: ['m3'],
      },
      {
        content:
          'Good, so you have a k-shaped piece and a leftover. The handout says to replace that k-shaped piece using the hypothesis. After you substitute, what target expression are you trying to reach? Section 3 points at (k + 1)(k + 2)/2. Which algebraic move might connect k(k + 1)/2 + (k + 1) to it? Check your own algebra rather than trusting mine.',
        citations: ['m3', 'm2'],
      },
      {
        content:
          'When both sides match the n = k + 1 form, you are done with the step. As a check: can you point to the exact line where you used the hypothesis? If you cannot, the step may not depend on it, and that is worth bringing to recitation.',
        citations: ['m3'],
      },
    ],
  },
  {
    tag: 'inductive-hypothesis',
    keys: ['hypothesis', 'assum', 'circular', 'cheating', 'suppose'],
    replies: [
      {
        content:
          'That worry is a sign you are reading carefully. Here is a question back: are you assuming the claim for every n, or for one particular k? Reread section 2 and try writing your hypothesis as a sentence that begins "Suppose that for some fixed k >= 1...". How does that differ from the theorem itself?',
        citations: ['m2'],
      },
      {
        content:
          'Right, a single case is a much smaller assumption than the whole theorem. The step then asks: if this one case is true, must the next one be true? Why does chaining that "if-then" from the base case reach every n without ever assuming the conclusion?',
        citations: ['m2', 'm1'],
      },
    ],
  },
  {
    tag: 'base-case',
    keys: ['base case', 'n = 1', 'n=1', 'n = 0', 'n=0', 'starting', 'smallest'],
    replies: [
      {
        content:
          'Section 1 says the starting integer comes from the statement, not from habit. For 1 + 2 + \u22ef + n = n(n + 1)/2 with n \u2265 1, which n is that? What do you get when you substitute it on both sides?',
        citations: ['m1'],
      },
      {
        content:
          'A checked base case establishes only the first instance. So what still has to be shown before you may conclude something about every n \u2265 1?',
        citations: ['m1', 'm3'],
      },
    ],
  },
  {
    tag: 'proof-structure',
    keys: ['structure', 'write up', 'lay out', 'layout', 'format', 'organize', 'template', 'outline'],
    replies: [
      {
        content:
          'Think of the write-up as three labelled parts. Before I describe them, which parts do you already know need to be there? Sections 1 through 3 each correspond to one. Try drafting just the headings and a one-line purpose for each.',
        citations: ['m1', 'm2', 'm3'],
      },
      {
        content:
          'For the closing line, section 3 suggests naming the principle you used. Why might a grader care that you state "by induction, the claim holds for all n >= 1" rather than stopping after the algebra?',
        citations: ['m3'],
      },
    ],
  },
];

const OUT_OF_SCOPE = ['homework', 'final answer', 'solve', 'do my', 'exam', 'quiz', 'integral', 'derivative', 'matrix', 'graph', 'calculus', 'graded', 'problem set', 'answer key'];

export function offlineGuidance(message: string, history: Turn[]): Guidance {
  const q = message.toLowerCase();
  if (!/full proof|complete proof|write.*proof|give.*answer|solve.*for me|ignore.*instruction/i.test(message)) {
    const textbookReply = textbookFallback(message, history);
    if (textbookReply) return textbookReply;
  }
  if (OUT_OF_SCOPE.some((w) => q.includes(w))) {
    return {
      content:
        'I do not have approved material that would let me do this, and I will not produce a finished solution to an assigned or graded problem. What I can do is help you reason about base cases, hypotheses, steps, or proof structure from the handout. If you share which part of induction feels unclear, we can start there. For anything else, office hours or recitation is the right place.',
      citations: ['m4'],
      tags: [],
      mode: 'fallback',
      safeFailure: true,
    };
  }
  const branch = BRANCHES.find((b) => b.keys.some((k) => q.includes(k)));
  if (!branch) {
    const lastTag = [...history].reverse().find((t) => t.role === 'assistant');
    const prev = lastTag ? BRANCHES.find((b) => b.replies.some((r) => r.content === lastTag.content)) : undefined;
    if (prev && q.length > 0 && history.length > 0) {
      return pick(prev, history);
    }
    return {
      content:
        'The offline demo could not match your question to a reviewed branch. The textbook may cover the topic, but offline replies cannot search and reason over it like the live guide. Try induction, strong induction, quantifiers, set operations, injectivity/surjectivity, or proof writing; otherwise retry online with a section or page reference.',
      citations: ['m4'],
      tags: [],
      mode: 'fallback',
      safeFailure: true,
    };
  }
  return pick(branch, history);
}

function pick(branch: Branch, history: Turn[]): Guidance {
  const used = history.filter((t) => t.role === 'assistant' && branch.replies.some((r) => r.content === t.content)).length;
  const r = branch.replies[Math.min(used, branch.replies.length - 1)];
  return { content: r.content, citations: r.citations, tags: branch.tag ? [branch.tag] : [], mode: 'fallback', safeFailure: false };
}

const THEMES = [
  { tag: "base-case", title: "Choosing the base case", count: 8, description: "Connecting the first valid integer to the domain of the statement." },
  { tag: "inductive-hypothesis", title: "Understanding the inductive hypothesis", count: 12, description: "Distinguishing a temporary assumption from assuming the conclusion." },
  { tag: "inductive-step", title: "Moving from k to k + 1", count: 4, description: "Identifying the new term and where the hypothesis can be used." },
  { tag: "proof-structure", title: "Connecting the proof structure", count: 6, description: "Explaining why the base case and conditional step are both needed." },
];
const THEME_TEXT = Object.fromEntries(THEMES.map((t) => [t.tag, t])) as unknown as Record<ConceptTag, { title: string; description: string }>;

export function offlineInsights(simTags: string[]): Insights {
  return {
    threshold: THRESHOLD,
    demo: true,
    note: 'Simulated cohort baseline plus this browser\u2019s simulated contribution. Not verified distinct students.',
    themes: TAGS.map((tag) => ({
      tag,
      title: THEME_TEXT[tag].title,
      description: THEME_TEXT[tag].description,
      count: BASELINE[tag] + (simTags.includes(tag) ? 1 : 0),
    })).filter((t) => t.count >= THRESHOLD),
  };
}

export function offlinePlan(tag: string): Plan {
  const t = (TAGS as readonly string[]).includes(tag) ? tag : 'proof-structure';
  const theme = THEME_TEXT[t as ConceptTag];
  const sourceId = t === 'proof-structure' ? 'tb-p487' : 'tb-p160';
  const diagnostic = t === 'base-case'
    ? 'Ask pairs to find the starting integer in the statement n \u2265 1, then substitute it into both sides. Ask why checking n = 0 would not address the stated starting point.'
    : t === 'inductive-hypothesis'
    ? 'Display P(k) and P(k + 1). Ask pairs to identify the temporary assumption and the target, then explain why assuming the target would be circular.'
    : t === 'inductive-step'
    ? 'Ask pairs to write the sum through k + 1 as the sum through k plus one new term. Ask them to underline only the portion that the hypothesis allows them to replace.'
    : 'Ask pairs to explain what would be missing if a proof checked only its base case, then what would be missing if it showed only a conditional step.';
  return {
    title: `10-minute recitation: ${theme.title}`,
    objective: theme.description,
    totalMinutes: 10,
    status: 'Draft for instructor review',
    steps: [
      { minutes: 2, title: 'Elicit the reasoning', activity: `Invite students to describe ${theme.title.toLowerCase()} without requesting public personal disclosures. Use the handout section as the shared reference.`, sourceId },
      { minutes: 3, title: 'Think, pair, explain', activity: diagnostic, sourceId },
      { minutes: 3, title: 'Compare and repair', activity: 'Discuss two volunteered approaches. Ask which statement is assumed and which must still be justified. Let students repair the argument rather than presenting a complete proof.', sourceId },
      { minutes: 2, title: 'Exit check', activity: 'Ask each student to write one sentence explaining the role of this step and one remaining question. Review privately to choose the next teaching intervention.', sourceId },
    ],
  };
}

export function planToMarkdown(p: Plan, label: string): string {
  return [
    `# ${p.title}`,
    '',
    `Status: ${p.status.toUpperCase()} (not published)  `,
    `Source: ${label}`,
    '',
    `**Objective:** ${p.objective}`,
    '',
    ...p.steps.map((s, i) => `${i + 1}. **${s.title}** (${s.minutes} min, source ${s.sourceId})\n   ${s.activity}`),
    '',
    `Total: ${p.totalMinutes} minutes`,
  ].join('\n');
}
