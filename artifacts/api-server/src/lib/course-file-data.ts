import { createHash } from 'node:crypto';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db, courseFileResources as resources, courseFileVersions as versions, courseFilePages as pages, courseFileManifests as manifests, type CourseFileVersionRow, type CourseFileResourceRow, type FileDirectory } from '@workspace/db';
import { builtInMaterialCatalogue, supplementaryVideoForVersion } from '@workspace/course-content';
import type { CourseFileManifest, CourseFileResource, CourseFileVersion, CourseFilePage, CourseFileProblem } from '@workspace/api-zod';
import { storageConfigured } from './course-storage';

export type FileActor = { id: string; role: string };
export class CourseFileError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function assertFileActor(actor: FileActor, expected: string) {
  if (actor.role !== 'instructor') throw new CourseFileError(403, 'Only an instructor can change classroom files.');
  if (actor.id !== expected) throw new CourseFileError(409, 'Your signed-in account changed. Reload before making this change.');
}
export function assertRevision(actual: number, expected: number) {
  if (actual !== expected) throw new CourseFileError(409, 'This file or classroom layout changed elsewhere. Reload it and confirm your change again.');
}
export function builtinVersionId(id: string) {
  const h = createHash('sha256').update(`coursebound-original:${id}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
let seedPromise: Promise<void> | undefined;
export function ensureCourseFiles() {
  return seedPromise ??= seedCatalogue().catch(e => { seedPromise = undefined; throw e; });
}
async function seedCatalogue() {
  const catalogue = builtInMaterialCatalogue();
  await db.transaction(async tx => {
    await tx.insert(manifests).values({ id: 'course', layout: catalogue.map(r => ({ id: r.id, location: r.id === 'textbook' || r.id === 'slides' ? 'home' as const : 'handout' as const })) }).onConflictDoNothing();
    await tx.select().from(manifests).where(eq(manifests.id, 'course')).for('update');
    await tx.insert(resources).values(catalogue.map(r => ({ id: r.id, title: r.title, description: r.description, kind: r.id === 'textbook' || r.id === 'slides' ? r.id : r.kind, builtin: true, activeVersionId: builtinVersionId(r.id) }))).onConflictDoNothing();
    await tx.insert(versions).values(catalogue.map(r => ({ id: builtinVersionId(r.id), resourceId: r.id, number: 1, title: r.title, description: r.description, name: r.title, contentType: 'application/x-coursebound-builtin', size: 0, builtin: true, status: 'published', publishedAt: new Date(), reviewedAt: new Date() }))).onConflictDoNothing();
  });
}
export function versionHref(v: Pick<CourseFileVersionRow, 'id' | 'resourceId' | 'builtin'>) {
  if (v.builtin && v.resourceId === 'textbook') return '/materials?collection=textbook&edition=original';
  return v.builtin ? builtInMaterialCatalogue().find(r => r.id === v.resourceId)?.href ?? '/materials' : `/materials?file=${v.id}&page=1`;
}
export function problemId(version: string, index: number) { return `cfex-${version}-${index + 1}`; }
export function sourceId(version: string, page: number) { return `cf-${version}-p${page}`; }
export function directoryProblems(v: CourseFileVersionRow): CourseFileProblem[] {
  return (v.directory?.problems ?? []).map((p, i) => ({ ...p, id: problemId(v.id, i), versionId: v.id, sourceId: sourceId(v.id, p.page) }));
}
export async function versionDto(v: CourseFileVersionRow, detail = false): Promise<CourseFileVersion> {
  const frozen = v.publishedAt !== null && v.reviewedAt !== null;
  const counts = v.builtin || frozen ? [] : await db.select({ status: pages.status }).from(pages).where(eq(pages.versionId, v.id));
  const result: CourseFileVersion = {
    id: v.id, resourceId: v.resourceId, number: v.number, title: v.title, description: v.description,
    editSourceVersionId: v.editSourceVersionId ?? null,
    name: v.name, contentType: v.contentType, size: v.size, builtin: v.builtin, status: v.status as CourseFileVersion['status'],
    revision: v.revision, pageCount: v.pageCount, formattedPages: frozen ? v.pageCount : counts.filter(p => p.status === 'ready').length,
    failedPages: counts.filter(p => p.status === 'failed').length, publishedAt: v.publishedAt?.toISOString() ?? null,
    reviewedAt: v.reviewedAt?.toISOString() ?? null, createdAt: v.createdAt.toISOString(), error: v.error,
    viewHref: versionHref(v), contentUrl: v.objectPath ? `/api/course-files/versions/${v.id}/content` : null,
    downloadUrl: v.objectPath ? `/api/course-files/versions/${v.id}/download` : null, sha256: v.sha256,
  };
  if (detail && !v.builtin) {
    result.index = v.directory ?? await proposeDirectory(v);
    result.problems = directoryProblems(v);
  }
  return result;
}
export async function proposeDirectory(v: CourseFileVersionRow): Promise<FileDirectory> {
  const rows = await db.select({ page: pages.page, headings: pages.headings, exercises: pages.exercises, tutorEligible: pages.tutorEligible }).from(pages).where(eq(pages.versionId, v.id)).orderBy(asc(pages.page));
  const sections: FileDirectory['sections'] = [];
  for (const p of rows) {
    const title = p.headings[0];
    if (title || !sections.length) {
      const previous = sections.at(-1); if (previous) previous.endPage = p.page - 1;
      sections.push({ title: title || v.title || v.name, startPage: p.page, endPage: v.pageCount });
    }
  }
  return { sections, problems: rows.flatMap(p => p.exercises.map(e => ({ ...e, page: p.page }))), excludedTutorPages: rows.filter(p => !p.tutorEligible).map(p => p.page) };
}
export async function resourceDto(r: CourseFileResourceRow, rows: CourseFileVersionRow[], instructor = false): Promise<CourseFileResource> {
  const visible = rows.filter(v => v.resourceId === r.id && (instructor || v.publishedAt !== null)).sort((a, b) => b.number - a.number);
  const active = visible.find(v => v.id === r.activeVersionId);
  const video = active && !active.builtin && supplementaryVideoForVersion(r.id, active.contentType);
  const viewHref = video ? `/materials?collection=notes&topic=${video.topicId}&video=${video.id}` : active ? versionHref(active) : '/materials';
  return { id: r.id, title: r.title, description: r.description, kind: r.kind, category: r.category, builtin: r.builtin, revision: r.revision, deleted: r.deletedAt !== null,
    activeVersionId: r.activeVersionId, viewHref, versions: await Promise.all(visible.map(v => versionDto(v))) };
}
export async function courseFileManifest(instructor = false): Promise<CourseFileManifest & { storageConfigured: boolean }> {
  await ensureCourseFiles();
  const [manifest] = await db.select().from(manifests).where(eq(manifests.id, 'course'));
  const rr = await db.select().from(resources).orderBy(asc(resources.updatedAt));
  const vv = await db.select().from(versions);
  const available = instructor ? rr : rr.filter(r => !r.deletedAt && vv.some(v => v.id === r.activeVersionId && v.publishedAt));
  const ordered = manifest.layout.filter(p => available.some(r => r.id === p.id && !r.deletedAt && vv.some(v => v.id === r.activeVersionId && v.publishedAt)));
  for (const r of available) if (!r.deletedAt && vv.some(v => v.id === r.activeVersionId && v.publishedAt) && !ordered.some(p => p.id === r.id)) ordered.push({ id: r.id, location: 'handout' });
  return { revision: manifest.revision, layout: ordered, resources: await Promise.all(available.map(r => resourceDto(r, vv, instructor))),
    activeTextbookVersionId: available.find(r => r.id === 'textbook' && !r.deletedAt)?.activeVersionId ?? null, storageConfigured: storageConfigured() };
}
export async function readableVersion(id: string, actor: FileActor) {
  const [v] = await db.select().from(versions).where(eq(versions.id, id));
  const [r] = v ? await db.select().from(resources).where(eq(resources.id, v.resourceId)) : [];
  if (!v || !r || (actor.role !== 'instructor' && (!v.publishedAt || r.deletedAt))) throw new CourseFileError(404, 'This course file is not available to your account.');
  return { version: v, resource: r };
}
export async function readFilePage(actor: FileActor, id: string, page: number): Promise<CourseFilePage> {
  const { version: v, resource: r } = await readableVersion(id, actor);
  const [row] = await db.select().from(pages).where(and(eq(pages.versionId, id), eq(pages.page, page)));
  if (!row) throw new CourseFileError(404, 'This page is not available in this file version.');
  return { id: row.id, versionId: id, resourceId: r.id, title: v.title || r.title, page, pageCount: v.pageCount,
    versionRevision: v.revision, markdown: row.markdown ?? '', checks: row.checks, ready: row.status === 'ready', tutorEligible: !!v.reviewedAt && !v.directory?.excludedTutorPages.includes(page) && row.tutorEligible };
}
export async function readFileSource(actor: FileActor, id: string) {
  const match = /^cf-([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})-p([1-9]\d*)$/i.exec(id);
  if (!match) throw new CourseFileError(404, 'This versioned citation does not exist.');
  return readFilePage(actor, match[1], Number(match[2]));
}
export async function readFileProblem(actor: FileActor, id: string): Promise<CourseFileProblem> {
  const match = /^cfex-([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})-([1-9]\d*)$/i.exec(id);
  if (!match) throw new CourseFileError(404, 'This versioned exercise does not exist.');
  const { version } = await readableVersion(match[1], actor);
  const problem = directoryProblems(version).find(p => p.id === id);
  if (!problem || !version.reviewedAt) throw new CourseFileError(404, 'This exercise has not been verified for this edition.');
  return problem;
}
export async function activeTextbook() {
  await ensureCourseFiles();
  const [r] = await db.select().from(resources).where(and(eq(resources.id, 'textbook'), isNull(resources.deletedAt)));
  if (!r?.activeVersionId) return null;
  const [v] = await db.select().from(versions).where(eq(versions.id, r.activeVersionId));
  return v?.publishedAt ? v : null;
}
