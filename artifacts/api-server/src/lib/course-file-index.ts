import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, courseFileVersions as versions, courseFileResources as resources, courseFilePages as pages, type FileDirectory } from '@workspace/db';
import { batchProcess, isRateLimitError } from '@workspace/integrations-anthropic-ai/batch';
import type { CourseFileAction, CourseFileIndexReview } from '@workspace/api-zod';
import { CourseFileError, assertFileActor, assertRevision, versionDto, type FileActor } from './course-file-data';
import { FILE_LEASE_MS } from './course-file-writes';
import { formatCoursePage } from './course-file-pdf';

export function validateFileDirectory(directory: FileDirectory, pageCount: number) {
  let next = 1;
  if (!pageCount || !directory.sections.length) throw new CourseFileError(422, 'The directory must cover every source page.');
  for (const s of directory.sections) {
    if (!s.title.trim() || s.startPage !== next || s.endPage < s.startPage || s.endPage > pageCount) throw new CourseFileError(422, 'Directory sections must cover all pages in order, without gaps or overlaps.');
    next = s.endPage + 1;
  }
  if (next !== pageCount + 1) throw new CourseFileError(422, 'The directory must include the last source page.');
  if (directory.problems.some(p => !p.label.trim() || !p.question.trim() || p.page < 1 || p.page > pageCount || !Number.isInteger(p.page))) throw new CourseFileError(422, 'Every exercise must have its own statement and a page in this version.');
  if (new Set(directory.excludedTutorPages).size !== directory.excludedTutorPages.length || directory.excludedTutorPages.some(p => !Number.isInteger(p) || p < 1 || p > pageCount)) throw new CourseFileError(422, 'Tutor exclusions must reference unique pages in this version.');
}
export async function indexFileVersion(actor: FileActor, id: string, input: CourseFileAction) {
  assertFileActor(actor, input.expectedAccountId);
  const lease = randomUUID();
  await db.transaction(async tx => {
    const [v] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
    if (!v || v.builtin || v.contentType !== 'application/pdf' || !v.objectPath) throw new CourseFileError(404, 'This is not an uploaded PDF version.');
    assertRevision(v.revision, input.expectedRevision);
    const [r] = await tx.select().from(resources).where(eq(resources.id, v.resourceId));
    if (!r || r.deletedAt) throw new CourseFileError(409, 'Restore the resource before preparing it.');
    if (v.publishedAt || !['uploaded', 'indexing', 'needs_review', 'failed'].includes(v.status)) throw new CourseFileError(409, 'Published or verified versions are immutable. Upload another version instead.');
    if (v.leaseId && v.leasedAt && Date.now() - v.leasedAt.getTime() < FILE_LEASE_MS) throw new CourseFileError(409, 'A preparation batch is still running. Its completed pages are saved; retry after it finishes.');
    await tx.update(versions).set({ leaseId: lease, leasedAt: new Date(), status: 'indexing', error: null }).where(eq(versions.id, id));
  });
  const todo = await db.select().from(pages).where(and(eq(pages.versionId, id), sql`${pages.status} <> 'ready'`)).orderBy(asc(pages.page)).limit(4);
  try {
    await batchProcess(todo, async p => {
      let prepared: Awaited<ReturnType<typeof formatCoursePage>> | null = null;
      try { prepared = await formatCoursePage(p.rawText, p.page); } catch (error) {
        if (isRateLimitError(error)) throw error;
        // Persist a retryable page failure, not partial invented math.
      }
      await db.transaction(async tx => {
        const [v] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
        if (v.leaseId !== lease) return;
        const [r] = await tx.select().from(resources).where(eq(resources.id, v.resourceId));
        if (r.deletedAt) return;
        await tx.update(pages).set(prepared ? { ...prepared, status: 'ready' } : { status: 'failed', checks: ['This page could not be prepared reliably. Resume preparation to retry; verify it against the original PDF.'] }).where(eq(pages.id, p.id));
      });
    }, { concurrency: 2, retries: 2 });
  } finally {
    await db.transaction(async tx => {
      const [v] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
      if (v.leaseId !== lease) return;
      const counts = await tx.select({ status: pages.status }).from(pages).where(eq(pages.versionId, id));
      const failures = counts.filter(p => p.status === 'failed').length;
      await tx.update(versions).set({ status: failures ? 'failed' : counts.every(p => p.status === 'ready') ? 'needs_review' : 'uploaded',
        leaseId: null, leasedAt: null, revision: v.revision + 1, error: failures ? `${failures} page(s) need another preparation attempt. Completed pages were saved.` : null }).where(eq(versions.id, id));
    });
  }
  const [v] = await db.select().from(versions).where(eq(versions.id, id));
  return versionDto(v, true);
}
export async function reviewFileVersion(actor: FileActor, id: string, input: CourseFileIndexReview) {
  assertFileActor(actor, input.expectedAccountId);
  if (!input.verifiedAgainstOriginal || !input.noLegacySolutionReuse) throw new CourseFileError(422, 'Verify the new source and confirm that no older textbook solutions are attached.');
  await db.transaction(async tx => {
    const [v] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
    if (!v || v.builtin) throw new CourseFileError(404, 'This PDF version does not exist.');
    assertRevision(v.revision, input.expectedRevision);
    const [r] = await tx.select().from(resources).where(eq(resources.id, v.resourceId));
    if (r.deletedAt || v.publishedAt || !['needs_review', 'ready'].includes(v.status)) throw new CourseFileError(409, 'This version cannot be edited. Finish preparation or upload a new version.');
    const rows = await tx.select({ status: pages.status }).from(pages).where(eq(pages.versionId, id));
    if (rows.length !== v.pageCount || rows.some(p => p.status !== 'ready')) throw new CourseFileError(422, 'Prepare every source page before reviewing the new index.');
    const directory: FileDirectory = { sections: input.sections, problems: input.problems, excludedTutorPages: input.excludedTutorPages };
    validateFileDirectory(directory, v.pageCount);
    // Before review this flag is only the formatter's conservative suggestion.
    // Explicit faculty verification makes the reviewed exclusion list authoritative.
    await tx.update(pages).set({ tutorEligible: true }).where(eq(pages.versionId, id));
    if (directory.excludedTutorPages.length) await tx.update(pages).set({ tutorEligible: false }).where(and(eq(pages.versionId, id), inArray(pages.page, directory.excludedTutorPages)));
    // IDs are derived only from this version and these pages. There is no solution field,
    // external problem ID, legacy bank lookup, or mutable cross-edition association.
    await tx.update(versions).set({ directory, status: 'ready', reviewedAt: new Date(), reviewedBy: actor.id, revision: v.revision + 1, error: null }).where(eq(versions.id, id));
  });
  const [v] = await db.select().from(versions).where(eq(versions.id, id));
  return versionDto(v, true);
}
