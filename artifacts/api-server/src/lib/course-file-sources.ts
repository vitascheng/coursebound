import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, courseFilePages as pages, courseFileVersions as versions, courseFileResources as resources } from '@workspace/db';
import { searchTextbook, problemById } from '@workspace/course-content';
import { course } from './course';
import { ensureCourseFiles, readFileSource, readFileProblem, readableVersion, type FileActor } from './course-file-data';

type KnowledgeSource = { id: string; title: string; section: string; body: string; definitions: unknown[] };
const STOP = new Set('the and for with from this that have what why how does explain please would could should about which when where there their they into your then than help know want question proof'.split(' '));
const legacySource = (p: ReturnType<typeof searchTextbook>[number]): KnowledgeSource => ({ id: p.id, title: p.title, section: p.section, body: p.text, definitions: [] });
async function rankedPages(ids: string[], query: string, limit: number) {
  if (!ids.length) return [];
  const terms = [...new Set((query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter(s => !STOP.has(s)))].slice(0, 20);
  const rank = terms.length ? sql<number>`ts_rank_cd(to_tsvector('english', ${pages.rawText}), to_tsquery('english', ${terms.join(' | ')}))` : sql<number>`0`;
  return db.select({ page: pages, version: versions }).from(pages).innerJoin(versions, eq(versions.id, pages.versionId))
    .where(and(inArray(pages.versionId, ids), eq(pages.status, 'ready'), eq(pages.tutorEligible, true)))
    .orderBy(desc(rank), asc(pages.page)).limit(limit * 3);
}
function asSource(row: Awaited<ReturnType<typeof rankedPages>>[number]): KnowledgeSource {
  return { id: row.page.id, title: `${row.version.title} · file version ${row.version.number}`, section: `PDF page ${row.page.page}`,
    body: row.page.markdown?.slice(0, 14000) ?? '', definitions: [] };
}
export async function courseKnowledgeSources(query: string, actor?: FileActor | null) {
  if (!actor) return [...course.materials.slice(0, 4).map(legacySource), ...searchTextbook(query).map(legacySource)];
  await ensureCourseFiles();
  const current = await db.select({ resource: resources, version: versions }).from(resources).innerJoin(versions, eq(resources.activeVersionId, versions.id))
    .where(and(sql`${resources.deletedAt} is null`, sql`${versions.publishedAt} is not null`));
  const originalIds = new Set(current.filter(r => r.version.builtin).map(r => r.resource.id));
  const sources: KnowledgeSource[] = [
    ...course.materials.slice(0, 4).filter(m => originalIds.has(m.id)).map(legacySource),
    ...searchTextbook(query).filter(p => p.id.startsWith('tb-') ? originalIds.has('textbook') : p.id.startsWith('s') ? originalIds.has('slides') : originalIds.has(p.id)).map(legacySource),
  ];
  const pdfs = current.filter(r => !r.version.builtin && r.version.contentType === 'application/pdf' && r.version.reviewedAt);
  const rows = await rankedPages(pdfs.map(r => r.version.id), query, 5);
  sources.push(...rows.filter(r => !r.version.directory?.excludedTutorPages.includes(r.page.page)).slice(0, 5).map(asSource));
  // An explicit historical citation resolves its own immutable edition, never the active one.
  for (const id of [...new Set(query.match(/cf-[0-9a-f-]{36}-p[1-9]\d*/gi) ?? [])].slice(0, 3)) {
    try {
      const p = await readFileSource(actor, id);
      if (p.ready && p.tutorEligible && !sources.some(s => s.id === p.id)) sources.unshift({ id: p.id, title: p.title, section: `PDF page ${p.page}`, body: p.markdown.slice(0, 14000), definitions: [] });
    } catch { /* Missing, private or withdrawn sources are never substituted. */ }
  }
  const originalCitation = query.match(/\btb-p\d+\b/gi)?.slice(0, 3) ?? [];
  if (originalCitation.length && !originalIds.has('textbook')) sources.push(...searchTextbook(originalCitation.join(' ')).filter(p => originalCitation.includes(p.id)).map(legacySource));
  return sources;
}
export async function hasCourseProblem(actor: FileActor | null, id: string) {
  if (problemById(id)) return true;
  if (!actor || !id.startsWith('cfex-')) return false;
  try { await readFileProblem(actor, id); return true; } catch { return false; }
}
export async function boundFileProblem(actor: FileActor, id: string, query: string) {
  const problem = await readFileProblem(actor, id);
  const { version } = await readableVersion(problem.versionId, actor);
  const rows = await rankedPages([version.id], `${query} ${problem.question}`, 3);
  const readings = rows.filter(r => !version.directory?.excludedTutorPages.includes(r.page.page)).slice(0, 3).map(asSource);
  return { exercise: problem.label, question: problem.question, versionId: version.id, title: version.title, description: version.description,
    sourceIds: [...new Set([problem.sourceId, ...readings.map(r => r.id)])], definitions: readings, referenceSolution: null, solutionRevealed: false };
}
