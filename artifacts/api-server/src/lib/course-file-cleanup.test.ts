import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, usersTable, courseFileVersions as versions, courseFileResources as resources, courseFilePages as pages, courseFileCleanupRuns as runs, courseFileCleanupState as state } from '@workspace/db';
import { startAuthTestSchema } from './auth-test-fixture';
import { cleanupCourseFiles, lastCourseFileCleanup, CLEANUP_PAGE_SIZE, CLEANUP_AUDIT_LIMIT } from './course-file-cleanup';
import { courseStorage, storageClient, temporaryObjectVersion, type TemporaryObject, type TemporaryObjectKind } from './course-storage';
import { activeFileLease, FILE_CLEANUP_GRACE_MS, FILE_LEASE_MS, FILE_UPLOAD_TTL_MS, uploadWindowClosed } from './course-upload-policy';
import { completeFileUpload, requestFileUpload } from './course-file-writes';

// Only synthetic storage locations; no test can reach a real bucket.
process.env.PRIVATE_OBJECT_DIR = '/cleanup-fixture/private';
process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID = 'cleanup-fixture';
const ROOT = '/cleanup-fixture/private/coursebound';
const actor = { id: randomUUID(), role: 'instructor' };
const old = () => Date.now() - 3 * 60 * 60 * 1000;
let cleanup: () => Promise<void>;
let inventory: Record<TemporaryObjectKind, TemporaryObject[]>;
let removed: { path: string; generation: string }[];
let listBehavior: typeof courseStorage.listTemporary;
let removeBehavior: typeof courseStorage.removeGeneration;
function candidate(kind: TemporaryObjectKind, id: string = randomUUID(), generation = '9007199254740993123'): TemporaryObject {
  return { objectPath: `${ROOT}/${kind}/${id}${kind === 'versions' ? `/${randomUUID()}` : ''}`, generation, createdAt: old(), updatedAt: old() };
}
async function version(input: Partial<typeof versions.$inferInsert> = {}) {
  const resourceId = input.resourceId ?? `fixture-${randomUUID()}`;
  await db.insert(resources).values({ id: resourceId, title: 'Synthetic source', kind: 'Attachment' }).onConflictDoNothing();
  const [row] = await db.insert(versions).values({
    id: randomUUID(), resourceId, number: 1, title: 'Synthetic source', name: 'fixture.txt',
    contentType: 'text/plain', size: 4, createdAt: new Date(old()), uploadExpiresAt: new Date(old()),
    ...input,
  }).returning();
  return row;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}
function installStorage() {
  mock.method(storageClient, 'bucket', (() => { throw new Error('Unexpected real storage request'); }) as never);
  listBehavior = async (kind: TemporaryObjectKind, cursor: string | null, limit: number) => {
    assert.equal(limit, CLEANUP_PAGE_SIZE);
    const offset = Number(cursor ?? 0), objects = inventory[kind].slice(offset, offset + limit);
    return { objects, cursor: offset + limit < inventory[kind].length ? String(offset + limit) : null };
  };
  removeBehavior = async (path: string, generation: string) => {
    removed.push({ path, generation }); return 'deleted' as const;
  };
  mock.method(courseStorage, 'listTemporary', (...args: Parameters<typeof courseStorage.listTemporary>) => listBehavior(...args));
  mock.method(courseStorage, 'removeGeneration', (...args: Parameters<typeof courseStorage.removeGeneration>) => removeBehavior(...args));
}
before(async () => {
  cleanup = await startAuthTestSchema();
  await db.insert(usersTable).values({ id: actor.id, role: 'instructor' });
});
beforeEach(async () => {
  mock.restoreAll();
  await db.delete(pages); await db.delete(versions); await db.delete(resources);
  await db.delete(runs); await db.delete(state);
  inventory = { staging: [], versions: [] }; removed = [];
  installStorage();
});
after(async () => { mock.restoreAll(); if (cleanup) await cleanup(); });

test('ticket deadline plus grace is exact; ambiguous and current processing leases fail closed', () => {
  const createdAt = new Date(old()), uploadExpiresAt = new Date(createdAt.getTime() + FILE_UPLOAD_TTL_MS);
  const boundary = uploadExpiresAt.getTime() + FILE_CLEANUP_GRACE_MS;
  assert.equal(uploadWindowClosed({ createdAt, uploadExpiresAt }, boundary - 1), false);
  assert.equal(uploadWindowClosed({ createdAt, uploadExpiresAt }, boundary), true);
  assert.equal(uploadWindowClosed({ createdAt, uploadExpiresAt: null }, boundary), true);
  assert.equal(activeFileLease({ leaseId: randomUUID(), leasedAt: null }, Date.now()), true);
  assert.equal(activeFileLease({ leaseId: randomUUID(), leasedAt: new Date() }, Date.now()), true);
  assert.equal(activeFileLease({ leaseId: randomUUID(), leasedAt: new Date(Date.now() - FILE_LEASE_MS) }, Date.now()), false);
});

test('expired staging, unknown staging and an interrupted sealed copy are collected without deleting rows', async () => {
  const stale = await version({ leaseId: randomUUID(), leasedAt: new Date(old()) });
  inventory.staging = [candidate('staging', stale.id), candidate('staging')];
  inventory.versions = [candidate('versions', stale.id), candidate('versions')];
  const result = await cleanupCourseFiles();
  assert.equal(result.status, 'completed'); assert.equal(result.deletedStaging, 2); assert.equal(result.deletedSealed, 2);
  assert.equal(removed.length, 4);
  assert.ok(removed.every(o => o.generation === '9007199254740993123'));
  const [row] = await db.select().from(versions).where(eq(versions.id, stale.id));
  assert.equal(row.status, 'failed'); assert.equal(row.leaseId, null); assert.equal(row.objectPath, null);
  assert.match(row.error!, /Start a new upload/);
  await assert.rejects(completeFileUpload(actor, stale.id, { expectedAccountId: actor.id, expectedRevision: row.revision }), /ticket has expired/);
  const last = await lastCourseFileCleanup();
  assert.equal(last?.result.deletedSealed, 2);
});

test('unexpired tickets, recent/late PUTs, unknown metadata and active processing are preserved', async () => {
  const live = await version({ leaseId: randomUUID(), leasedAt: new Date() });
  const ticket = await version({ uploadExpiresAt: new Date(Date.now() + FILE_UPLOAD_TTL_MS) });
  const legacy = await version({ uploadExpiresAt: null });
  const late = candidate('staging', legacy.id); late.updatedAt = Date.now() - FILE_CLEANUP_GRACE_MS;
  const young = candidate('versions'); young.createdAt = young.updatedAt = Date.now();
  const missingMetadata = candidate('versions'); missingMetadata.generation = '';
  inventory.staging = [candidate('staging', live.id), candidate('staging', ticket.id), late];
  inventory.versions = [candidate('versions', live.id), young, missingMetadata];
  const result = await cleanupCourseFiles();
  assert.equal(result.leased, 2); assert.equal(result.tooYoung, 3); assert.equal(result.ignored, 1);
  assert.equal(removed.length, 0);
});

test('all bound generations, archived textbook editions, pages and historical source bindings survive', async () => {
  for (const [i, status] of ['published', 'archived', 'failed', 'ready'].entries()) {
    const id = randomUUID(), sealed = candidate('versions', id);
    await version({ id, resourceId: 'textbook', number: i + 1, status, objectPath: sealed.objectPath, generation: '1',
      publishedAt: new Date(old()), reviewedAt: new Date(old()), pageCount: 1 });
    await db.insert(pages).values({ id: `cf-${id}-p1`, versionId: id, page: 1, rawText: 'Retained historical source' });
    inventory.versions.push(sealed); // A different listed generation also stays.
  }
  await db.update(resources).set({ deletedAt: new Date() }).where(eq(resources.id, 'textbook'));
  const result = await cleanupCourseFiles();
  assert.equal(result.retained, 4); assert.equal(removed.length, 0);
  assert.equal((await db.select().from(pages)).length, 4);
  assert.equal((await db.select().from(versions)).length, 4);
});

test('bindings are checked across versions, not inferred only from the path version ID', async () => {
  const orphanLooking = candidate('versions');
  await version({ objectPath: orphanLooking.objectPath, generation: orphanLooking.generation, status: 'archived' });
  inventory.versions = [orphanLooking];
  assert.equal((await cleanupCourseFiles()).retained, 1);
  assert.equal(removed.length, 0);
});

test('strict private namespaces reject malformed, foreign, future and non-course keys', async () => {
  const valid = candidate('versions'), foreign = { ...valid, objectPath: valid.objectPath.replace('/cleanup-fixture/', '/other-bucket/') };
  assert.equal(temporaryObjectVersion(valid.objectPath, 'versions') !== null, true);
  inventory.versions = [foreign, { ...valid, objectPath: `${valid.objectPath}/nested` }, { ...valid, objectPath: `${ROOT}/recordings/${randomUUID()}` },
    { ...valid, objectPath: `${ROOT}/versions/not-an-id/object` }, { ...valid, updatedAt: Date.now() + FILE_CLEANUP_GRACE_MS }];
  const result = await cleanupCourseFiles();
  assert.equal(result.ignored, 4); assert.equal(result.tooYoung, 1); assert.equal(removed.length, 0);
});

test('persisted pagination reaches orphans beyond a full page of retained objects and wraps', async () => {
  for (let i = 0; i < CLEANUP_PAGE_SIZE; i++) {
    const id = randomUUID(), obj = candidate('versions', id);
    await version({ id, objectPath: obj.objectPath, generation: obj.generation });
    inventory.versions.push(obj);
  }
  inventory.versions.push(candidate('versions'));
  const first = await cleanupCourseFiles();
  assert.equal(first.scanned, CLEANUP_PAGE_SIZE); assert.equal(first.hasMoreSealed, true); assert.equal(first.deletedSealed, 0);
  const second = await cleanupCourseFiles();
  assert.equal(second.scanned, 1); assert.equal(second.deletedSealed, 1); assert.equal(second.hasMoreSealed, false);
  const [position] = await db.select().from(state);
  assert.equal(position.sealedCursor, null);
});

test('a run is hard bounded to one page per namespace', async () => {
  inventory.staging = Array.from({ length: 70 }, () => candidate('staging'));
  inventory.versions = Array.from({ length: 70 }, () => candidate('versions'));
  const result = await cleanupCourseFiles();
  assert.equal(result.scanned, CLEANUP_PAGE_SIZE * 2);
  assert.equal(removed.length, CLEANUP_PAGE_SIZE * 2);
  assert.equal(result.hasMoreStaging && result.hasMoreSealed, true);
});

test('concurrent replicas serialize; no duplicate sweep runs while one is listing', async () => {
  const entered = deferred<void>(), release = deferred<void>();
  listBehavior = async () => { entered.resolve(); await release.promise; return { objects: [], cursor: null }; };
  const first = cleanupCourseFiles();
  await entered.promise;
  const second = await cleanupCourseFiles();
  assert.equal(second.status, 'busy');
  release.resolve(); assert.equal((await first).status, 'completed');
  assert.equal((await db.select().from(runs)).length, 1);
});

test('an active completion is not collected, and its committed path protects the next sweep', async () => {
  const v = await version({ createdAt: new Date(), uploadExpiresAt: new Date(Date.now() + FILE_UPLOAD_TTL_MS) });
  const sealed = candidate('versions', v.id), entered = deferred<void>(), release = deferred<void>();
  inventory.versions = [sealed];
  mock.method(courseStorage, 'seal', async () => {
    entered.resolve(); await release.promise;
    return { objectPath: sealed.objectPath, generation: sealed.generation, sha256: 'fixture', pdf: null, text: 'note' };
  });
  const completion = completeFileUpload(actor, v.id, { expectedAccountId: actor.id, expectedRevision: v.revision });
  await entered.promise;
  // Even an expired upload deadline must not revoke a live verification lease.
  await db.update(versions).set({ uploadExpiresAt: new Date(old()) }).where(eq(versions.id, v.id));
  assert.equal((await cleanupCourseFiles()).leased, 1);
  release.resolve(); await completion;
  assert.equal((await cleanupCourseFiles()).retained, 1);
  assert.equal(removed.length, 0);
});

for (const rollback of [false, true]) {
  test(`a paused worker cannot publish collected bytes${rollback ? ', even after cleanup transaction rollback' : ''}`, async () => {
    const v = await version({ createdAt: new Date(), uploadExpiresAt: new Date(Date.now() + FILE_UPLOAD_TTL_MS) });
    const sealed = candidate('versions', v.id), entered = deferred<void>(), release = deferred<void>();
    inventory.versions = [sealed];
    mock.method(courseStorage, 'seal', async () => {
      entered.resolve(); await release.promise;
      return { objectPath: sealed.objectPath, generation: sealed.generation, sha256: 'fixture', pdf: null, text: 'note' };
    });
    const completion = completeFileUpload(actor, v.id, { expectedAccountId: actor.id, expectedRevision: v.revision });
    const rejection = assert.rejects(completion, /superseded|lease expired/);
    await entered.promise;
    await db.update(versions).set({ leasedAt: new Date(old()), uploadExpiresAt: new Date(old()) }).where(eq(versions.id, v.id));
    if (rollback) removeBehavior = async (path: string, generation: string) => {
      removed.push({ path, generation });
      // Model process/storage failure AFTER the irreversible object deletion.
      throw new Error('Interrupted after deletion');
    };
    const swept = await cleanupCourseFiles();
    assert.equal(swept.status, rollback ? 'partial' : 'completed');
    release.resolve(); await rejection;
    const [row] = await db.select().from(versions).where(eq(versions.id, v.id));
    assert.equal(row.objectPath, null); assert.equal(row.status, 'failed');
    assert.equal((await db.select().from(pages)).length, 0);
    assert.ok(removed.every(o => o.generation === sealed.generation));
  });
}

test('storage errors are reduced to counts and never leak private paths, URLs or credentials', async () => {
  const secretText = `${ROOT}/sensitive?X-Goog-Signature=fixture-secret postgres://fixture-password`;
  inventory.staging = [candidate('staging'), candidate('staging')];
  let calls = 0;
  removeBehavior = async () => {
    if (++calls === 1) throw new Error(secretText);
    return 'missing' as const;
  };
  const originalList = listBehavior;
  listBehavior = async (kind: TemporaryObjectKind, cursor: string | null, limit: number) => {
    if (kind === 'versions') throw new Error(secretText);
    return originalList(kind, cursor, limit);
  };
  const result = await cleanupCourseFiles();
  assert.equal(result.status, 'partial'); assert.equal(result.errors, 2); assert.equal(result.missing, 1);
  for (const value of [result, await lastCourseFileCleanup()]) {
    const text = JSON.stringify(value);
    assert.equal(text.includes(ROOT), false); assert.equal(text.includes('fixture-secret'), false); assert.equal(text.includes('fixture-password'), false);
  }
});

test('a lost COMMIT response never triggers deletion of a successfully bound sealed object', async () => {
  const v = await version({ createdAt: new Date(), uploadExpiresAt: new Date(Date.now() + FILE_UPLOAD_TTL_MS) });
  const sealed = candidate('versions', v.id);
  inventory.versions = [sealed];
  mock.method(courseStorage, 'seal', async () => ({
    objectPath: sealed.objectPath, generation: sealed.generation, sha256: 'fixture', pdf: null, text: 'note',
  }));
  const original = db.transaction.bind(db);
  let commits = 0;
  const transaction = mock.method(db, 'transaction', (async (...args: Parameters<typeof db.transaction>) => {
    const committed = await original(...args);
    if (++commits === 2) throw new Error('Connection lost after COMMIT');
    return committed;
  }) as typeof db.transaction);
  try {
    await assert.rejects(completeFileUpload(actor, v.id, { expectedAccountId: actor.id, expectedRevision: v.revision }));
  } finally { transaction.mock.restore(); }
  const [row] = await db.select().from(versions).where(eq(versions.id, v.id));
  assert.equal(row.objectPath === sealed.objectPath, true);
  assert.equal(row.status, 'ready'); assert.equal(removed.length, 0);
  await db.update(versions).set({ uploadExpiresAt: new Date(old()) }).where(eq(versions.id, v.id));
  assert.equal((await cleanupCourseFiles()).retained, 1);
  assert.equal(removed.length, 0);
});

test('interrupted runs stay auditable and the audit history is bounded', async () => {
  const example = await cleanupCourseFiles();
  await db.insert(runs).values(Array.from({ length: CLEANUP_AUDIT_LIMIT + 3 }, () => ({
    id: randomUUID(), startedAt: new Date(old()), result: { ...example, status: 'running' as const },
  })));
  await cleanupCourseFiles();
  const audit = await db.select().from(runs);
  assert.equal(audit.length, CLEANUP_AUDIT_LIMIT);
  assert.ok(audit.some(r => r.result.status === 'interrupted' && r.finishedAt));
});

test('signing receives the exact deadline persisted before ticket issuance', async () => {
  let checked = false;
  mock.method(courseStorage, 'uploadURL', async (id: string, expiresAt?: Date) => {
    const [v] = await db.select().from(versions).where(eq(versions.id, id));
    assert.equal(v.uploadExpiresAt!.getTime(), expiresAt!.getTime()); checked = true;
    return 'https://fixture.invalid/write-only';
  });
  await requestFileUpload(actor, { expectedAccountId: actor.id, name: 'note.txt', title: 'Synthetic fixture',
    description: '', category: 'Lecture notes', size: 4, contentType: 'text/plain' });
  assert.equal(checked, true);
});

test('generation-pinned deletion keeps full precision and safely classifies replacement/missing races', async () => {
  mock.restoreAll();
  const generation = '9007199254740993123';
  let code = 0, calls = 0;
  mock.method(storageClient, 'bucket', ((bucket: string) => {
    assert.equal(bucket === 'cleanup-fixture', true);
    return { file: (_name: string, options: { generation: string }) => {
      assert.equal(options.generation, generation);
      return { delete: async (precondition: { ifGenerationMatch: string }) => {
        assert.equal(precondition.ifGenerationMatch, generation); calls++;
        if (code) throw Object.assign(new Error('private provider details'), { code });
      } };
    } };
  }) as never);
  const obj = candidate('staging');
  assert.equal(await courseStorage.removeGeneration(obj.objectPath, generation), 'deleted');
  code = 404; assert.equal(await courseStorage.removeGeneration(obj.objectPath, generation), 'missing');
  code = 412; assert.equal(await courseStorage.removeGeneration(obj.objectPath, generation), 'changed');
  code = 403; await assert.rejects(courseStorage.removeGeneration(obj.objectPath, generation));
  await assert.rejects(courseStorage.removeGeneration(obj.objectPath, ''));
  assert.equal(calls, 4);
});

test('storage listing stays scoped and paginated and includes noncurrent generations', async () => {
  mock.restoreAll();
  const obj = candidate('versions');
  mock.method(storageClient, 'bucket', (() => ({ getFiles: async (options: Record<string, unknown>) => {
    assert.equal(options.prefix, 'private/coursebound/versions/');
    assert.equal(options.versions, true); assert.equal(options.autoPaginate, false);
    assert.equal(options.maxResults, CLEANUP_PAGE_SIZE); assert.equal(options.pageToken, 'opaque-fixture-cursor');
    return [[{ name: obj.objectPath.split('/').slice(2).join('/'), metadata: { generation: obj.generation,
      timeCreated: new Date(obj.createdAt).toISOString(), updated: new Date(obj.updatedAt).toISOString() } }], { pageToken: 'next-fixture-cursor' }];
  } })) as never);
  const listed = await courseStorage.listTemporary('versions', 'opaque-fixture-cursor', CLEANUP_PAGE_SIZE);
  assert.equal(listed.cursor, 'next-fixture-cursor');
  assert.equal(listed.objects[0].objectPath === obj.objectPath, true);
  assert.equal(listed.objects[0].generation, obj.generation);
});
