import pages from "./textbook.json";
import data from "./textbook-problems.json";
import formatted from "./formatted.json";

export type TextbookSection = { id: string; title: string; sourceIds: string[] };
export type TextbookUnit = { id: string; number: string; title: string; sections: TextbookSection[] };
export type TextbookProblem = {
  id: string;
  number: string;
  unitId: string;
  sectionId: string;
  title: string;
  body: string;
  solution: string | null;
  hint: string | null;
  solutionKind: "published" | "ai" | "unavailable";
  sourcePages: number[];
  answerPages: number[];
  rawText: string;
  checks: string[];
};

// A real table of contents, not a page list. The original page IDs stay stable.
export const textbookUnits: TextbookUnit[] = [];
for (const page of pages) {
  const heading = page.section.split(" · book p.")[0];
  const match = heading.match(/^([0-9A-B]+)(?:\.(\d+))?\s+(.+)$/);
  if (!match) throw new Error(`Unrecognized textbook heading: ${heading}`);
  const [, number, subsection, title] = match;
  let unit = textbookUnits.find(u => u.number === number);
  if (!unit) {
    unit = { id: `unit-${number}`, number, title: subsection ? title : heading.replace(/^[0-9A-B]+\s+/, ""), sections: [] };
    textbookUnits.push(unit);
  }
  const id = subsection ? `${number}.${subsection}` : `${number}.intro`;
  let section = unit.sections.find(s => s.id === id);
  if (!section) {
    section = { id, title: subsection ? title : "Chapter introduction", sourceIds: [] };
    unit.sections.push(section);
  }
  section.sourceIds.push(page.id);
}

export const textbookProblems = data as TextbookProblem[];
export function problemById(id: string) { return textbookProblems.find(p => p.id === id); }
/** Exact cross-exercise references, not coincidental decimal numbers. */
export function problemDependenciesFor(problem: TextbookProblem) {
  const numbers = [...problem.rawText.matchAll(/\b(?:Exercises?|Questions?)\s+([0-9AB]+\.(?:E|\d+)(?:\.\d+)?)\b/g)].map(m => m[1]);
  return textbookProblems.filter(p => p.id !== problem.id && numbers.includes(p.number));
}
const referenceIndex = new Map<string, string>();
for (const [id, source] of Object.entries(formatted)) {
  if (!id.startsWith("tb-")) continue;
  for (const match of source.markdown.matchAll(/^#{1,6}\s+((?:Definition|Theorem|Proposition|Strategy|Corollary|Example) [0-9AB]+(?:\.\d+){1,2})\b/gm)) {
    if (!referenceIndex.has(match[1])) referenceIndex.set(match[1], id);
  }
}
export function problemReadingReferencesFor(problem: TextbookProblem) {
  const labels = [...new Set([...problem.rawText.matchAll(/\b((?:Definition|Theorem|Proposition|Strategy|Corollary|Example) [0-9AB]+(?:\.\d+){1,2})\b/g)].map(m => m[1]))];
  return labels.flatMap(label => {
    const sourceId = referenceIndex.get(label);
    return sourceId ? [{ label, sourceId }] : [];
  });
}
export function textbookLocationForSource(id: string) {
  for (const unit of textbookUnits) {
    const section = unit.sections.find(s => s.sourceIds.includes(id));
    if (section) return { unit, section };
  }
  return undefined;
}

export const textbookProblemUnits = [
  { id: "unit-0", number: "0", title: "Getting started" },
  ...textbookUnits.map(({ id, number, title }) => ({ id, number, title })),
  { id: "unit-B", number: "B", title: "Mathematical miscellany" },
].filter(u => textbookProblems.some(p => p.unitId === u.id));
