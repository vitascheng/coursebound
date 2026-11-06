import { textbookPages, slidePages, TEXTBOOK, SLIDES } from "@workspace/course-content";

export const course = {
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

export const themes = [
  { tag: "base-case", title: "Choosing the base case", count: 8, description: "Connecting the first valid integer to the domain of the statement." },
  { tag: "inductive-hypothesis", title: "Understanding the inductive hypothesis", count: 12, description: "Distinguishing a temporary assumption from assuming the conclusion." },
  { tag: "inductive-step", title: "Moving from k to k + 1", count: 4, description: "Identifying the new term and where the hypothesis can be used." },
  { tag: "proof-structure", title: "Connecting the proof structure", count: 6, description: "Explaining why the base case and conditional step are both needed." },
];
export const allowedTags = themes.map(t => t.tag);

export function planFor(tag: string) {
  const theme = themes.find(t => t.tag === tag)!;
  const sourceId = tag === "proof-structure" ? "tb-p487" : "tb-p160";
  const diagnostic = tag === "base-case"
    ? "Ask pairs to find the starting integer in the statement n ≥ 1, then substitute it into both sides. Ask why checking n = 0 would not address the stated starting point."
    : tag === "inductive-hypothesis"
    ? "Display P(k) and P(k + 1). Ask pairs to identify the temporary assumption and the target, then explain why assuming the target would be circular."
    : tag === "inductive-step"
    ? "Ask pairs to write the sum through k + 1 as the sum through k plus one new term. Ask them to underline only the portion that the hypothesis allows them to replace."
    : "Ask pairs to explain what would be missing if a proof checked only its base case, then what would be missing if it showed only a conditional step.";
  return {
    title: `10-minute recitation: ${theme.title}`,
    objective: theme.description,
    totalMinutes: 10,
    status: "Draft for instructor review",
    steps: [
      { minutes: 2, title: "Elicit the reasoning", activity: `Invite students to describe ${theme.title.toLowerCase()} without requesting public personal disclosures. Use the handout section as the shared reference.`, sourceId },
      { minutes: 3, title: "Think, pair, explain", activity: diagnostic, sourceId },
      { minutes: 3, title: "Compare and repair", activity: "Discuss two volunteered approaches. Ask which statement is assumed and which must still be justified. Let students repair the argument rather than presenting a complete proof.", sourceId },
      { minutes: 2, title: "Exit check", activity: "Ask each student to write one sentence explaining the role of this step and one remaining question. Review privately to choose the next teaching intervention.", sourceId },
    ],
  };
}
