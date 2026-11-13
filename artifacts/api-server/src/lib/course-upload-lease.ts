import { eq, sql } from 'drizzle-orm';
import { db, courseFileResources as resources, courseFileVersions as versions } from '@workspace/db';
import { CourseFileError } from './course-file-data';
import { FILE_LEASE_MS, FILE_LEASE_RENEW_MS, ownsFileLease } from './course-upload-policy';

export function uploadLeaseLost() {
  return new CourseFileError(409, 'This upload was superseded, its verification lease expired or its resource was archived. Reload the file status before retrying.');
}

export const uploadLeaseStore = {
  async renew(id: string, resourceId: string, leaseId: string, signal: AbortSignal): Promise<Date> {
    signal.throwIfAborted();
    return db.transaction(async tx => {
      // Bound lock/query waits; the independent local deadline also cancels
      // verification if the database/connection pool cannot answer in time.
      await tx.execute(sql`set local lock_timeout = '2s'`);
      await tx.execute(sql`set local statement_timeout = '10s'`);
      const [r] = await tx.select().from(resources).where(eq(resources.id, resourceId)).for('update');
      const [v] = await tx.select().from(versions).where(eq(versions.id, id)).for('update');
      signal.throwIfAborted();
      const now = new Date();
      // Evaluate AFTER acquiring the same row lock as cleanup. In particular,
      // never revive an expired lease after a cleaner deleted bytes and rolled
      // back, or after a different worker took over.
      if (!r || r.deletedAt || !v || v.resourceId !== resourceId || v.builtin || v.objectPath ||
          !['pending_upload', 'failed'].includes(v.status) || !ownsFileLease(v, leaseId, now.getTime())) throw uploadLeaseLost();
      await tx.update(versions).set({ leasedAt: now }).where(eq(versions.id, id));
      // Heartbeats do not change the revision or extend the signed PUT ticket.
      return now;
    });
  },
};

/** Process-local, single-flight heartbeats exist only while verification runs. */
export function startUploadLease(id: string, resourceId: string, leaseId: string, leasedAt: Date) {
  const controller = new AbortController(), renewal = new AbortController();
  let confirmedAt = leasedAt.getTime(), stopped = false;
  let heartbeat: ReturnType<typeof setTimeout> | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    stopped = true;
    clearTimeout(heartbeat); clearTimeout(deadline);
    // A renewal waiting for a connection/row lock must not write after stop.
    renewal.abort();
  };
  const cancel = (error: CourseFileError) => {
    controller.abort(error);
    stop();
  };
  const assertActive = () => {
    if (!controller.signal.aborted && Date.now() >= confirmedAt + FILE_LEASE_MS) cancel(uploadLeaseLost());
    controller.signal.throwIfAborted();
  };
  const armDeadline = () => {
    clearTimeout(deadline);
    deadline = setTimeout(() => cancel(uploadLeaseLost()), Math.max(0, confirmedAt + FILE_LEASE_MS - Date.now()));
    deadline.unref();
  };
  const schedule = () => {
    heartbeat = setTimeout(() => {
      void (async () => {
        try {
          assertActive();
          const renewedAt = await uploadLeaseStore.renew(id, resourceId, leaseId, renewal.signal);
          if (stopped) return;
          // A delayed reply cannot resurrect locally cancelled verification.
          assertActive();
          confirmedAt = renewedAt.getTime();
          armDeadline();
          schedule();
        } catch (error) {
          if (!stopped) cancel(error instanceof CourseFileError ? error : new CourseFileError(503,
            'File verification stopped because its lease could not be renewed. Reload the file status before retrying.'));
        }
      })();
    }, FILE_LEASE_RENEW_MS);
    heartbeat.unref();
  };
  armDeadline(); schedule();
  return {
    signal: controller.signal, assertActive, stop,
    async run<T>(work: () => Promise<T>): Promise<T> {
      assertActive();
      let abort!: () => void;
      const cancelled = new Promise<never>((_resolve, reject) => {
        abort = () => reject(controller.signal.reason);
        controller.signal.addEventListener('abort', abort, { once: true });
      });
      try {
        // Some provider calls cannot be interrupted once sent. Stop awaiting
        // them on lease loss; their late results are never allowed to commit.
        return await Promise.race([work(), cancelled]);
      } finally { controller.signal.removeEventListener('abort', abort); }
    },
  };
}
