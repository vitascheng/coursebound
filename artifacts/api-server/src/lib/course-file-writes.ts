import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db, courseFileManifests as manifests, courseFileResources as resources, courseFileVersions as versions, courseFilePages as pages, type FilePlacement } from '@workspace/db';
import type { CourseFileAction, CourseFileUpload, CourseFileRename, CourseFilePublish } from '@workspace/api-zod';
import { courseFileUploadLimit } from '@workspace/course-content';
import { CourseFileError, assertFileActor, assertRevision, ensureCourseFiles, courseFileManifest, resourceDto, versionDto, type FileActor } from './course-file-data';
import { courseStorage, storageConfigured } from './course-storage';
import { extractPdf } from './course-file-pdf';
import { activeFileLease, ownsFileLease, FILE_UPLOAD_TTL_MS, uploadWindowClosed } from './course-upload-policy';
import { startUploadLease, uploadLeaseLost } from './course-upload-lease';

export { FILE_LEASE_MS } from './course-upload-policy';

function normalizeCategory(value: string) {
  const category = value.replace(/\s+/g, ' ').trim();
  if (!category || category.length > 80) throw new CourseFileError(422, 'Choose a category or enter a category name of up to 80 characters.');
  return category;
}

export async function requestFileUpload(actor: FileActor, input: CourseFileUpload) {
  assertFileActor(actor, input.expectedAccountId); await ensureCourseFiles();
  if (!storageConfigured()) throw new CourseFileError(503, 'App Storage is not configured.');
  const limit = courseFileUploadLimit(input.contentType, input.resourceId);
  if (!limit || input.size > limit) throw new CourseFileError(422, 'Unsupported file format or file size. PDFs: 50 MB; videos: 500 MB; images: 20 MB; Word: 25 MB; text: 2 MB. The existing LaTeX recording accepts MP4 up to 2 GiB.');
  if (!input.title.trim() || !input.name.trim()) throw new CourseFileError(422, 'Enter a title and select a file.');
  const category = input.resourceId ? undefined : normalizeCategory(input.category ?? '');
  if (input.resourceId === 'textbook' && (input.contentType !== 'application/pdf' || input.description.trim().length < 10)) throw new CourseFileError(422, 'A textbook replacement must be a PDF. Include its author, edition and original source in the description.');
  const id = randomUUID(), resourceId = input.resourceId || `file-${randomUUID()}`;
  // Persist the exact signing deadline before asking storage for a ticket.
  const uploadExpiresAt = new Date(Date.now() + FILE_UPLOAD_TTL_MS);
  const version = await db.transaction(async tx => {
    let [r] = await tx.select().from(resources).where(eq(resources.id, resourceId)).for('update');
    if (input.resourceId) {
      if (!r || r.deletedAt) throw new CourseFileError(404, 'Restore this resource before uploading a replacement.');
      if (!input.expectedResourceRevision) throw new CourseFileError(400, 'Reload the resource before replacing it.');
      assertRevision(r.revision, input.expectedResourceRevision);
    } else {
      [r] = await tx.insert(resources).values({ id: resourceId, title: input.title.trim(), description: input.description.trim(),
        kind: 'attachment', category, createdBy: actor.id }).returning();
    }
    const [count] = await tx.select({ n: sql<number>`coalesce(max(${versions.number}), 0)::integer` }).from(versions).where(eq(versions.resourceId, resourceId));
    const [v] = await tx.insert(versions).values({ id, resourceId, number: count.n + 1, title: input.title.trim(), description: input.description.trim(), name: input.name.replace(/[\x00-\x1f\\/]/g, '_'),
      contentType: input.contentType, size: input.size, createdBy: actor.id, uploadExpiresAt }).returning();
    await tx.update(resources).set({ revision: r.revision + 1, updatedAt: new Date() }).where(eq(resources.id, resourceId));
    return v;
  });
  try { return { resourceId, version: await versionDto(version), uploadURL: await courseStorage.uploadURL(id, uploadExpiresAt) }; }
  catch {
    await db.update(versions).set({ status: 'failed', error: 'Storage could not issue an upload ticket. Please start a new upload.', revision: version.revision + 1 }).where(eq(versions.id, id));
    throw new CourseFileError(503, 'Storage is temporarily unavailable. Please start a new upload.');
  }
}
export async function completeFileUpload(actor: FileActor, id: string, input: CourseFileAction) {
  assertFileActor(actor, input.expectedAccountId);
  const lease = randomUUID();
  const v = await db.transaction(async tx => {
    const [row] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
    if (!row || row.builtin) throw new CourseFileError(404, 'This upload does not exist.');
    assertRevision(row.revision, input.expectedRevision);
    const [r] = await tx.select().from(resources).where(eq(resources.id, row.resourceId));
    if (!r || r.deletedAt) throw new CourseFileError(409, 'This resource was archived before the upload completed.');
    if (row.objectPath || !['pending_upload', 'failed'].includes(row.status)) throw new CourseFileError(409, 'This version has already been completed.');
    if (uploadWindowClosed(row, Date.now())) throw new CourseFileError(409, 'This upload ticket has expired. Start a new upload.');
    if (activeFileLease(row, Date.now())) throw new CourseFileError(409, 'This upload is already being verified.');
    const leasedAt = new Date();
    await tx.update(versions).set({ leaseId: lease, leasedAt, error: null }).where(eq(versions.id, id));
    return { ...row, leasedAt };
  });
  const verification = startUploadLease(id, v.resourceId, lease, v.leasedAt);
  try {
    const sealed = await verification.run(() => courseStorage.seal(id, actor.id, v.size, v.contentType, verification.signal));
    const isPdf = v.contentType === 'application/pdf';
    const extracted = sealed.pdf ? await verification.run(() => extractPdf(sealed.pdf!, verification.signal)) : sealed.text !== null ? [sealed.text] : [];
    // No heartbeat can race the terminal write. The locked transaction below
    // still checks the durable deadline, including after any lock wait.
    verification.stop();
    verification.assertActive();
    const result = await db.transaction(async tx => {
      await tx.select().from(manifests).where(eq(manifests.id, 'course')).for('update');
      const [r] = await tx.select().from(resources).where(eq(resources.id, v.resourceId)).for('update');
      const [current] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
      // A paused worker must not publish bytes that maintenance could already
      // have collected, even if maintenance itself crashed before committing.
      if (!r || r.deletedAt || !current || current.objectPath ||
          !['pending_upload', 'failed'].includes(current.status) || !ownsFileLease(current, lease, Date.now())) throw uploadLeaseLost();
      if (extracted.length) {
        await tx.delete(pages).where(eq(pages.versionId, id));
        for (let i = 0; i < extracted.length; i += 40) await tx.insert(pages).values(extracted.slice(i, i + 40).map((rawText, j) => {
          const preview = rawText.slice(0, 60000);
          const fence = '`'.repeat(Math.max(3, ...[...preview.matchAll(/`+/g)].map(m => m[0].length + 1)));
          return { id: `cf-${id}-p${i + j + 1}`, versionId: id, page: i + j + 1, rawText,
            ...(!isPdf ? { status: 'ready', markdown: `${fence}text\n${preview}\n${fence}`, checks: rawText.length > preview.length ? ['This is a preview of the first 60,000 characters. Download the original for the complete file.'] : [] } : {}) };
        }));
      }
      const [row] = await tx.update(versions).set({ objectPath: sealed.objectPath, generation: sealed.generation, sha256: sealed.sha256,
        pageCount: extracted.length, status: isPdf ? 'uploaded' : 'ready', revision: current.revision + 1, leaseId: null, leasedAt: null, error: null }).where(eq(versions.id, id)).returning();
      return row;
    });
    return versionDto(result, true);
  } catch (error) {
    verification.stop();
    const message = error instanceof CourseFileError ? error.message : 'The uploaded file could not be verified. Check the file and try a new upload.';
    await db.update(versions).set({ status: 'failed', error: message, leaseId: null, leasedAt: null, revision: sql`${versions.revision} + 1` }).where(and(eq(versions.id, id), eq(versions.leaseId, lease)));
    throw error instanceof CourseFileError ? error : new CourseFileError(422, message);
  } finally { verification.stop(); }
  // Never delete a sealed result based solely on a failed COMMIT response:
  // PostgreSQL may have committed before the connection failed. Maintenance
  // waits out the ticket/lease and rechecks every durable binding instead.
}
export async function renameFile(actor: FileActor, id: string, input: CourseFileRename) {
  assertFileActor(actor, input.expectedAccountId); await ensureCourseFiles();
  if (!input.title.trim()) throw new CourseFileError(422, 'A file title cannot be empty.');
  const category = input.category === undefined ? undefined : normalizeCategory(input.category);
  await db.transaction(async tx => {
    await tx.select().from(manifests).where(eq(manifests.id, 'course')).for('update');
    const [r] = await tx.select().from(resources).where(eq(resources.id, id)).for('update');
    if (!r) throw new CourseFileError(404, 'This resource does not exist.');
    assertRevision(r.revision, input.expectedRevision);
    await tx.update(resources).set({ title: input.title.trim(), description: input.description.trim(), ...(category === undefined ? {} : { category }), revision: r.revision + 1, updatedAt: new Date() }).where(eq(resources.id, id));
    await tx.update(manifests).set({ revision: sql`${manifests.revision} + 1`, updatedBy: actor.id, updatedAt: new Date() }).where(eq(manifests.id, 'course'));
  });
  const [r] = await db.select().from(resources).where(eq(resources.id, id));
  return resourceDto(r, await db.select().from(versions).where(eq(versions.resourceId, id)), true);
}
export async function deleteFile(actor: FileActor, id: string, input: CourseFileAction) {
  assertFileActor(actor, input.expectedAccountId); await ensureCourseFiles();
  await db.transaction(async tx => {
    const [m] = await tx.select().from(manifests).where(eq(manifests.id, 'course')).for('update');
    const [r] = await tx.select().from(resources).where(eq(resources.id, id)).for('update');
    if (!r || r.deletedAt) throw new CourseFileError(404, 'This resource is already archived.');
    assertRevision(r.revision, input.expectedRevision);
    await tx.update(resources).set({ deletedAt: new Date(), revision: r.revision + 1, updatedAt: new Date() }).where(eq(resources.id, id));
    await tx.update(versions).set({ status: 'archived', revision: sql`${versions.revision} + 1`, leaseId: null, leasedAt: null }).where(and(eq(versions.resourceId, id), eq(versions.status, 'published')));
    await tx.update(manifests).set({ revision: m.revision + 1, layout: m.layout.filter(p => p.id !== id), updatedBy: actor.id, updatedAt: new Date() }).where(eq(manifests.id, 'course'));
  });
  return courseFileManifest(true);
}
export async function publishFileLayout(actor: FileActor, input: CourseFileAction & { layout: FilePlacement[] }) {
  assertFileActor(actor, input.expectedAccountId); await ensureCourseFiles();
  await db.transaction(async tx => {
    const [m] = await tx.select().from(manifests).where(eq(manifests.id, 'course')).for('update');
    assertRevision(m.revision, input.expectedRevision);
    const published = await tx.select({ id: resources.id }).from(resources).innerJoin(versions, eq(resources.activeVersionId, versions.id)).where(and(sql`${resources.deletedAt} is null`, sql`${versions.publishedAt} is not null`));
    const ids = input.layout.map(p => p.id);
    if (new Set(ids).size !== ids.length || published.length !== ids.length || published.some(r => !ids.includes(r.id))) throw new CourseFileError(409, 'The published file list changed. Reload it before publishing the layout.');
    await tx.update(manifests).set({ layout: input.layout, revision: m.revision + 1, updatedBy: actor.id, updatedAt: new Date() }).where(eq(manifests.id, 'course'));
  });
  return courseFileManifest(true);
}
export async function publishFileVersion(actor: FileActor, id: string, input: CourseFilePublish) {
  assertFileActor(actor, input.expectedAccountId); await ensureCourseFiles();
  await db.transaction(async tx => {
    const [m] = await tx.select().from(manifests).where(eq(manifests.id, 'course')).for('update');
    assertRevision(m.revision, input.expectedManifestRevision);
    const [initial] = await tx.select().from(versions).where(eq(versions.id, id));
    if (!initial) throw new CourseFileError(404, 'This file version does not exist.');
    const [r] = await tx.select().from(resources).where(eq(resources.id, initial.resourceId)).for('update');
    const [v] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
    assertRevision(v.revision, input.expectedRevision);
    if (!['ready', 'archived', 'published'].includes(v.status) || (!v.builtin && !v.objectPath)) throw new CourseFileError(422, 'Finish verifying and preparing this version before publishing.');
    if (v.contentType === 'application/pdf') {
      const count = await tx.select({ status: pages.status }).from(pages).where(eq(pages.versionId, id));
      if (!v.reviewedAt || !v.directory || count.length !== v.pageCount || count.some(p => p.status !== 'ready')) throw new CourseFileError(422, 'Every page, the new directory and source-specific exercise links must be rebuilt and verified before activation.');
    }
    if (r.activeVersionId && r.activeVersionId !== id) await tx.update(versions).set({ status: 'archived', revision: sql`${versions.revision} + 1` }).where(eq(versions.id, r.activeVersionId));
    await tx.update(versions).set({ status: 'published', publishedAt: v.publishedAt ?? new Date(), revision: v.revision + 1 }).where(eq(versions.id, id));
    await tx.update(resources).set({ activeVersionId: id, title: v.title || r.title, description: v.description, deletedAt: null, revision: r.revision + 1, updatedAt: new Date() }).where(eq(resources.id, r.id));
    const layout = m.layout.some(p => p.id === r.id) ? m.layout : [...m.layout, { id: r.id, location: 'handout' as const }];
    await tx.update(manifests).set({ revision: m.revision + 1, layout, updatedBy: actor.id, updatedAt: new Date() }).where(eq(manifests.id, 'course'));
  });
  return courseFileManifest(true);
}
