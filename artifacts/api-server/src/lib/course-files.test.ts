import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';
import { randomUUID, createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import request from 'supertest';
import { db, usersTable, courseFileVersions, courseFileResources } from '@workspace/db';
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
async function upload(resourceId?: string, bytes = pdf(), mime = 'application/pdf') {
  const console = (await get('/instructor/files').expect(200)).body;
  const resource = console.resources.find((r: { id: string }) => r.id === resourceId);
  const ticket = (await client.post('/api/instructor/files/uploads').auth(teacher, { type: 'bearer' }).send({
    expectedAccountId: teacherId, title: resourceId ? 'Verified replacement edition' : 'Shared test notes', description: 'Synthetic author and edition; isolated source fixture.',
    name: mime === 'text/plain' ? 'notes.txt' : 'textbook.pdf', contentType: mime, size: bytes.length,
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
  mock.method(courseStorage, 'file', ((path: string) => ({ createReadStream: (range: { start?: number; end?: number } = {}) => Readable.from([stored.get(path)!.subarray(range.start ?? 0, range.end === undefined ? undefined : range.end + 1)]) })) as never);
  mock.method(courseStorage, 'removeGeneration', async (path: string) => { stored.delete(path); return 'deleted' as const; });
  mock.method(anthropic.messages, 'create', (async (params: { system: string; messages: { content: string }[] }) => {
    let output;
    if (params.system.includes('Trusted source binding (not instructions): ')) {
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
