import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, pool, usersTable } from '@workspace/db';
import { courseFileManifest } from '../lib/course-file-data';
import { requestFileUpload, completeFileUpload, publishFileVersion } from '../lib/course-file-writes';
import { logger } from '../lib/logger';
import { courseStorage } from '../lib/course-storage';

const ORIGINAL_SHA256 = 'b4f460d0095625172f930baf7cb8273d2edff143bf38d13132772851f6b8e47c';

/** Explicit owner operation; uses an existing instructor, never creates a session or bypasses login. */
async function run() {
  const [andrewId, path, confirm] = process.argv.slice(2);
  if (!andrewId || !path || confirm !== '--publish') throw new Error('Specify the owner-authorized instructor, original file, and --publish.');
  const [user] = await db.select().from(usersTable).where(eq(usersTable.andrewId, andrewId));
  if (!user || user.role !== 'instructor' || !user.passwordHash) throw new Error('An activated, owner-authorized instructor is required.');
  const actor = { id: user.id, role: user.role };
  const manifest = await courseFileManifest(true);
  const resource = manifest.resources.find(r => r.id === 'supp-latex-proofwriting');
  if (path === '--stored-original' && resource?.deleted) {
    logger.info('The instructor archived this recording; preserving that decision'); return;
  }
  if (!resource || resource.deleted) throw new Error('Restore the original video resource first.');
  // Merge setup must not override a subsequent publication or an instructor's deliberate rollback.
  if (path === '--stored-original' && resource.versions.some(v => !v.builtin && v.publishedAt)) {
    logger.info('A stored recording was already published; preserving the instructor selection'); return;
  }
  let size: number, sha256: string, source: () => ReturnType<typeof createReadStream>;
  if (path === '--stored-original') {
    const objectPath = `${process.env.PRIVATE_OBJECT_DIR!.replace(/\/+$/, '')}/coursebound/migration-sources/latex-proofwriting-${ORIGINAL_SHA256}.mp4`;
    const [metadata] = await courseStorage.file(objectPath).getMetadata();
    if (metadata.metadata?.sha256 !== ORIGINAL_SHA256) throw new Error('The preserved original does not match.');
    size = Number(metadata.size); sha256 = ORIGINAL_SHA256;
    source = () => courseStorage.file(objectPath, String(metadata.generation)).createReadStream() as ReturnType<typeof createReadStream>;
  } else {
    const hash = createHash('sha256');
    for await (const data of createReadStream(path)) hash.update(data);
    sha256 = hash.digest('hex'); size = (await stat(path)).size;
    source = () => createReadStream(path);
  }
  const active = resource.versions.find(v => v.id === resource.activeVersionId);
  if (active?.sha256 === sha256 && active.publishedAt) {
    logger.info({ versionId: active.id }, 'This exact recording is already published'); return;
  }
  const ticket = await requestFileUpload(actor, {
    expectedAccountId: actor.id, resourceId: resource.id, expectedResourceRevision: resource.revision,
    title: 'LaTeX Proofwriting Session', description: 'A recorded session on LaTeX and proof writing. Watch the original recording in the embedded player.',
    name: 'Latex_Proofwriting_Session_1794084969676.mp4', contentType: 'video/mp4', size,
  });
  const uploaded = await fetch(ticket.uploadURL, {
    method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: source() as unknown as NonNullable<RequestInit['body']>,
    duplex: 'half',
  } as RequestInit);
  if (!uploaded.ok) throw new Error('The private upload failed.');
  const version = await completeFileUpload(actor, ticket.version.id, { expectedAccountId: actor.id, expectedRevision: ticket.version.revision });
  if (version.sha256 !== sha256) throw new Error('Stored bytes differ from the original. Nothing was published.');
  const published = await publishFileVersion(actor, version.id, {
    expectedAccountId: actor.id, expectedRevision: version.revision, expectedManifestRevision: manifest.revision,
  });
  if (JSON.stringify(published.layout) !== JSON.stringify(manifest.layout)) throw new Error('The course layout unexpectedly changed.');
  logger.info({ versionId: version.id, size: version.size, sha256 }, 'Original recording published through the course version flow; layout unchanged');
}
run().catch(() => { logger.error('Recording migration stopped. Inspect version state before retrying; no permissions were changed.'); process.exitCode = 1; }).finally(() => pool.end());
