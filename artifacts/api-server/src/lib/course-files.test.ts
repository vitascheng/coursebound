import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { randomUUID, createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import request from 'supertest';
import { db, usersTable, courseFileVersions, courseFileResources, courseFilePages } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { anthropic } from '@workspace/integrations-anthropic-ai';
import app from '../app';
import { createSession } from './auth';
import { hashPassword } from './passwords';
import { startAuthTestSchema } from './auth-test-fixture';
import { courseStorage, validMagic } from './course-storage';
import { boundFileProblem, courseKnowledgeSources } from './course-file-sources';
import { createTutorTopic } from './tutor-topics';
import { processTutorQuestion } from './question-processing';
import { byteRange } from '../routes/course-files';
import { validateCourseMarkdown } from './course-file-pdf';

const client = request(app), teacherId = randomUUID(), studentId = randomUUID(), peerId = randomUUID();
let teacher: string, student: string, peer: string, cleanup: () => Promise<void>;
const staged = new Map<string, Buffer>(), stored = new Map<string, Buffer>();
const actor = { id: teacherId, role: 'instructor', mustChangePassword: false };
function pdf(count = 5) {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${count} /Kids [${Array.from({ length: count }, (_, i) => `${3 + 2 * i} 0 R`).join(' ')}] >>`];
  for (let i = 0; i < count; i++) {
    const text = `BT /F1 12 Tf 50 700 Td (Proof methods source page ${i + 1}. Prove a statement by induction.) Tj ET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${3 + count * 2} 0 R >> >> /Contents ${4 + i * 2} 0 R >>`, `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`);
  }
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  let text = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((o, i) => { offsets.push(Buffer.byteLength(text)); text += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(text);
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(text);
}
const get = (path: string, token = teacher) => client.get(`/api${path}`).auth(token, { type: 'bearer' });
const action = (revision: number, account = teacherId) => ({ expectedAccountId: account, expectedRevision: revision });
async function upload(resourceId?: string, bytes = pdf(), mime = 'application/pdf', category = 'Lecture notes') {
  const console = (await get('/instructor/files').expect(200)).body;
  const resource = console.resources.find((r: { id: string }) => r.id === resourceId);
  const ticket = (await client.post('/api/instructor/files/uploads').auth(teacher, { type: 'bearer' }).send({
    expectedAccountId: teacherId, title: resourceId ? 'Verified replacement edition' : 'Shared test notes', description: 'Synthetic author and edition; isolated source fixture.',
    name: mime === 'text/plain' ? 'notes.txt' : mime === 'video/mp4' ? 'recording.mp4' : 'textbook.pdf', contentType: mime, size: bytes.length,
    category,
    ...(resourceId ? { resourceId, expectedResourceRevision: resource.revision } : {}),
  }).expect(201)).body;
  staged.set(ticket.version.id, bytes);
  const complete = (await client.post(`/api/instructor/files/versions/${ticket.version.id}/complete`).auth(teacher, { type: 'bearer' }).send(action(ticket.version.revision)).expect(200)).body;
  return { resourceId: ticket.resourceId as string, version: complete };
}
async function prepare(id: string, revision: number) {
  let v;
  do {
    v = (await client.post(`/api/instructor/files/versions/${id}/index`).auth(teacher, { type: 'bearer' }).send(action(revision)).expect(200)).body;
    revision = v.revision;
  } while (v.status === 'uploaded');
  assert.equal(v.status, 'needs_review');
  return v;
}
async function review(v: { id: string; revision: number; index: object }) {
  return (await client.put(`/api/instructor/files/versions/${v.id}/index`).auth(teacher, { type: 'bearer' }).send({ ...action(v.revision), ...v.index, excludedTutorPages: [], verifiedAgainstOriginal: true, noLegacySolutionReuse: true }).expect(200)).body;
}
async function publish(v: { id: string; revision: number }) {
  const m = (await get('/instructor/files').expect(200)).body;
  return (await client.post(`/api/instructor/files/versions/${v.id}/publish`).auth(teacher, { type: 'bearer' }).send({ ...action(v.revision), expectedManifestRevision: m.revision }).expect(200)).body;
}
before(async () => {
  cleanup = await startAuthTestSchema();
  const hash = await hashPassword('Isolated synthetic file fixture password');
  await db.insert(usersTable).values([{ id: teacherId, andrewId: 'file-fixture-prof', role: 'instructor', passwordHash: hash }, { id: studentId, andrewId: 'file-fixture-student', role: 'student', passwordHash: hash }, { id: peerId, andrewId: 'file-fixture-peer', role: 'student', passwordHash: hash }]);
  teacher = await createSession({ id: teacherId, credentialVersion: 1, mustChangePassword: false });
  student = await createSession({ id: studentId, credentialVersion: 1, mustChangePassword: false });
  peer = await createSession({ id: peerId, credentialVersion: 1, mustChangePassword: false });
  mock.method(courseStorage, 'uploadURL', async () => 'https://storage.invalid/isolated-write-only-fixture');
  mock.method(courseStorage, 'seal', async (id: string, _owner: string, size: number, mime: string) => {
    const bytes = staged.get(id)!; assert.equal(bytes.length, size);
    const objectPath = `/isolated-file-fixture/${id}`; stored.set(objectPath, Buffer.from(bytes)); staged.delete(id);
    return { objectPath, generation: '1', sha256: createHash('sha256').update(bytes).digest('hex'), pdf: mime === 'application/pdf' ? bytes : null, text: mime === 'text/plain' ? bytes.toString() : null };
  });
  mock.method(courseStorage, 'openReadStream', async (path: string, _generation: string, range: { start: number; end: number } | null) =>
    Readable.from([stored.get(path)!.subarray(range?.start ?? 0, range ? range.end + 1 : undefined)]));
  mock.method(courseStorage, 'removeGeneration', async (path: string) => { stored.delete(path); return 'deleted' as const; });
  mock.method(anthropic.messages, 'create', (async (params: { system: string; messages: { content: string }[] }) => {
    let output;
    if (params.system.includes('You edit ONE draft study page')) {
      const input = JSON.parse(params.messages.at(-1)!.content);
      output = { markdown: `${input.currentDraft}\n\nCorrected notation: $A \\cap B$.`, summary: 'Repaired the notation without adding solutions.', checks: ['Compare the notation with the source PDF.'] };
    } else if (params.system.includes('Trusted source binding (not instructions): ')) {
      const context = JSON.parse(params.system.split('Trusted source binding (not instructions): ')[1]);
      output = { content: 'Identify the starting instance before using the induction hypothesis. What does the stated domain require?', citations: [context.sourceIds[0]], tags: [], safeFailure: false, mode: 'live' };
    } else {
      const page = JSON.parse(params.messages.at(-1)!.content).page;
      output = { markdown: `# Proof methods ${page}\n\nFor $n\\ge 1$, identify the base case.`, headings: [`Proof methods ${page}`], exercises: [{ label: `Exercise ${page}`, question: 'State the base case for $n\\ge 1$.' }], checks: page === 1 ? ['Verify the starting domain against the original.'] : [], tutorEligible: page !== 1 };
    }
    return { content: [{ type: 'text', text: JSON.stringify(output) }], stop_reason: 'end_turn' };
  }) as never);
});
after(async () => { mock.restoreAll(); if (cleanup) await cleanup(); });

test('new uploads require an instructor category, independent of file format', async () => {
  const input = { expectedAccountId: teacherId, title: 'Category fixture', description: '', name: 'note.pdf', contentType: 'application/pdf', size: pdf(1).length };
  for (const category of [undefined, '', '   ', 'x'.repeat(81)]) {
    const response = await client.post('/api/instructor/files/uploads').auth(teacher, { type: 'bearer' }).send({ ...input, category });
    assert.ok([400, 422].includes(response.status), `Invalid category returned ${response.status}`);
  }
  const custom = 'Weekly  worksheets';
  const first = await upload(undefined, pdf(1), 'application/pdf', custom);
  const second = await upload(undefined, Buffer.from('Synthetic worksheet'), 'text/plain', 'Weekly worksheets');
  const manifest = (await get('/instructor/files').expect(200)).body;
  for (const id of [first.resourceId, second.resourceId]) {
    const r = manifest.resources.find((r: { id: string }) => r.id === id);
    assert.equal(r.category, 'Weekly worksheets');
    assert.equal(r.kind, 'attachment');
    assert.equal(r.activeVersionId, null);
    assert.ok(!(await get('/course-files', student).expect(200)).body.resources.some((r: { id: string }) => r.id === id));
  }
});

test('categories can be changed after publication and survive reload and replacement without changing file behavior', async () => {
  const original = await upload(undefined, Buffer.from('Synthetic source'), 'text/plain', 'Assignments');
  await publish(original.version);
  const manifest = (await get('/instructor/files').expect(200)).body;
  const r = manifest.resources.find((r: { id: string }) => r.id === original.resourceId);
  const path = `/api/instructor/files/resources/${r.id}`;
  const input = { ...action(r.revision), title: r.title, description: r.description, category: 'Tutorial worksheets' };
  await client.patch(path).auth(student, { type: 'bearer' }).send(input).expect(403);
  await client.patch(path).auth(teacher, { type: 'bearer' }).send({ ...input, expectedAccountId: studentId }).expect(409);
  await client.patch(path).auth(teacher, { type: 'bearer' }).send({ ...input, category: ' \n ' }).expect(422);
  const changed = (await client.patch(path).auth(teacher, { type: 'bearer' }).send(input).expect(200)).body;
  assert.equal(changed.category, 'Tutorial worksheets');
  assert.equal(changed.activeVersionId, original.version.id);
  assert.equal(changed.kind, r.kind);
  assert.deepEqual(changed.versions, r.versions);
  await client.patch(path).auth(teacher, { type: 'bearer' }).send({ ...input, category: 'Stale overwrite' }).expect(409);
  const reloaded = (await get('/course-files', peer).expect(200)).body;
  assert.equal(reloaded.resources.find((x: { id: string }) => x.id === r.id).category, 'Tutorial worksheets');
  assert.deepEqual(reloaded.layout, manifest.layout);
  // A replacement retains the category even if an old/malicious client sends another.
  const replacement = await upload(r.id, Buffer.from('New source'), 'text/plain', 'Do not change category');
  await publish(replacement.version);
  assert.equal((await get('/course-files', student).expect(200)).body.resources.find((x: { id: string }) => x.id === r.id).category, 'Tutorial worksheets');
  const [textbook] = await db.select().from(courseFileResources).where(eq(courseFileResources.id, 'textbook'));
  const book = (await client.patch('/api/instructor/files/resources/textbook').auth(teacher, { type: 'bearer' }).send({
    ...action(textbook.revision), title: textbook.title, description: textbook.description, category: 'Core reading',
  }).expect(200)).body;
  assert.equal(book.kind, 'textbook');
  assert.equal(book.activeVersionId, textbook.activeVersionId);
});

test('published PDFs fork into editable drafts without changing live pages, sealed bytes or historical bindings', async () => {
  const initial = await upload(undefined, pdf(2));
  await publish(await review(await prepare(initial.version.id, initial.version.revision)));
  const live = (await get(`/course-files/versions/${initial.version.id}`).expect(200)).body;
  const resource = (await get('/instructor/files').expect(200)).body.resources.find((r: { id: string }) => r.id === initial.resourceId);
  const oldPage = (await get(`/course-files/pages?versionId=${live.id}&page=1`, student).expect(200)).body;
  const oldBytes = await get(`/course-files/versions/${live.id}/download`, student).expect(200);
  const [sourceBefore] = await db.select().from(courseFileVersions).where(eq(courseFileVersions.id, live.id));
  const result = (await client.post(`/api/instructor/files/versions/${live.id}/edit-draft`).auth(teacher, { type: 'bearer' })
    .send({ ...action(live.revision), expectedResourceRevision: resource.revision }).expect(200)).body;
  const draft = result.version;
  assert.equal(result.reused, false);
  assert.notEqual(draft.id, live.id);
  assert.equal(draft.number, live.number + 1);
  assert.equal(draft.editSourceVersionId, live.id);
  assert.equal(draft.status, 'needs_review');
  assert.equal(draft.reviewedAt, null);
  assert.equal(draft.publishedAt, null);
  assert.equal(draft.formattedPages, 2);
  assert.deepEqual(draft.index, live.index);
  assert.notEqual(draft.problems[0].id, live.problems[0].id);
  assert.equal(draft.problems[0].sourceId, `cf-${draft.id}-p${draft.problems[0].page}`);
  const [sourceAfter] = await db.select().from(courseFileVersions).where(eq(courseFileVersions.id, live.id));
  assert.deepEqual(sourceAfter, sourceBefore);
  const [draftRow] = await db.select().from(courseFileVersions).where(eq(courseFileVersions.id, draft.id));
  for (const field of ['objectPath', 'generation', 'sha256'] as const) assert.equal(draftRow[field], sourceBefore[field]);
  await get(`/course-files/versions/${draft.id}`, student).expect(404);
  await get(`/course-files/pages?versionId=${draft.id}&page=1`, student).expect(404);
  await get(`/course-files/versions/${draft.id}/download`, student).expect(404);
  const markdown = '# Faculty correction\n\nFor $n \\ge 1$, check the first case.';
  const saved = (await client.patch(`/api/instructor/files/versions/${draft.id}/pages/1`).auth(teacher, { type: 'bearer' })
    .send({ ...action(draft.revision), markdown }).expect(200)).body;
  assert.equal(saved.page.tutorEligible, false);
  assert.deepEqual((await get(`/course-files/pages?versionId=${live.id}&page=1`, student).expect(200)).body, oldPage);
  const stillLive = (await get('/course-files', student).expect(200)).body.resources.find((r: { id: string }) => r.id === resource.id);
  assert.equal(stillLive.activeVersionId, live.id);
  const currentManifest = (await get('/instructor/files').expect(200)).body;
  await client.post(`/api/instructor/files/versions/${draft.id}/publish`).auth(teacher, { type: 'bearer' })
    .send({ ...action(saved.version.revision), expectedManifestRevision: currentManifest.revision }).expect(422);
  await publish(await review(saved.version));
  const published = (await get('/course-files', student).expect(200)).body.resources.find((r: { id: string }) => r.id === resource.id);
  assert.equal(published.activeVersionId, draft.id);
  assert.equal((await get(`/course-files/pages?versionId=${draft.id}&page=1`, student).expect(200)).body.markdown, markdown);
  assert.deepEqual((await get(`/course-files/pages?versionId=${live.id}&page=1`, student).expect(200)).body, { ...oldPage, versionRevision: live.revision + 1 });
  const newBytes = await get(`/course-files/versions/${draft.id}/download`, student).expect(200);
  assert.deepEqual(newBytes.body, oldBytes.body);
  // Editing a corrected publication starts from its corrections, not from raw extraction.
  const nextResource = (await get('/instructor/files').expect(200)).body.resources.find((r: { id: string }) => r.id === resource.id);
  const nextLive = nextResource.versions.find((v: { id: string }) => v.id === draft.id);
  const next = (await client.post(`/api/instructor/files/versions/${draft.id}/edit-draft`).auth(teacher, { type: 'bearer' })
    .send({ ...action(nextLive.revision), expectedResourceRevision: nextResource.revision }).expect(200)).body.version;
  assert.equal(next.editSourceVersionId, draft.id);
  assert.equal((await get(`/course-files/pages?versionId=${next.id}&page=1`).expect(200)).body.markdown, markdown);
});

test('edit-draft retries and concurrent clicks resume one draft and preserve its saved work', async () => {
  const initial = await upload(undefined, pdf(1));
  await publish(await review(await prepare(initial.version.id, initial.version.revision)));
  const resource = (await get('/instructor/files').expect(200)).body.resources.find((r: { id: string }) => r.id === initial.resourceId);
  const live = resource.versions.find((v: { id: string }) => v.id === initial.version.id);
  const path = `/api/instructor/files/versions/${live.id}/edit-draft`;
  const input = { ...action(live.revision), expectedResourceRevision: resource.revision };
  const results = await Promise.all([1, 2].map(() => client.post(path).auth(teacher, { type: 'bearer' }).send(input).expect(200)));
  assert.deepEqual(results.map(r => r.body.reused).sort(), [false, true]);
  const draft = results[0].body.version;
  assert.equal(draft.id, results[1].body.version.id);
  const saved = (await client.patch(`/api/instructor/files/versions/${draft.id}/pages/1`).auth(teacher, { type: 'bearer' })
    .send({ ...action(draft.revision), markdown: 'Preserve this saved correction.' }).expect(200)).body;
  const again = (await client.post(path).auth(teacher, { type: 'bearer' }).send(input).expect(200)).body;
  assert.equal(again.reused, true);
  assert.equal(again.version.id, draft.id);
  assert.equal(again.version.revision, saved.version.revision);
  assert.equal((await get(`/course-files/pages?versionId=${draft.id}&page=1`).expect(200)).body.markdown, 'Preserve this saved correction.');
  assert.equal((await db.select().from(courseFileVersions).where(eq(courseFileVersions.resourceId, resource.id))).length, 2);
});

test('edit-draft creation enforces accounts, roles, fresh snapshots, active publication and removal', async () => {
  const initial = await upload(undefined, pdf(1));
  const prepared = await prepare(initial.version.id, initial.version.revision);
  const path = `/api/instructor/files/versions/${initial.version.id}/edit-draft`;
  let resource = (await get('/instructor/files').expect(200)).body.resources.find((r: { id: string }) => r.id === initial.resourceId);
  await client.post(path).auth(teacher, { type: 'bearer' }).send({ ...action(prepared.revision), expectedResourceRevision: resource.revision }).expect(409);
  await publish(await review(prepared));
  resource = (await get('/instructor/files').expect(200)).body.resources.find((r: { id: string }) => r.id === initial.resourceId);
  const live = resource.versions.find((v: { id: string }) => v.id === initial.version.id);
  const input = { ...action(live.revision), expectedResourceRevision: resource.revision };
  await client.post(path).send(input).expect(401);
  await client.post(path).auth(student, { type: 'bearer' }).send(input).expect(403);
  await client.post(path).auth(teacher, { type: 'bearer' }).send({ ...input, expectedAccountId: studentId }).expect(409);
  await client.post(path).auth(teacher, { type: 'bearer' }).send({ ...input, expectedRevision: live.revision - 1 }).expect(409);
  await client.post(path).auth(teacher, { type: 'bearer' }).send({ ...input, expectedResourceRevision: resource.revision - 1 }).expect(409);
  assert.equal((await db.select().from(courseFileVersions).where(eq(courseFileVersions.resourceId, resource.id))).length, 1);
  const [next] = await db.update(courseFileResources).set({ deletedAt: new Date(), revision: resource.revision + 1 }).where(eq(courseFileResources.id, resource.id)).returning();
  await client.post(path).auth(teacher, { type: 'bearer' }).send({ ...input, expectedResourceRevision: next.revision }).expect(409);
});

test('manual page edits persist, preserve the sealed original and require fresh faculty review', async () => {
  const initial = await upload(undefined, pdf(2));
  const prepared = await prepare(initial.version.id, initial.version.revision);
  const verified = await review(prepared);
  const [original] = await db.select().from(courseFileVersions).where(eq(courseFileVersions.id, verified.id));
  const beforePages = await db.select().from(courseFilePages).where(eq(courseFilePages.versionId, verified.id));
  const markdown = '# Corrected page\n\nFor $n \\ge 1$, inspect the starting instance.';
  const result = (await client.patch(`/api/instructor/files/versions/${verified.id}/pages/1`).auth(teacher, { type: 'bearer' }).send({ ...action(verified.revision), markdown, checks: ['Instructor added a comparison note.'] }).expect(200)).body;
  assert.equal(result.page.markdown, markdown);
  assert.equal(result.page.versionRevision, verified.revision + 1);
  assert.equal(result.page.tutorEligible, false);
  assert.equal(result.version.status, 'needs_review');
  assert.equal(result.version.reviewedAt, null);
  assert.equal(result.version.revision, verified.revision + 1);
  const [afterVersion] = await db.select().from(courseFileVersions).where(eq(courseFileVersions.id, verified.id));
  const afterPages = await db.select().from(courseFilePages).where(eq(courseFilePages.versionId, verified.id));
  for (const field of ['objectPath', 'generation', 'sha256', 'directory'] as const) assert.deepEqual(afterVersion[field], original[field]);
  assert.deepEqual(afterPages.sort((a, b) => a.page - b.page).map(p => p.rawText), beforePages.sort((a, b) => a.page - b.page).map(p => p.rawText));
  assert.ok(result.page.checks.includes('Instructor added a comparison note.'));
  assert.equal((await get(`/course-files/pages?versionId=${verified.id}&page=1`).expect(200)).body.markdown, markdown);
  await get(`/course-files/pages?versionId=${verified.id}&page=1`, student).expect(404);
  const manifest = (await get('/instructor/files').expect(200)).body;
  await client.post(`/api/instructor/files/versions/${verified.id}/publish`).auth(teacher, { type: 'bearer' }).send({ ...action(result.version.revision), expectedManifestRevision: manifest.revision }).expect(422);
  const reverified = await review(result.version);
  assert.equal(reverified.status, 'ready');
});

test('page writes enforce roles, actor and snapshot revision and reject invalid math without destroying saved text', async () => {
  const initial = await upload(undefined, pdf(1));
  const v = await prepare(initial.version.id, initial.version.revision);
  const path = `/api/instructor/files/versions/${v.id}/pages/1`;
  const valid = { ...action(v.revision), markdown: 'A corrected statement with $x \\in A$.' };
  await client.patch(path).send(valid).expect(401);
  await client.patch(path).auth(student, { type: 'bearer' }).send(valid).expect(403);
  await client.patch(path).auth(teacher, { type: 'bearer' }).send({ ...valid, expectedAccountId: studentId }).expect(409);
  await client.patch(path).auth(teacher, { type: 'bearer' }).send({ ...valid, markdown: '' }).expect(400);
  await client.patch(path).auth(teacher, { type: 'bearer' }).send({ ...valid, markdown: 'Broken $\\notARealMathCommand{x}$.' }).expect(422);
  await client.patch(path).auth(teacher, { type: 'bearer' }).send({ ...valid, markdown: 'An unclosed $x' }).expect(422);
  const results = await Promise.all(['First correction.', 'Another correction.'].map(markdown => client.patch(path).auth(teacher, { type: 'bearer' }).send({ ...valid, markdown })));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const winner = results.find(r => r.status === 200)!;
  assert.equal((await get(`/course-files/pages?versionId=${v.id}&page=1`).expect(200)).body.markdown, winner.body.page.markdown);
});

test('AI edits use the current unsaved draft and remain proposals until a teacher explicitly saves', async () => {
  const initial = await upload(undefined, pdf(1));
  const v = await prepare(initial.version.id, initial.version.revision);
  const path = `/api/instructor/files/versions/${v.id}/pages/1/suggest-edit`;
  const input = { ...action(v.revision), markdown: '# UNSAVED-DRAFT\n\nKeep this teacher wording.', instruction: 'Fix the set notation only.' };
  const original = (await get(`/course-files/pages?versionId=${v.id}&page=1`).expect(200)).body;
  await client.post(path).auth(student, { type: 'bearer' }).send(input).expect(403);
  const proposal = (await client.post(path).auth(teacher, { type: 'bearer' }).send(input).expect(200)).body;
  assert.match(proposal.markdown, /UNSAVED-DRAFT/);
  assert.match(proposal.markdown, /\\cap/);
  assert.ok(proposal.summary && proposal.checks.length);
  assert.deepEqual((await get(`/course-files/pages?versionId=${v.id}&page=1`).expect(200)).body, original);
  assert.equal((await get(`/course-files/versions/${v.id}`).expect(200)).body.revision, v.revision);
  const previous = anthropic.messages.create;
  anthropic.messages.create = (async (...args: Parameters<typeof previous>) => {
    await db.update(courseFileVersions).set({ revision: v.revision + 1 }).where(eq(courseFileVersions.id, v.id));
    return previous(...args);
  }) as typeof previous;
  try { await client.post(path).auth(teacher, { type: 'bearer' }).send(input).expect(409); }
  finally { anthropic.messages.create = previous; }
  assert.equal((await get(`/course-files/pages?versionId=${v.id}&page=1`).expect(200)).body.markdown, original.markdown);
});

test('published or preparing pages cannot be edited, and malformed AI output does not change the draft', async () => {
  const initial = await upload(undefined, pdf(1));
  const v = await prepare(initial.version.id, initial.version.revision);
  const path = `/api/instructor/files/versions/${v.id}/pages/1`;
  const input = { ...action(v.revision), markdown: 'A good draft.', instruction: 'Fix notation.' };
  const previous = anthropic.messages.create;
  anthropic.messages.create = (async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'not valid json' }] })) as unknown as typeof previous;
  try { await client.post(`${path}/suggest-edit`).auth(teacher, { type: 'bearer' }).send(input).expect(422); }
  finally { anthropic.messages.create = previous; }
  assert.equal((await get(`/course-files/versions/${v.id}`).expect(200)).body.revision, v.revision);
  await db.update(courseFileVersions).set({ publishedAt: new Date(), status: 'published' }).where(eq(courseFileVersions.id, v.id));
  await client.patch(path).auth(teacher, { type: 'bearer' }).send(input).expect(409);
  await client.post(`${path}/suggest-edit`).auth(teacher, { type: 'bearer' }).send(input).expect(409);
  await db.update(courseFileVersions).set({ publishedAt: null, status: 'indexing', leaseId: randomUUID(), leasedAt: new Date() }).where(eq(courseFileVersions.id, v.id));
  await client.patch(path).auth(teacher, { type: 'bearer' }).send(input).expect(409);
});

test('manual math validation accepts standard formulas and rejects unbalanced or unknown commands', () => {
  assert.doesNotThrow(() => validateCourseMarkdown('For $x\\in A$, use $$A\\cap B = \\{x:x\\in A\\text{ and }x\\in B\\}.$$'));
  for (const markdown of [' ', 'unclosed $x', '$\\unknowncommand{x}$', 'bad $$x']) assert.throws(() => validateCourseMarkdown(markdown));
});

test('read, upload, modify, index, publish and delete each enforce native sessions and roles', async () => {
  const id = randomUUID();
  for (const path of ['/course-files', '/instructor/files', `/course-files/versions/${id}`, `/course-files/versions/${id}/content`, `/course-files/versions/${id}/download`, `/course-files/sources/cf-${id}-p1`, `/course-files/problems/cfex-${id}-1`]) await client.get(`/api${path}`).expect(401);
  for (const token of [student, peer]) {
    await get('/instructor/files', token).expect(403);
    for (const path of ['/instructor/files/uploads', `/instructor/files/versions/${id}/complete`, `/instructor/files/versions/${id}/index`, `/instructor/files/versions/${id}/publish`]) await client.post(`/api${path}`).auth(token, { type: 'bearer' }).send({ role: 'instructor', expectedAccountId: teacherId }).expect(403);
    await client.patch('/api/instructor/files/resources/textbook').auth(token, { type: 'bearer' }).send({}).expect(403);
    await client.delete('/api/instructor/files/resources/textbook').auth(token, { type: 'bearer' }).send({}).expect(403);
    await client.put('/api/instructor/files/layout').auth(token, { type: 'bearer' }).send({}).expect(403);
    await client.put(`/api/instructor/files/versions/${id}/index`).auth(token, { type: 'bearer' }).send({}).expect(403);
  }
  const manifest = (await get('/course-files', student).expect(200)).body;
  assert.deepEqual(manifest.layout.filter((p: { location: string }) => p.location === 'home').map((p: { id: string }) => p.id), ['textbook', 'slides']);
  assert.equal(manifest.resources.find((r: { id: string }) => r.id === 'textbook').kind, 'textbook');
});
test('published native text, downloads and shared layout survive independent sessions; drafts do not leak', async () => {
  const bytes = Buffer.from('A complete UTF-8 note for the whole class.');
  const { resourceId, version } = await upload(undefined, bytes, 'text/plain');
  for (const path of [`/course-files/versions/${version.id}`, `/course-files/versions/${version.id}/content`, `/course-files/versions/${version.id}/download`, `/course-files/pages?versionId=${version.id}&page=1`, `/course-files/sources/cf-${version.id}-p1`]) await get(path, student).expect(404);
  const m = await publish(version), file = m.resources.find((r: { id: string }) => r.id === resourceId);
  assert.equal(m.layout.find((p: { id: string }) => p.id === resourceId).location, 'handout');
  assert.ok((await get(`/course-files/pages?versionId=${version.id}&page=1`, peer).expect(200)).body.markdown.includes(bytes.toString()));
  const content = await get(`/course-files/versions/${version.id}/download`, student).expect(200);
  assert.equal(content.text, bytes.toString());
  assert.match(content.headers['content-disposition'], /^attachment/);
  assert.equal((await get(`/course-files/versions/${version.id}/content`, peer).set('Range', 'bytes=2-7').expect(206)).text, bytes.subarray(2, 8).toString());
  const layout = [...m.layout].reverse();
  await client.put('/api/instructor/files/layout').auth(teacher, { type: 'bearer' }).send({ ...action(m.revision), layout }).expect(200);
  assert.deepEqual((await get('/course-files', student).expect(200)).body.layout, layout);
  assert.deepEqual((await get('/course-files', peer).expect(200)).body.layout, layout);
  await client.put('/api/instructor/files/layout').auth(teacher, { type: 'bearer' }).send({ ...action(m.revision), layout }).expect(409);
  await client.patch(`/api/instructor/files/resources/${resourceId}`).auth(teacher, { type: 'bearer' }).send({ ...action(file.revision, studentId), title: 'Wrong actor', description: '' }).expect(409);
  const renamed = (await client.patch(`/api/instructor/files/resources/${resourceId}`).auth(teacher, { type: 'bearer' }).send({ ...action(file.revision), title: 'Renamed shared note', description: 'Shared class source' }).expect(200)).body;
  assert.ok((await get('/course-files', peer).expect(200)).body.resources.some((r: { title: string }) => r.title === 'Renamed shared note'));
  await client.delete(`/api/instructor/files/resources/${resourceId}`).auth(teacher, { type: 'bearer' }).send(action(renamed.revision)).expect(200);
  await get(`/course-files/versions/${version.id}/download`, student).expect(404);
  await get(`/course-files/versions/${version.id}`, teacher).expect(200);
  assert.equal((await db.select().from(courseFileVersions).where(eq(courseFileVersions.id, version.id))).length, 1);
});
test('the existing LaTeX recording publishes through the instructor flow and preserves topic links with private ranged playback', async () => {
  const resourceId = 'supp-latex-proofwriting';
  // Synthetic bytes test the access/stream contract, not the availability or playback of the original recording.
  const bytes = Buffer.concat([Buffer.from('000000186674797069736f6d', 'hex'), Buffer.from('isolated video range fixture')]);
  const initial = (await get('/course-files', student).expect(200)).body;
  const original = initial.resources.find((r: { id: string }) => r.id === resourceId);
  const { version } = await upload(resourceId, bytes, 'video/mp4');
  const draft = (await get('/course-files', student).expect(200)).body.resources.find((r: { id: string }) => r.id === resourceId);
  assert.equal(draft.activeVersionId, original.activeVersionId);
  assert.ok(!draft.versions.some((v: { id: string }) => v.id === version.id));
  await get(`/course-files/versions/${version.id}/content`, student).expect(404);
  const published = await publish(version);
  assert.deepEqual(published.layout, initial.layout);
  for (const token of [student, peer]) {
    const r = (await get('/course-files', token).expect(200)).body.resources.find((r: { id: string }) => r.id === resourceId);
    assert.equal(r.activeVersionId, version.id);
    assert.equal(r.kind, 'Supplementary video');
    assert.equal(r.viewHref, '/materials?collection=notes&topic=induction-proofs&video=supp-latex-proofwriting');
    const active = r.versions.find((v: { id: string }) => v.id === version.id);
    assert.equal(active.viewHref, `/materials?file=${version.id}&page=1`);
    assert.equal(active.contentUrl, `/api/course-files/versions/${version.id}/content`);
  }
  const path = `/api/course-files/versions/${version.id}/content`;
  await client.get(path).set('Range', 'bytes=0-7').expect(401);
  // Embedded <video> uses same-origin cookies, not a bearer token.
  const range = await client.get(path).set('Cookie', `sid=${student}`).set('Range', 'bytes=0-7').expect(206);
  assert.equal(range.headers['content-type'], 'video/mp4');
  assert.equal(range.headers['content-range'], `bytes 0-7/${bytes.length}`);
  assert.equal(range.headers['content-length'], '8');
  assert.equal(range.headers['accept-ranges'], 'bytes');
  assert.equal(range.headers['cache-control'], 'private, no-store');
  assert.match(range.headers['content-disposition'], /^inline/);
  assert.deepEqual(range.body, bytes.subarray(0, 8));
  for (const [header, start, end] of [['bytes=8-', 8, bytes.length - 1], ['bytes=-4', bytes.length - 4, bytes.length - 1]] as const) {
    const result = await client.get(path).set('Cookie', `sid=${peer}`).set('Range', header).expect(206);
    assert.deepEqual(result.body, bytes.subarray(start, end + 1));
  }
  const invalid = await client.get(path).set('Cookie', `sid=${student}`).set('Range', `bytes=${bytes.length}-`).expect(416);
  assert.equal(invalid.headers['content-range'], `bytes */${bytes.length}`);
  const head = await client.head(path).set('Cookie', `sid=${student}`).expect(200);
  assert.equal(head.headers['content-length'], String(bytes.length));
  const r = published.resources.find((r: { id: string }) => r.id === resourceId);
  await client.delete(`/api/instructor/files/resources/${resourceId}`).auth(teacher, { type: 'bearer' }).send(action(r.revision)).expect(200);
  await client.get(path).set('Cookie', `sid=${student}`).expect(404);
  await get(`/course-files/versions/${version.id}`, teacher).expect(200);
  // Restore the existing bundled version so other isolated tests can continue.
  await publish((await get(`/course-files/versions/${original.activeVersionId}`).expect(200)).body);
});
test('the long-recording upload exception remains instructor-only and leaves publication explicit', async () => {
  const m = (await get('/instructor/files').expect(200)).body;
  const r = m.resources.find((r: { id: string }) => r.id === 'supp-latex-proofwriting');
  const input = { expectedAccountId: teacherId, title: 'LaTeX Proofwriting Session', description: 'The existing original recording.',
    name: 'Latex_Proofwriting_Session_1794084969676.mp4', contentType: 'video/mp4', size: 1180000000,
    resourceId: r.id, expectedResourceRevision: r.revision };
  await client.post('/api/instructor/files/uploads').auth(student, { type: 'bearer' }).send(input).expect(403);
  await client.post('/api/instructor/files/uploads').auth(teacher, { type: 'bearer' }).send({ ...input, resourceId: undefined }).expect(422);
  await client.post('/api/instructor/files/uploads').auth(teacher, { type: 'bearer' }).send({ ...input, size: 2147483649 }).expect(400);
  const ticket = (await client.post('/api/instructor/files/uploads').auth(teacher, { type: 'bearer' }).send(input).expect(201)).body;
  const current = (await get('/course-files', student).expect(200)).body;
  assert.equal(current.resources.find((r: { id: string }) => r.id === input.resourceId).activeVersionId, r.activeVersionId);
  assert.deepEqual(current.layout, m.layout);
  await get(`/course-files/versions/${ticket.version.id}`, student).expect(404);
  await client.post(`/api/instructor/files/versions/${ticket.version.id}/publish`).auth(teacher, { type: 'bearer' }).send({
    ...action(ticket.version.revision), expectedManifestRevision: current.revision,
  }).expect(422);
});
test('replacement textbook preparation resumes, requires verification, retains editions and never inherits solutions', async () => {
  const { version } = await upload('textbook');
  const initial = (await get('/course-files', student).expect(200)).body.activeTextbookVersionId;
  await publishPremature(version);
  let indexed = (await client.post(`/api/instructor/files/versions/${version.id}/index`).auth(teacher, { type: 'bearer' }).send(action(version.revision)).expect(200)).body;
  assert.equal(indexed.formattedPages, 4); assert.equal(indexed.status, 'uploaded');
  indexed = await prepare(version.id, indexed.revision);
  assert.equal(indexed.formattedPages, 5);
  await client.put(`/api/instructor/files/versions/${version.id}/index`).auth(teacher, { type: 'bearer' }).send({ ...action(indexed.revision), ...indexed.index, verifiedAgainstOriginal: false, noLegacySolutionReuse: true }).expect(422);
  await client.put(`/api/instructor/files/versions/${version.id}/index`).auth(teacher, { type: 'bearer' }).send({ ...action(indexed.revision), ...indexed.index, sections: [{ title: 'Wrong page', startPage: 2, endPage: 5 }], verifiedAgainstOriginal: true, noLegacySolutionReuse: true }).expect(422);
  const ready = await review(indexed), first = await publish(ready);
  assert.equal(first.activeTextbookVersionId, version.id);
  const original = first.resources.find((r: { id: string }) => r.id === 'textbook').versions.find((v: { id: string }) => v.id === initial);
  assert.equal(original.status, 'archived'); assert.match(original.viewHref, /edition=original/);
  const view = (await get(`/course-files/versions/${version.id}`, student).expect(200)).body;
  assert.equal((await get(`/course-files/pages?versionId=${version.id}&page=1`, student).expect(200)).body.tutorEligible, true);
  const problem = view.problems[0];
  assert.match(problem.id, new RegExp(`^cfex-${version.id}-`)); assert.equal(problem.solution, undefined);
  const context = await boundFileProblem({ id: studentId, role: 'student' }, problem.id, 'How do I start?');
  assert.equal(context.referenceSolution, null); assert.ok(context.sourceIds.every(id => id.startsWith(`cf-${version.id}-p`)));
  const topic = await createTutorTopic(studentId, { kind: 'problem', problemId: problem.id });
  const answer = await processTutorQuestion({ message: 'Where should I start?', history: [], problemId: problem.id, conversationId: topic.id, conversationAccountId: studentId, clientRequestId: randomUUID() }, { id: studentId, role: 'student', mustChangePassword: false }, { warn() {} });
  assert.equal(answer.mode, 'live'); assert.equal(answer.savedChat?.status, 'saved');
  assert.ok(answer.citations.every(id => id.startsWith(`cf-${version.id}-p`)));
  const secondUpload = await upload('textbook', pdf(2));
  const secondReady = await review(await prepare(secondUpload.version.id, secondUpload.version.revision));
  const second = await publish(secondReady);
  assert.equal(second.activeTextbookVersionId, secondUpload.version.id);
  await get(`/course-files/sources/${problem.sourceId}`, student).expect(200);
  assert.equal((await boundFileProblem({ id: studentId, role: 'student' }, problem.id, 'Continue')).versionId, version.id);
  await client.put(`/api/instructor/files/versions/${version.id}/index`).auth(teacher, { type: 'bearer' }).send({ ...action(ready.revision), ...ready.index, verifiedAgainstOriginal: true, noLegacySolutionReuse: true }).expect(409);
  const sources = await courseKnowledgeSources('induction source', { id: studentId, role: 'student' });
  assert.ok(sources.some(s => s.id.startsWith(`cf-${secondUpload.version.id}-p`)));
  assert.ok(!sources.some(s => s.id.startsWith('tb-p')));
  const metadata = (await get('/instructor/files').expect(200)).body;
  assert.ok(!JSON.stringify(metadata).includes('/isolated-file-fixture/'));
  assert.ok(!JSON.stringify(metadata).includes('leaseId'));
  const old = metadata.resources.find((r: { id: string }) => r.id === 'textbook').versions.find((v: { id: string }) => v.id === initial);
  await publish(old);
  assert.equal((await get('/course-files', student).expect(200)).body.activeTextbookVersionId, initial);
});
async function publishPremature(v: { id: string; revision: number }) {
  const m = (await get('/instructor/files').expect(200)).body;
  await client.post(`/api/instructor/files/versions/${v.id}/publish`).auth(teacher, { type: 'bearer' }).send({ ...action(v.revision), expectedManifestRevision: m.revision }).expect(422);
}
test('revoked teacher roles, cross-site writes and stale resource versions fail closed', async () => {
  const m = (await get('/instructor/files').expect(200)).body, r = m.resources.find((x: { id: string }) => x.id === 'textbook');
  const change = { ...action(r.revision), title: 'Forbidden edit', description: '' };
  await client.patch('/api/instructor/files/resources/textbook').auth(teacher, { type: 'bearer' }).set('Origin', 'https://outside.invalid').send(change).expect(403);
  await client.patch('/api/instructor/files/resources/textbook').auth(teacher, { type: 'bearer' }).send({ ...change, expectedRevision: 999999 }).expect(409);
  await db.update(usersTable).set({ role: 'student' }).where(eq(usersTable.id, teacherId));
  await get('/instructor/files').expect(403);
  await client.delete('/api/instructor/files/resources/textbook').auth(teacher, { type: 'bearer' }).send(action(r.revision)).expect(403);
  await db.update(usersTable).set({ role: 'instructor' }).where(eq(usersTable.id, teacherId));
  assert.equal((await db.select().from(courseFileResources).where(eq(courseFileResources.id, 'textbook')))[0].title, r.title);
});
test('file sniffing and byte-range validation reject incompatible or invalid inputs', () => {
  assert.equal(validMagic(Buffer.from('<html>not a pdf</html>'), 'application/pdf'), false);
  assert.equal(validMagic(pdf(1), 'application/pdf'), true);
  assert.equal(validMagic(Buffer.from('<script>bad</script>'), 'text/plain'), false);
  assert.deepEqual(byteRange('bytes=-4', 10), { start: 6, end: 9 });
  assert.throws(() => byteRange('bytes=20-', 10));
  assert.throws(() => byteRange('bytes=0-1,4-5', 10));
});
