// Keep ticket issuance, completion and maintenance on the same expiry boundary.
export const FILE_UPLOAD_TTL_MS = 15 * 60 * 1000;
export const FILE_CLEANUP_GRACE_MS = 60 * 60 * 1000;
export const FILE_LEASE_MS = 5 * 60 * 1000;
export const FILE_LEASE_RENEW_MS = 60 * 1000;

type UploadTiming = { createdAt: Date; uploadExpiresAt: Date | null; leaseId: string | null; leasedAt: Date | null };
export function uploadExpiry(row: Pick<UploadTiming, 'createdAt' | 'uploadExpiresAt'>) {
  return row.uploadExpiresAt?.getTime() ?? row.createdAt.getTime() + FILE_UPLOAD_TTL_MS;
}
export function uploadWindowClosed(row: Pick<UploadTiming, 'createdAt' | 'uploadExpiresAt'>, now: number) {
  return now >= uploadExpiry(row) + FILE_CLEANUP_GRACE_MS;
}
export function activeFileLease(row: Pick<UploadTiming, 'leaseId' | 'leasedAt'>, now: number) {
  // An incomplete lease record is ambiguous, not permission to delete.
  return !!row.leaseId && (!row.leasedAt || now < row.leasedAt.getTime() + FILE_LEASE_MS);
}
export function ownsFileLease(row: Pick<UploadTiming, 'leaseId' | 'leasedAt'>, leaseId: string, now: number) {
  // Ambiguity protects bytes from cleanup, but cannot authorize a worker.
  return row.leaseId === leaseId && !!row.leasedAt && activeFileLease(row, now);
}
