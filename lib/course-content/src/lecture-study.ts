import guides from "./lecture-study.json";
import practiceAnswers from "./lecture-practice-solutions.json";

export interface LecturePracticeAnswer {
  problem: string;
  solution: string;
  contextSourceIds: string[];
  checks: string[];
  model: string;
}
export const lecturePracticeAnswers = practiceAnswers as Record<string, LecturePracticeAnswer>;

export interface LectureStudyCard {
  id: string;
  kind: "concept" | "example" | "practice";
  title: string;
  body: string;
  solution: string | null;
  solutionKind?: "source" | "ai";
  solutionContextSourceIds?: string[];
  sourceIds: string[];
  solutionSourceIds: string[];
  checks: string[];
}

export interface LectureStudySection {
  id: string;
  title: string;
  summary: string;
  cards: LectureStudyCard[];
}

export interface LectureGuide {
  id: string;
  number: number;
  title: string;
  summary: string;
  objectives: string[];
  sections: LectureStudySection[];
  excluded: { sourceIds: string[]; reason: string }[];
  sourceIds: string[];
  model: string;
}

/** Attach AI practice answers without presenting their grounding as published solutions.
 * An edited question must be regenerated, never paired with a stale answer.
 */
export const lectureGuides: LectureGuide[] = (guides as LectureGuide[]).map(lecture => ({
  ...lecture,
  sections: lecture.sections.map(section => ({
    ...section,
    cards: section.cards.map(card => {
      const answer = lecturePracticeAnswers[card.id];
      if (card.kind !== "practice" || !answer || answer.problem !== card.body) return card;
      return {
        ...card, solution: answer.solution, solutionKind: "ai" as const,
        solutionSourceIds: [],
        solutionContextSourceIds: answer.contextSourceIds,
        checks: [...card.checks.filter(note => !/no answer is supplied here/i.test(note)), ...answer.checks],
      };
    }),
  })),
}));
/** Exam-day positions in the course sequence, not absent lecture material. */
export const lectureExams = [
  { number: 12, title: "Midterm 1", message: "Good luck on your exam!" },
  { number: 24, title: "Midterm 2", message: "Good luck on your exam!" },
] as const;

export function lectureLocationForSource(sourceId: string, preferredCardId?: string) {
  const lecture = lectureGuides.find(l => l.sourceIds.includes(sourceId));
  if (!lecture) return undefined;
  const matches = lecture.sections.flatMap(section =>
    section.cards.filter(card => card.sourceIds.includes(sourceId) || card.solutionSourceIds.includes(sourceId))
      .map(card => ({ section, card })),
  );
  const preferred = matches.find(match => match.card.id === preferredCardId);
  if (preferred) return { lecture, ...preferred };
  // A specific worked example should win over a broad overview that also
  // cites its slide. Never depend on which section happened to be listed first.
  matches.sort((a, b) =>
    new Set([...a.card.sourceIds, ...a.card.solutionSourceIds]).size - new Set([...b.card.sourceIds, ...b.card.solutionSourceIds]).size
    || Number(b.card.solutionSourceIds.includes(sourceId)) - Number(a.card.solutionSourceIds.includes(sourceId)),
  );
  if (matches[0]) return { lecture, ...matches[0] };
  return { lecture, section: undefined, card: undefined };
}
