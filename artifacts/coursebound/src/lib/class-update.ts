import { useGetClassUpdate, getGetClassUpdateQueryKey } from '@workspace/api-client-react';
import { useAuth } from '@workspace/auth-web';
import { useClassroomAccess } from '@/lib/classroom-access';
import { builtInMaterialCatalogue } from '@workspace/course-content';
const STUDENT_MATERIALS = builtInMaterialCatalogue();

export const CLASS_UPDATE_MAX = 6000;
const POLL_MS = 20000;

export function classUpdateQueryKey(userId: string | null) {
  return [...getGetClassUpdateQueryKey(), userId ?? 'signed-out'] as const;
}

/** Account-scoped in-memory draft key. Lives under '/api/classroom' so the access provider clears it on identity change. */
export function classUpdateDraftKey(userId: string) {
  return ['/api/classroom/update-draft', userId] as const;
}

export function httpStatus(e: unknown): number | null {
  const s = (e as { status?: unknown } | null)?.status;
  return typeof s === 'number' ? s : null;
}

export type ClassUpdateGate = 'offline' | 'auth-loading' | 'signed-out' | 'password' | 'verifying' | 'unverified' | 'ready';

/** Shared, account-scoped read of the class announcement. Network only when online, signed in and verified. */
export function useClassUpdateQuery(active = true) {
  const auth = useAuth();
  const access = useClassroomAccess();
  let gate: ClassUpdateGate = 'ready';
  if (!access.online) gate = 'offline';
  else if (auth.isLoading) gate = 'auth-loading';
  else if (!auth.isAuthenticated || !access.userId) gate = 'signed-out';
  else if (access.mustChangePassword) gate = 'password';
  else if (access.isLoading) gate = 'verifying';
  else if (access.isError || !access.role) gate = 'unverified';
  const enabled = active && gate === 'ready';
  const q = useGetClassUpdate({
    query: {
      queryKey: classUpdateQueryKey(access.userId),
      enabled,
      refetchInterval: enabled ? POLL_MS : false,
      refetchOnWindowFocus: enabled,
      staleTime: 5000,
      retry: (count, e) => { const s = httpStatus(e); return s !== 401 && s !== 403 && count < 1; },
    },
  });
  return { q, gate, enabled, userId: access.userId, data: gate === 'ready' && !q.isError ? q.data : undefined };
}

import { safeLink as safeLinkFor, unsafeLinks as unsafeLinksFor, type SafeLink } from '@/lib/class-update-links';

export type { SafeLink };
const BASE = import.meta.env.BASE_URL ?? '/';
/** App-bound wrappers around the pure helpers in class-update-links.ts. */
export const safeLink = (raw: string | null | undefined): SafeLink | null => safeLinkFor(raw, BASE);
export const unsafeLinks = (md: string): string[] => unsafeLinksFor(md, BASE);

export const LINKABLE_MATERIALS = STUDENT_MATERIALS.filter((m) => m.kind !== 'Supplementary video');
export const PREVIEW_ONLY_MATERIALS = STUDENT_MATERIALS.filter((m) => m.kind === 'Supplementary video');
