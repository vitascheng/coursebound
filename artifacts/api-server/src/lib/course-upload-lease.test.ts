import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test, type TestContext } from 'node:test';
import { randomUUID } from 'node:crypto';
import childProcess from 'node:child_process';
import { once } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setImmediate as turn } from 'node:timers/promises';
import { db, pool, courseFileVersions as versions, courseFileResources as resources, courseFilePages as pages,
  courseFileCleanupRuns as runs, courseFileCleanupState as state } from '@workspace/db';
import { eq } from 'drizzle-orm';
import { startAuthTestSchema } from './auth-test-fixture';
import { completeFileUpload } from './course-file-writes';
import { cleanupCourseFiles } from './course-file-cleanup';
import { courseStorage, storageClient, type TemporaryObject } from './course-storage';
import { extractPdf } from './course-file-pdf';
import { FILE_LEASE_MS, FILE_LEASE_RENEW_MS, FILE_UPLOAD_TTL_MS, ownsFileLease } from './course-upload-policy';
import { startUploadLease, uploadLeaseLost, uploadLeaseStore } from './course-upload-lease';

// All objects are synthetic and the bucket client fails closed by default.
process.env.PRIVATE_OBJECT_DIR = '/lease-fixture/private';
process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID = 'lease-fixture';
// Fake time belongs to lease timers, not pooled-connection eviction timers.
// Avoid stale pool timer handles surviving across per-test fake-clock resets.
pool.options.idleTimeoutMillis = 0;
const ROOT = '/lease-fixture/private/coursebound';
const actor = { id: randomUUID(), role: 'instructor' };
const old = () => Date.now() - 3 * 60 * 60 * 1000;
let cleanup: () => Promise<void>, inventory: TemporaryObject[], removed: string[];
let removeBehavior: typeof courseStorage.removeGeneration;
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}
async function version(input: Partial<typeof versions.$inferInsert> = {}) {
  const resourceId = input.resourceId ?? `fixture-${randomUUID()}`;
  await db.insert(resources).values({ id: resourceId, title: 'Synthetic source', kind: 'Attachment' }).onConflictDoNothing();
  const [v] = await db.insert(versions).values({ id: randomUUID(), resourceId, number: 1, name: 'fixture',
    size: 4, contentType: 'text/plain', uploadExpiresAt: new Date(Date.now() + FILE_UPLOAD_TTL_MS), ...input }).returning();
  return v;
}
async function row(id: string) { return (await db.select().from(versions).where(eq(versions.id, id)))[0]; }
function sealed(id: string, text: string | null = 'note') {
  return { objectPath: `${ROOT}/versions/${id}/${randomUUID()}`, generation: '1', sha256: 'synthetic', text, pdf: null };
}
function object(objectPath: string): TemporaryObject {
  return { objectPath, generation: '1', createdAt: old(), updatedAt: old() };
}
function pdf() {
  const text = 'BT /F1 12 Tf 50 700 Td (Synthetic proof source: define the induction hypothesis clearly.) Tj ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let bytes = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((o, i) => { offsets.push(bytes.length); bytes += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = bytes.length;
  return Buffer.from(`${bytes}xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
}
function clock(t: TestContext) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  t.after(() => t.mock.timers.reset());
}
function watchRenewals() {
  const real = uploadLeaseStore.renew;
  let next = deferred<Date>();
  const renew = mock.method(uploadLeaseStore, 'renew', async (...args: Parameters<typeof real>) => {
    const date = await real(...args);
    next.resolve(date);
    return date;
  });
  return {
    renew,
    async tick(t: TestContext) {
      next = deferred<Date>();
      t.mock.timers.tick(FILE_LEASE_RENEW_MS);
      await next.promise;
      await turn(); // let the heartbeat arm its next single-flight timer
    },
  };
}
before(async () => { cleanup = await startAuthTestSchema(); });
beforeEach(async () => {
  mock.restoreAll(); syncBuiltinESMExports();
  await db.delete(pages); await db.delete(versions); await db.delete(resources);
  await db.delete(runs); await db.delete(state);
  inventory = []; removed = [];
  mock.method(storageClient, 'bucket', (() => { throw new Error('Unexpected real storage request'); }) as never);
  mock.method(courseStorage, 'listTemporary', async (kind: string) => ({ objects: kind === 'versions' ? inventory : [], cursor: null }));
  removeBehavior = async (path: string) => { removed.push(path); return 'deleted'; };
  mock.method(courseStorage, 'removeGeneration', (...args: Parameters<typeof courseStorage.removeGeneration>) => removeBehavior(...args));
});
after(async () => { mock.restoreAll(); syncBuiltinESMExports(); if (cleanup) await cleanup(); });

test('ownership uses the exact cleanup expiry boundary but never authorizes an ambiguous lease', () => {
  const leaseId = randomUUID(), now = Date.now(), v = { leaseId, leasedAt: new Date(now) };
  assert.equal(ownsFileLease(v, leaseId, now + FILE_LEASE_MS - 1), true);
  assert.equal(ownsFileLease(v, leaseId, now + FILE_LEASE_MS), false);
  assert.equal(ownsFileLease(v, randomUUID(), now), false);
  assert.equal(ownsFileLease({ leaseId, leasedAt: null }, leaseId, now), false);
});

test('renewal changes only the current lease timestamp, not revision or ticket expiry', async () => {
  const leaseId = randomUUID(), v = await version({ leaseId, leasedAt: new Date(Date.now() - FILE_LEASE_RENEW_MS),
    uploadExpiresAt: new Date(old()) });
  const date = await uploadLeaseStore.renew(v.id, v.resourceId, leaseId, new AbortController().signal);
  const renewed = await row(v.id);
  assert.equal(renewed.leasedAt!.getTime(), date.getTime());
  assert.equal(renewed.revision, v.revision); assert.equal(renewed.leaseId, leaseId);
  assert.equal(renewed.uploadExpiresAt!.getTime(), v.uploadExpiresAt!.getTime());
});

test('renewal cannot revive expired, ambiguous, superseded, finished or archived work', async t => {
  for (const change of [
    { leasedAt: new Date(Date.now() - FILE_LEASE_MS) }, { leasedAt: null }, { leaseId: randomUUID() },
    { objectPath: `${ROOT}/retained`, status: 'ready' }, { status: 'archived' }, { builtin: true },
  ]) await t.test(JSON.stringify(Object.keys(change)), async () => {
    const leaseId = randomUUID(), v = await version({ leaseId, leasedAt: new Date(), ...change });
    await assert.rejects(uploadLeaseStore.renew(v.id, v.resourceId, leaseId, new AbortController().signal), /superseded|lease expired/);
    assert.equal((await row(v.id)).leasedAt?.getTime(), v.leasedAt?.getTime());
  });
  const leaseId = randomUUID(), v = await version({ leaseId, leasedAt: new Date() });
  await db.update(resources).set({ deletedAt: new Date() }).where(eq(resources.id, v.resourceId));
  await assert.rejects(uploadLeaseStore.renew(v.id, v.resourceId, leaseId, new AbortController().signal), /archived/);
});

for (const contentType of ['video/mp4', 'application/pdf']) {
  test(`${contentType} verification survives multiple lease periods and concurrent cleanup without another PUT`, async t => {
    clock(t);
    const v = await version({ contentType, size: contentType === 'video/mp4' ? 524288000 : 50000000 });
    const result = { ...sealed(v.id, null), pdf: contentType === 'application/pdf' ? pdf() : null };
    const entered = deferred(), release = deferred();
    inventory = [object(result.objectPath)];
    const renewals = watchRenewals();
    mock.method(courseStorage, 'seal', async (_id: string, _owner: string, size: number) => {
      assert.equal(size, v.size); entered.resolve(); await release.promise;
      return result;
    });
    const completion = completeFileUpload(actor, v.id, { expectedAccountId: actor.id, expectedRevision: v.revision });
    await entered.promise;
    // The original ticket and cleanup grace may expire while validation runs.
    await db.update(versions).set({ uploadExpiresAt: new Date(old()) }).where(eq(versions.id, v.id));
    for (let i = 0; i < 12; i++) {
      await renewals.tick(t);
      assert.equal((await cleanupCourseFiles()).leased, 1);
      assert.equal((await row(v.id)).revision, v.revision);
    }
    release.resolve();
    const completed = await completion;
    assert.equal(completed.status, contentType === 'application/pdf' ? 'uploaded' : 'ready');
    assert.equal(completed.revision, v.revision + 1);
    assert.equal(completed.pageCount, contentType === 'application/pdf' ? 1 : 0);
    assert.equal((await row(v.id)).leaseId, null);
    const calls = renewals.renew.mock.callCount();
    t.mock.timers.tick(FILE_LEASE_MS * 2); await turn();
    assert.equal(renewals.renew.mock.callCount(), calls);
    assert.equal((await cleanupCourseFiles()).retained, 1); assert.deepEqual(removed, []);
  });
}

test('lease-store failure aborts waiting verification promptly and stops all subsequent heartbeats', async t => {
  clock(t);
  const v = await version(), entered = deferred(), late = deferred<ReturnType<typeof sealed>>();
  let signal!: AbortSignal;
  mock.method(courseStorage, 'seal', async (_id: string, _owner: string, _size: number, _type: string, input?: AbortSignal) => {
    signal = input!; entered.resolve(); return late.promise;
  });
  const renew = mock.method(uploadLeaseStore, 'renew', async () => { throw new Error('Private database details'); });
  const completion = completeFileUpload(actor, v.id, { expectedAccountId: actor.id, expectedRevision: v.revision });
  const rejected = assert.rejects(completion, { status: 503, message: /lease could not be renewed/ });
  await entered.promise;
  t.mock.timers.tick(FILE_LEASE_RENEW_MS); await rejected;
  assert.equal(signal.aborted, true);
  assert.equal((await row(v.id)).leaseId, null); assert.equal((await row(v.id)).objectPath, null);
  late.resolve(sealed(v.id)); // even a non-cancellable provider's late success is ignored
  t.mock.timers.tick(FILE_LEASE_MS * 3); await turn();
  assert.equal(renew.mock.callCount(), 1); assert.equal((await row(v.id)).objectPath, null);
});

test('a stalled renewal cannot keep verification alive beyond its last confirmed deadline', async t => {
  clock(t);
  const leaseId = randomUUID(), late = deferred<Date>(), renew = mock.method(uploadLeaseStore, 'renew', () => late.promise);
  const lease = startUploadLease(randomUUID(), 'synthetic', leaseId, new Date());
  const rejected = assert.rejects(lease.run(() => new Promise<never>(() => {})), /lease expired/);
  t.mock.timers.tick(FILE_LEASE_RENEW_MS); await turn();
  t.mock.timers.tick(FILE_LEASE_MS - FILE_LEASE_RENEW_MS); await rejected;
  assert.equal(lease.signal.aborted, true);
  late.resolve(new Date()); await turn();
  t.mock.timers.tick(FILE_LEASE_MS * 2); await turn();
  assert.equal(renew.mock.callCount(), 1);
});

test('stopping while renewal waits on a row lock prevents a late renewal write', async () => {
  const leaseId = randomUUID(), v = await version({ leaseId, leasedAt: new Date(Date.now() - 1000) });
  const locked = deferred(), release = deferred();
  const locker = db.transaction(async tx => {
    await tx.select().from(versions).where(eq(versions.id, v.id)).for('update');
    locked.resolve(); await release.promise;
  });
  await locked.promise;
  const controller = new AbortController();
  const pending = uploadLeaseStore.renew(v.id, v.resourceId, leaseId, controller.signal);
  const rejected = assert.rejects(pending, /abort/i);
  controller.abort(); release.resolve();
  await locker; await rejected;
  assert.equal((await row(v.id)).leasedAt!.getTime(), v.leasedAt!.getTime());
});

for (const rollback of [false, true]) {
  test(`cleanup's deletion fences a queued renewal${rollback ? ' even if its transaction rolls back' : ''}`, async () => {
    const leaseId = randomUUID(), v = await version({ leaseId, leasedAt: new Date(old()), uploadExpiresAt: new Date(old()) });
    inventory = [object(sealed(v.id).objectPath)];
    const deleting = deferred(), release = deferred();
    removeBehavior = async (path: string) => {
      removed.push(path); deleting.resolve(); await release.promise;
      if (rollback) throw new Error('Simulated interruption after storage deletion');
      return 'deleted';
    };
    const sweep = cleanupCourseFiles(); await deleting.promise;
    const pending = uploadLeaseStore.renew(v.id, v.resourceId, leaseId, new AbortController().signal);
    const rejected = assert.rejects(pending, /superseded|lease expired/);
    release.resolve(); await sweep; await rejected;
    assert.equal(removed.length, 1); assert.equal((await row(v.id)).objectPath, null);
    assert.equal((await row(v.id)).leasedAt?.getTime(), rollback ? v.leasedAt!.getTime() : undefined);
  });
}

test('a replacement worker owns the lease; old renewal, late success and failure cannot overwrite it', async t => {
  clock(t);
  const v = await version(), oldEntered = deferred(), newEntered = deferred(), oldRelease = deferred(), newRelease = deferred();
  const first = sealed(v.id, 'old'), second = sealed(v.id, 'new');
  let calls = 0;
  mock.method(courseStorage, 'seal', async () => {
    if (++calls === 1) { oldEntered.resolve(); await oldRelease.promise; return first; }
    newEntered.resolve(); await newRelease.promise; return second;
  });
  const oldCompletion = completeFileUpload(actor, v.id, { expectedAccountId: actor.id, expectedRevision: v.revision });
  const oldRejected = assert.rejects(oldCompletion, /superseded|lease expired/);
  await oldEntered.promise;
  const oldLease = (await row(v.id)).leaseId!;
  // Simulate a paused process: move time without executing its timers.
  t.mock.timers.setTime(Date.now() + FILE_LEASE_MS);
  const newCompletion = completeFileUpload(actor, v.id, { expectedAccountId: actor.id, expectedRevision: v.revision });
  await newEntered.promise;
  const replacement = await row(v.id); assert.notEqual(replacement.leaseId, oldLease);
  await assert.rejects(uploadLeaseStore.renew(v.id, v.resourceId, oldLease, new AbortController().signal), /superseded/);
  t.mock.timers.tick(0); await oldRejected;
  assert.equal((await row(v.id)).leaseId, replacement.leaseId);
  assert.equal((await row(v.id)).revision, v.revision);
  newRelease.resolve(); await newCompletion;
  oldRelease.resolve(); await turn();
  const current = await row(v.id);
  assert.equal(current.objectPath, second.objectPath); assert.equal(current.status, 'ready');
  assert.equal(current.revision, v.revision + 1);
  assert.equal((await db.select().from(pages).where(eq(pages.versionId, v.id)))[0].rawText, 'new');
});

test('archiving a resource cancels its active verification on the next heartbeat', async t => {
  clock(t);
  const v = await version(), entered = deferred(), late = deferred<ReturnType<typeof sealed>>();
  mock.method(courseStorage, 'seal', async () => { entered.resolve(); return late.promise; });
  const complete = completeFileUpload(actor, v.id, { expectedAccountId: actor.id, expectedRevision: v.revision });
  const rejected = assert.rejects(complete, /archived/);
  await entered.promise;
  await db.update(resources).set({ deletedAt: new Date() }).where(eq(resources.id, v.resourceId));
  t.mock.timers.tick(FILE_LEASE_RENEW_MS); await rejected;
  late.resolve(sealed(v.id)); await turn();
  assert.equal((await row(v.id)).objectPath, null);
});

test('killing a real verification process stops renewals and lets cleanup reclaim only its unbound bytes', async t => {
  const v = await version(), result = sealed(v.id);
  const history = await version({ resourceId: v.resourceId, number: 2, status: 'archived',
    objectPath: sealed(v.id).objectPath, generation: '1', publishedAt: new Date(), reviewedAt: new Date(), pageCount: 1 });
  await db.insert(pages).values({ id: `cf-${history.id}-p1`, versionId: history.id, page: 1, rawText: 'Historical edition' });
  inventory = [object(result.objectPath), object(history.objectPath!)];
  const schema = (await db.execute<{ current_schema: string }>('select current_schema()')).rows[0].current_schema;
  const child = childProcess.spawn(process.execPath, [...process.execArgv,
    fileURLToPath(new URL('./test-support/course-upload-lease-worker.ts', import.meta.url))],
  { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], env: { ...process.env, COURSE_UPLOAD_TEST_SCHEMA: schema } });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  const waitMessage = async (expected: string) => {
    const [message] = await Promise.race([once(child, 'message'), once(child, 'exit').then(() => { throw new Error('Fixture worker exited unexpectedly'); })]);
    assert.equal((message as { type: string }).type, expected);
  };
  const started = waitMessage('started');
  child.send({ type: 'start', id: v.id, actor, revision: v.revision, now: Date.now() });
  await started;
  const renewed = waitMessage('renewed'); child.send({ type: 'tick' }); await renewed;
  const live = await row(v.id); assert.ok(live.leaseId);
  const exited = once(child, 'exit'); child.kill('SIGKILL'); await exited;
  t.mock.timers.enable({ apis: ['Date'], now: live.leasedAt!.getTime() + FILE_LEASE_MS });
  t.after(() => t.mock.timers.reset());
  await db.update(versions).set({ uploadExpiresAt: new Date(old()) }).where(eq(versions.id, v.id));
  assert.equal((await row(v.id)).leasedAt!.getTime(), live.leasedAt!.getTime());
  const sweep = await cleanupCourseFiles();
  assert.equal(sweep.deletedSealed, 1); assert.equal(sweep.retained, 1);
  assert.equal((await row(v.id)).leaseId, null); assert.equal((await row(v.id)).status, 'failed');
  assert.equal((await row(history.id)).objectPath, history.objectPath);
  assert.equal((await db.select().from(pages).where(eq(pages.versionId, history.id)))[0].rawText, 'Historical edition');
});

test('PDF extraction kills its subprocess when verification loses its lease', async () => {
  const realSpawn = childProcess.spawn;
  let child!: ReturnType<typeof realSpawn>;
  mock.method(childProcess, 'spawn', ((_command: unknown, _args: unknown, options: object) => {
    child = realSpawn(process.execPath, ['-e', 'process.stdin.resume(); setInterval(() => {}, 1000)'], options);
    return child;
  }) as never);
  syncBuiltinESMExports();
  const controller = new AbortController(), reason = uploadLeaseLost();
  const pending = extractPdf(Buffer.from('%PDF-synthetic'), controller.signal);
  const rejected = assert.rejects(pending, reason);
  await once(child, 'spawn');
  const exit = new Promise<string | null>(resolve => child.once('exit', (_code, signal) => resolve(signal)));
  controller.abort(reason); await rejected;
  assert.equal(await exit, 'SIGKILL');
});
