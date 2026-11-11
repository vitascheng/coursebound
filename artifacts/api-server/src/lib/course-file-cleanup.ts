import { randomUUID } from 'node:crypto';
import { desc, eq, isNull, sql } from 'drizzle-orm';
import { db, pool, courseFileVersions as versions, courseFileCleanupState as state, courseFileCleanupRuns as runs, type CourseFileCleanupResult } from '@workspace/db';
import { courseStorage, storageConfigured, temporaryObjectVersion, type TemporaryObject, type TemporaryObjectKind } from './course-storage';
import { activeFileLease, FILE_CLEANUP_GRACE_MS, FILE_UPLOAD_TTL_MS, uploadWindowClosed } from './course-upload-policy';

export const CLEANUP_PAGE_SIZE = 25;
export const CLEANUP_AUDIT_LIMIT = 100;
const LOCK = [128128, 7] as const;
type Disposition = 'deleted' | 'missing' | 'changed' | 'retained' | 'leased' | 'tooYoung' | 'ignored';

function summary(): CourseFileCleanupResult {
  return { runId: randomUUID(), status: 'running', scanned: 0, deletedStaging: 0, deletedSealed: 0,
    missing: 0, changed: 0, retained: 0, leased: 0, tooYoung: 0, ignored: 0, errors: 0,
    hasMoreStaging: false, hasMoreSealed: false };
}

async function collect(candidate: TemporaryObject, kind: TemporaryObjectKind): Promise<Disposition> {
  const id = temporaryObjectVersion(candidate.objectPath, kind);
  if (!id || !/^[1-9]\d*$/.test(candidate.generation) ||
      !Number.isFinite(candidate.createdAt) || !Number.isFinite(candidate.updatedAt)) return 'ignored';
  const now = Date.now();
  // Unknown/legacy tickets have no provable signing deadline. Wait a whole
  // ticket lifetime from the latest object timestamp as well as the grace.
  if (Math.max(candidate.createdAt, candidate.updatedAt) + FILE_UPLOAD_TTL_MS + FILE_CLEANUP_GRACE_MS > now) return 'tooYoung';
  return db.transaction(async tx => {
    await tx.execute(sql`set local lock_timeout = '2s'`);
    const [v] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
    if (v && activeFileLease(v, Date.now())) return 'leased';
    if (v && !uploadWindowClosed(v, Date.now())) return 'tooYoung';
    // Protect ALL bindings, not just the current generation/edition or the
    // active resource. Archived/failed/deleted resources are still retained.
    const [binding] = await tx.select({ id: versions.id }).from(versions).where(eq(versions.objectPath, candidate.objectPath)).limit(1);
    if (binding) return 'retained';
    if (v && !v.objectPath && !v.builtin && ['pending_upload', 'failed'].includes(v.status)) {
      // Fence stale completion workers; never remove version/page/source rows.
      await tx.update(versions).set({ leaseId: null, leasedAt: null, status: 'failed',
        error: 'This upload expired before verification completed. Start a new upload.',
        revision: sql`${versions.revision} + 1` }).where(eq(versions.id, id));
    }
    // Hold the version lock through the conditional delete. Completion also
    // checks lease expiry, so rollback/crash after deletion cannot resurrect it.
    return courseStorage.removeGeneration(candidate.objectPath, candidate.generation);
  });
}

/**
 * One bounded sweep: at most one page of 25 objects per namespace.
 * Session advisory locking serializes replicas without holding a transaction
 * over listing/audit work. A killed process releases the lock automatically.
 */
export async function cleanupCourseFiles(): Promise<CourseFileCleanupResult> {
  const result = summary();
  if (!storageConfigured()) return { ...result, status: 'disabled' };
  const client = await pool.connect().catch(() => undefined);
  if (!client) return { ...result, status: 'failed', errors: 1 };
  let destroyClient = false;
  let locked = false, recorded = false;
  try {
    const lock = await client.query<{ acquired: boolean }>('select pg_try_advisory_lock($1, $2) as acquired', [...LOCK]);
    locked = lock.rows[0].acquired;
    if (!locked) return { ...result, status: 'busy' };
    // Incomplete entries are durable evidence of interruption, not success.
    await db.update(runs).set({ finishedAt: new Date(), result: sql`jsonb_set(${runs.result}, '{status}', '"interrupted"'::jsonb)` }).where(isNull(runs.finishedAt));
    await db.insert(runs).values({ id: result.runId, result });
    recorded = true;
    await db.insert(state).values({ id: 'course' }).onConflictDoNothing();
    const [position] = await db.select().from(state).where(eq(state.id, 'course'));
    for (const kind of ['staging', 'versions'] as const) {
      const cursor = kind === 'staging' ? position.stagingCursor : position.sealedCursor;
      try {
        const page = await courseStorage.listTemporary(kind, cursor, CLEANUP_PAGE_SIZE);
        if (page.objects.length > CLEANUP_PAGE_SIZE) throw new Error('Storage exceeded the cleanup page limit.');
        for (const candidate of page.objects) {
          result.scanned++;
          try {
            const disposition = await collect(candidate, kind);
            if (disposition === 'deleted') {
              if (kind === 'staging') result.deletedStaging++; else result.deletedSealed++;
            } else result[disposition]++;
          } catch {
            // Do not serialize storage/database exceptions: they can contain
            // private paths, signed query strings or connection credentials.
            result.errors++;
          }
        }
        await db.update(state).set(kind === 'staging' ? { stagingCursor: page.cursor } : { sealedCursor: page.cursor }).where(eq(state.id, 'course'));
        if (kind === 'staging') result.hasMoreStaging = !!page.cursor; else result.hasMoreSealed = !!page.cursor;
      } catch {
        result.errors++;
        // Opaque provider tokens may expire; restarting a scan is safe.
        await db.update(state).set(kind === 'staging' ? { stagingCursor: null } : { sealedCursor: null }).where(eq(state.id, 'course'));
      }
    }
    result.status = result.errors ? 'partial' : 'completed';
  } catch {
    result.errors++;
    result.status = 'failed';
  } finally {
    if (locked) {
      try {
        if (recorded) await db.update(runs).set({ finishedAt: new Date(), result }).where(eq(runs.id, result.runId));
        // Keep a bounded audit trail; cursors live separately and never escape.
        await db.delete(runs).where(sql`${runs.id} not in (select ${runs.id} from ${runs} order by ${runs.startedAt} desc, ${runs.id} desc limit ${CLEANUP_AUDIT_LIMIT})`);
      } catch { result.status = 'failed'; result.errors++; }
      try { await client.query('select pg_advisory_unlock($1, $2)', [...LOCK]); }
      catch { destroyClient = true; result.status = 'failed'; result.errors++; }
    }
    client.release(destroyClient);
  }
  return result;
}

export async function lastCourseFileCleanup() {
  const [row] = await db.select({ result: runs.result, startedAt: runs.startedAt, finishedAt: runs.finishedAt })
    .from(runs).orderBy(desc(runs.startedAt), desc(runs.id)).limit(1);
  return row ?? null;
}
