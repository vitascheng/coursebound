import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { createHash, randomUUID } from 'node:crypto';
import { PassThrough, Readable } from 'node:stream';
import { courseStorage, storageClient } from './course-storage';

process.env.PRIVATE_OBJECT_DIR = '/cancellation-fixture/private';
process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID = 'cancellation-fixture';
const bytes = Buffer.from('Synthetic source notes.');
const generation = '9007199254740993123';
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(r => { resolve = r; });
  return { promise, resolve };
}
function install(read: () => Readable, copy: () => Promise<void> = async () => {}) {
  let finalMetadata = 0, copies = 0;
  const bucket = mock.method(storageClient, 'bucket', ((bucketName: string) => {
    assert.equal(bucketName, 'cancellation-fixture');
    return { file: (name: string, options?: { generation: string }) => {
      const staging = name.includes('/staging/');
      return {
        getMetadata: async () => {
          if (!staging) finalMetadata++;
          return [{ size: String(bytes.length), contentType: 'text/plain', generation }];
        },
        createReadStream: () => { assert.equal(options?.generation, generation); return read(); },
        copy: async (_destination: unknown, options: { preconditionOpts: { ifGenerationMatch: number } }) => {
          assert.equal(options.preconditionOpts.ifGenerationMatch, 0);
          copies++; await copy();
        },
        setMetadata: async () => { finalMetadata++; },
      };
    } };
  }) as never);
  const remove = mock.method(courseStorage, 'removeGeneration', async () => { throw new Error('Only maintenance may remove staging'); });
  return { bucket, remove, counts: () => ({ finalMetadata, copies }) };
}
beforeEach(() => { mock.restoreAll(); });
afterEach(() => { mock.restoreAll(); });

test('pre-cancelled verification never opens storage', async () => {
  const storage = install(() => Readable.from([bytes])), controller = new AbortController();
  controller.abort(new Error('Lease invalidated'));
  await assert.rejects(courseStorage.seal(randomUUID(), 'owner', bytes.length, 'text/plain', controller.signal), /Lease invalidated/);
  assert.equal(storage.bucket.mock.callCount(), 0);
});

test('lease loss destroys an in-progress hash/download stream without copying bytes', async () => {
  const entered = deferred(), stream = new PassThrough(), controller = new AbortController();
  const storage = install(() => { entered.resolve(); return stream; });
  const pending = courseStorage.seal(randomUUID(), 'owner', bytes.length, 'text/plain', controller.signal);
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  await entered.promise; stream.write(bytes.subarray(0, 5));
  controller.abort(); await rejected;
  assert.equal(stream.destroyed, true);
  assert.deepEqual(storage.counts(), { finalMetadata: 0, copies: 0 });
});

test('a copy finishing after lease loss cannot continue sealing or remove a new worker staging input', async () => {
  const entered = deferred(), release = deferred(), controller = new AbortController();
  const storage = install(() => Readable.from([bytes]), async () => { entered.resolve(); await release.promise; });
  const pending = courseStorage.seal(randomUUID(), 'owner', bytes.length, 'text/plain', controller.signal);
  const rejected = assert.rejects(pending, /Lease invalidated/);
  await entered.promise;
  controller.abort(new Error('Lease invalidated')); release.resolve(); await rejected;
  assert.deepEqual(storage.counts(), { finalMetadata: 0, copies: 1 });
  assert.equal(storage.remove.mock.callCount(), 0);
});

test('successful sealing still pins immutable bytes and leaves staging for bounded maintenance', async () => {
  const storage = install(() => Readable.from([bytes]));
  const result = await courseStorage.seal(randomUUID(), 'owner', bytes.length, 'text/plain', new AbortController().signal);
  assert.equal(result.generation, generation);
  assert.equal(result.sha256, createHash('sha256').update(bytes).digest('hex'));
  assert.equal(result.text, bytes.toString());
  assert.deepEqual(storage.counts(), { finalMetadata: 2, copies: 1 });
  assert.equal(storage.remove.mock.callCount(), 0);
});
