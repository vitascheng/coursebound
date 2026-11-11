import { and, gte, lte, sql } from 'drizzle-orm';
import { db, contributionsTable } from '@workspace/db';
import type { InstructorPeriod, InstructorScope } from '@workspace/api-zod';
import { formattedFor, searchTextbook, textbookProblems, textbookUnits, TEXTBOOK } from '@workspace/course-content';
import { instructorSnapshot, reportingWindow } from './instructor-analytics';

export async function teachingSnapshot(scope: InstructorScope, period: InstructorPeriod) {
  const now = new Date();
  const window = reportingWindow(period, now);
  const counts = scope === 'shared' ? await db.select({
    tag: sql<string>`unnest(${contributionsTable.tags})`,
    count: sql<number>`count(*)::int`,
  }).from(contributionsTable).where(and(
    window.start ? gte(contributionsTable.updatedAt, window.start) : undefined,
    lte(contributionsTable.updatedAt, window.end),
  )).groupBy(sql`unnest(${contributionsTable.tags})`) : [];
  return instructorSnapshot(scope, period, counts, now);
}

const aliases = [
  ['one-to-one', 'injective injectivity'], ['onto', 'surjective surjectivity'],
  ['inductive', 'induction'], ['greatest common divisor', 'gcd euclidean bezout'],
  ['modular', 'congruence modulo inverse'], ['proof methods', 'proof induction contradiction'],
  ['bijection', 'bijective injective surjective'], ['combinatorics', 'counting binomial pigeonhole'],
  ['quantifiers', 'quantifier universal existential negation'],
];
const stop = new Set('the and for with from that this prove show find topic about would like questions question quiz recitation minutes student students sample information problem problems'.split(' '));
const words = (text: string) => [...new Set(text.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? [])].filter(word => !stop.has(word));
function expanded(topic: string) {
  let result = topic.toLowerCase();
  for (const [phrase, extra] of aliases) if (result.includes(phrase)) result += ` ${extra}`;
  return result;
}

/** Statements only: answer appendices, solutions, hints and private student text are excluded. */
export function teachingProblems(topic: string, limit = 6) {
  const terms = words(expanded(topic));
  if (!terms.length) return [];
  return textbookProblems.map(problem => {
    const unit = textbookUnits.find(item => item.id === problem.unitId);
    const section = unit?.sections.find(item => item.id === problem.sectionId);
    const heading = `${problem.title} ${unit?.title ?? ''} ${section?.title ?? ''}`.toLowerCase();
    const body = problem.body.toLowerCase();
    const score = terms.reduce((sum, term) => sum + (heading.includes(term) ? 7 : 0) + (body.includes(term) ? 3 : 0), 0);
    return { problem, score };
  }).filter(item => item.score >= 6 && item.problem.body.length >= 80)
    .sort((a, b) => b.score - a.score).slice(0, limit)
    .map(({ problem }) => ({
      id: problem.id, title: problem.title, number: problem.number,
      section: problem.sectionId, statement: problem.body,
    }));
}

export function teachingSources(topic: string, tag?: string) {
  const query = `${expanded(topic)} ${tag ? tag === 'proof-structure' ? 'proof writing' : 'mathematical induction' : ''}`;
  return searchTextbook(query, 8).map(source => ({
    id: source.id, title: source.title, section: source.section,
    markdown: (formattedFor(source.id)?.markdown ?? source.text).slice(0, 6500),
  }));
}

export const teachingAttribution = `${TEXTBOOK.author}, ${TEXTBOOK.title}, v${TEXTBOOK.version}. Course-source adaptations: CC BY-SA 4.0 (${TEXTBOOK.licenseUrl}); statements and presentation changed. Not endorsed by the author. Course slides retain their original authors' rights. AI-generated drafts require instructor review.`;
