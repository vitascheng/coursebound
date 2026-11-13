import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { courseStorage, storageConfigured } from '../lib/course-storage';
import { logger } from '../lib/logger';

/** Owner-operated source backup only. Does not create roles, versions or publication grants. */
async function run() {
  const path = process.argv[2];
  if (!path || !storageConfigured()) throw new Error('Provide the original MP4 and configure private App Storage.');
  const size = (await stat(path)).size;
  const hash = createHash('sha256');
  let prefix = Buffer.alloc(0);
  for await (const data of createReadStream(path)) {
    const bytes = Buffer.from(data);
    hash.update(bytes);
    if (prefix.length < 8) prefix = Buffer.concat([prefix, bytes]).subarray(0, 8);
  }
  if (prefix.subarray(4, 8).toString() !== 'ftyp') throw new Error('The original is not an MP4.');
  const sha256 = hash.digest('hex');
  const objectPath = `${process.env.PRIVATE_OBJECT_DIR!.replace(/\/+$/, '')}/coursebound/migration-sources/latex-proofwriting-${sha256}.mp4`;
  const file = courseStorage.file(objectPath);
  const [exists] = await file.exists();
  if (!exists) {
    await pipeline(createReadStream(path), file.createWriteStream({
      resumable: true, validation: 'crc32c', preconditionOpts: { ifGenerationMatch: 0 },
      metadata: { contentType: 'video/mp4', metadata: { sha256, purpose: 'unpublished-original-backup' } },
    }));
  }
  const [metadata] = await file.getMetadata();
  if (Number(metadata.size) !== size || metadata.metadata?.sha256 !== sha256) throw new Error('Stored source metadata does not match the original.');
  logger.info({ size, sha256, generation: metadata.generation }, 'Original recording preserved privately; not published');
}
run().catch(() => { logger.error('Original backup failed. No roles or course publication were changed.'); process.exitCode = 1; });
