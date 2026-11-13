import { eq } from 'drizzle-orm';
import { db, courseFileManifests as manifests, courseFileResources as resources, courseFileVersions as versions } from '@workspace/db';
import type { HandoutDocument, HandoutEditor, HandoutEdit, HandoutAction } from '@workspace/api-zod';
import { assertFileActor, assertRevision, CourseFileError, courseFileManifest, ensureCourseFiles, type FileActor } from './course-file-data';

/** A fresh default preserves the library's collection-first organization until faculty customize it. */
async function defaultDocument(): Promise<HandoutDocument> {
  const manifest = await courseFileManifest();
  const nodes: HandoutDocument['nodes'] = [{ id: 'course-materials', parentId: null, type: 'section', title: 'Course materials', body: '' }];
  const parentId = 'course-materials';
  for (const id of ['textbook', 'slides']) {
    const r = manifest.resources.find(r => r.id === id);
    if (r) nodes.push({ id: `file-${id}`, parentId, type: 'file', title: r.title, body: r.description, resourceId: id });
  }
  if (manifest.resources.some(r => r.id !== 'textbook' && r.id !== 'slides')) {
    nodes.push({ id: 'supplementary-materials', parentId, type: 'collection', title: 'Supplementary materials', body: '', collection: 'notes' });
  }
  const textbook = manifest.resources.find(r => r.id === 'textbook');
  if (textbook) {
    nodes.push({ id: 'additional-problems', parentId, type: 'collection', title: 'Additional Problem Set', body: 'Companion to the original Newstead textbook', collection: 'problems' });
    if (textbook.versions.find(v => v.id === textbook.activeVersionId)?.builtin === false) {
      nodes.push({ id: 'original-newstead', parentId, type: 'collection', title: 'Original Newstead textbook', body: 'Original-edition citation archive', collection: 'original-textbook' });
    }
  }
  return { title: 'Handout', description: '', nodes };
}

/** Flat ordered nodes have a strict two-level container hierarchy; no cycles or executable links. */
export function validateHandout(document: HandoutDocument) {
  if (!document.title.trim()) throw new CourseFileError(422, 'Give the Handout a title.');
  const byId = new Map(document.nodes.map(n => [n.id, n]));
  if (byId.size !== document.nodes.length) throw new CourseFileError(422, 'Each Handout item needs a unique ID.');
  for (const node of document.nodes) {
    if (!node.title.trim()) throw new CourseFileError(422, 'Every section, chapter and item needs a title.');
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    const validParent = node.type === 'section' ? node.parentId === null
      : node.type === 'chapter' ? parent?.type === 'section'
      : parent?.type === 'section' || parent?.type === 'chapter';
    if (!validParent) throw new CourseFileError(422, 'Sections belong at the top level, chapters inside sections, and content inside either.');
    if (node.type === 'file' && !node.resourceId) throw new CourseFileError(422, `Choose a file for "${node.title}".`);
    if (node.type === 'collection' && !node.collection) throw new CourseFileError(422, `Choose a collection for "${node.title}".`);
    if (node.type !== 'file' && node.resourceId || node.type !== 'collection' && node.collection) throw new CourseFileError(422, 'An item has fields belonging to a different content type.');
  }
}

export async function getHandout(instructor = false): Promise<HandoutEditor> {
  await ensureCourseFiles();
  const [m] = await db.select().from(manifests).where(eq(manifests.id, 'course'));
  const original = m.handoutPublished ?? await defaultDocument();
  // Removed or hidden resources must not leave clickable dead links in the public document.
  const manifest = await courseFileManifest();
  const live = new Set(manifest.resources.map(r => r.id));
  const document = { ...original, nodes: original.nodes.filter(n => n.type !== 'file' || live.has(n.resourceId!)) };
  const draft = m.handoutDraft ?? original;
  return { document, publishedAt: m.handoutPublishedAt?.toISOString() ?? null,
    revision: m.handoutRevision, draft: instructor ? draft : document,
    hasUnpublishedChanges: instructor && !!m.handoutDraft && JSON.stringify(m.handoutDraft) !== JSON.stringify(original) };
}

export async function writeHandout(actor: FileActor, input: HandoutEdit | HandoutAction, publish: boolean) {
  assertFileActor(actor, input.expectedAccountId);
  await ensureCourseFiles();
  const document = 'document' in input ? input.document : undefined;
  if (document) validateHandout(document);
  await db.transaction(async tx => {
    const [m] = await tx.select().from(manifests).where(eq(manifests.id, 'course')).for('update');
    assertRevision(m.handoutRevision, input.expectedRevision);
    const next = publish ? m.handoutDraft : document;
    if (!next) throw new CourseFileError(422, 'Save a Handout draft before publishing it.');
    validateHandout(next);
    for (const node of next.nodes.filter(n => n.type === 'file')) {
      // Lock the resource as well as the document: deleting or replacing a file cannot race validation.
      const [r] = await tx.select().from(resources).where(eq(resources.id, node.resourceId!)).for('share');
      if (!r || r.deletedAt) throw new CourseFileError(422, `"${node.title}" refers to an unavailable file. Remove it or choose another file.`);
      if (publish) {
        const [v] = r.activeVersionId ? await tx.select().from(versions).where(eq(versions.id, r.activeVersionId)) : [];
        if (!v?.publishedAt || !v.reviewedAt) throw new CourseFileError(422, `"${node.title}" is not published. Prepare, review and publish the file in Files first.`);
      }
    }
    await tx.update(manifests).set({
      handoutDraft: next, handoutRevision: m.handoutRevision + 1,
      ...(publish ? { handoutPublished: next, handoutPublishedAt: new Date() } : {}),
      updatedAt: new Date(), updatedBy: actor.id,
    }).where(eq(manifests.id, 'course'));
  });
  return getHandout(true);
}

/** Resolve only a currently published widget; draft IDs cannot be used to supply arbitrary AI instructions. */
export async function publishedWidgetContext(id: string) {
  const { document } = await getHandout();
  const node = document.nodes.find(n => n.id === id && n.type === 'chatbot');
  if (!node) throw new CourseFileError(404, 'This AI widget is not published or is no longer available.');
  const parent = document.nodes.find(n => n.id === node.parentId);
  const section = parent?.type === 'section' ? parent : document.nodes.find(n => n.id === parent?.parentId);
  const scopeIds = new Set([node.parentId]);
  // A section-level widget can discuss all its chapters; a chapter widget stays chapter-focused.
  if (parent?.type === 'section') for (const chapter of document.nodes.filter(n => n.parentId === parent.id && n.type === 'chapter')) scopeIds.add(chapter.id);
  return { widgetId: id, title: node.title, instructions: node.body,
    section: section?.title ?? '', chapter: parent?.type === 'chapter' ? parent.title : '',
    context: document.nodes.filter(n => scopeIds.has(n.parentId) && ['text', 'file'].includes(n.type))
      .map(n => ({ title: n.title, text: n.type === 'text' ? n.body.slice(0, 2000) : '', resourceId: n.resourceId ?? null })).slice(0, 15) };
}
