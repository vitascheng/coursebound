import { textbookPages, slidePages, supplementaryNotes, TEXTBOOK, SLIDES } from "@workspace/course-content";

export const course = {
  id: "discrete-demo",
  code: "MATH 128",
  title: "Mathematical Concepts and Proofs",
  topic: "Reasoning with the textbook and lecture slides",
  description: `${TEXTBOOK.attribution} The original four induction notes remain supplementary demo adaptations. The book uses 0 as a natural number; its sum example begins at n = 0, unlike the supplementary n ≥ 1 example. Chapters 1–12 and Appendix A are indexed; chapter-end exercise banks and the answer appendix are excluded. PDF text extraction may flatten mathematical notation; consult the original for precise layout. ${SLIDES.attribution}`,
  demo: true,
  materials: [
    ...supplementaryNotes,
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
