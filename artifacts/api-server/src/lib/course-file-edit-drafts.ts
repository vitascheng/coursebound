import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import {
  db, courseFileManifests as manifests, courseFileResources as resources,
  courseFileVersions as versions, courseFilePages as pages, usersTable as users,
} from '@workspace/db';
import type { CourseFileEditDraft } from '@workspace/api-zod';
import { assertFileActor, assertRevision, CourseFileError, ensureCourseFiles, sourceId, versionDto, type FileActor } from './course-file-data';

/** Fork the prepared representation, not the sealed PDF. Live citations stay immutable. */
export async function createFileEditDraft(actor: FileActor, id: string, input: CourseFileEditDraft) {
  assertFileActor(actor, input.expectedAccountId);
  await ensureCourseFiles();
  const result = await db.transaction(async tx => {
    // Match publication/removal lock order, and serialize version-number allocation
    // with uploads. A retry can resume a draft, never overwrite its saved edits.
    await tx.select().from(manifests).where(eq(manifests.id, 'course')).for('update');
    const [initial] = await tx.select().from(versions).where(eq(versions.id, id));
    if (!initial || initial.builtin || initial.contentType !== 'application/pdf') throw new CourseFileError(404, 'This uploaded PDF version does not exist.');
    const [r] = await tx.select().from(resources).where(eq(resources.id, initial.resourceId)).for('update');
    const [v] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
    if (!r || r.deletedAt || !v) throw new CourseFileError(409, 'This resource is no longer available. Reload Files before editing.');
    assertRevision(v.revision, input.expectedRevision);
    if (r.activeVersionId !== id || v.status !== 'published' || !v.publishedAt || !v.objectPath || !v.generation || v.leaseId) {
      throw new CourseFileError(409, 'The live version changed. Reload Files and choose Edit content on the current version.');
    }
    const [user] = await tx.select({ role: users.role, mustChangePassword: users.mustChangePassword }).from(users).where(eq(users.id, actor.id)).for('share');
    if (!user || user.role !== 'instructor' || user.mustChangePassword) throw new CourseFileError(403, 'Instructor access is no longer available.');
    const [existing] = await tx.select().from(versions).where(and(
      eq(versions.resourceId, r.id), eq(versions.editSourceVersionId, id), isNull(versions.publishedAt),
    )).orderBy(desc(versions.number)).limit(1);
    // Same-snapshot retries after a lost response or double click resume safely.
    // Resource metadata is only copied when a NEW draft is created.
    if (existing && ['needs_review', 'ready'].includes(existing.status) && !existing.leaseId) {
      return { version: existing, reused: true };
    }
    assertRevision(r.revision, input.expectedResourceRevision);
    const rows = await tx.select().from(pages).where(eq(pages.versionId, id)).orderBy(asc(pages.page));
    if (!v.directory || !v.pageCount || rows.length !== v.pageCount || rows.some((p, i) => p.page !== i + 1 || p.status !== 'ready' || p.markdown === null)) {
      throw new CourseFileError(409, 'The published PDF does not have complete editable pages. Reload its status before trying again.');
    }
    const [count] = await tx.select({ n: sql<number>`coalesce(max(${versions.number}), 0)::integer` }).from(versions).where(eq(versions.resourceId, r.id));
    const draftId = randomUUID();
    const [draft] = await tx.insert(versions).values({
      id: draftId, resourceId: r.id, number: count.n + 1, title: r.title, description: r.description,
      name: v.name, contentType: v.contentType, size: v.size, objectPath: v.objectPath, generation: v.generation, sha256: v.sha256,
      pageCount: v.pageCount, directory: v.directory, status: 'needs_review', editSourceVersionId: v.id, createdBy: actor.id,
      // Defaults intentionally clear leases, upload tickets, publication and review.
    }).returning();
    for (let offset = 0; offset < rows.length; offset += 40) {
      await tx.insert(pages).values(rows.slice(offset, offset + 40).map(p => ({
        ...p, id: sourceId(draftId, p.page), versionId: draftId, tutorEligible: false,
      })));
    }
    await tx.update(resources).set({ revision: r.revision + 1, updatedAt: new Date() }).where(eq(resources.id, r.id));
    return { version: draft, reused: false };
  });
  return { version: await versionDto(result.version, true), reused: result.reused };
}
