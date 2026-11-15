import { useMemo } from 'react';
import { builtInMaterialCatalogue, supplementaryVideoForVersion } from '@workspace/course-content';
import {
  useGetCourseFiles, getGetCourseFilesQueryKey,
  type CourseFileManifest, type CourseFileResource, type CourseFileVersion, type CourseFilePlacementLocation,
} from '@workspace/api-client-react';
import { useClassroomAccess } from '@/lib/classroom-access';
import { useAppState } from '@/lib/app-state';
import { statusOf } from '@/lib/tutor-topics';

export type SharedMaterial = {
  id: string; title: string; description: string; href: string; kind: string;
  location: CourseFilePlacementLocation; builtin: boolean; versionLabel?: string;
};

/** Bundled originals for signed-out visitors. Not synced with the class; textbook + slides on Home. */
export function bundledDefaults(): SharedMaterial[] {
  return builtInMaterialCatalogue().map((m) => ({
    ...m, builtin: true, location: m.id === 'textbook' || m.id === 'slides' ? 'home' : 'handout',
  }));
}

export const POLL_MS = 30000;
export const courseFilesKey = (actor: string) => [...getGetCourseFilesQueryKey(), actor] as const;

export function activeVersion(r: CourseFileResource): CourseFileVersion | undefined {
  return r.activeVersionId ? r.versions.find((v) => v.id === r.activeVersionId) : undefined;
}

export const KIND_LABEL: Record<string, string> = {
  textbook: 'Textbook', slides: 'Lecture slides', note: 'Supplementary note', pdf: 'PDF handout', video: 'Video',
  image: 'Image', text: 'Text', document: 'Document', supplementary: 'Supplementary file',
};
export const kindLabel = (k: string) => KIND_LABEL[k] ?? k.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
export const resourceCategory = (r: Pick<CourseFileResource, 'kind' | 'category'>) => r.category?.trim() || kindLabel(r.kind);

export function materialsFromManifest(m: CourseFileManifest): SharedMaterial[] {
  const byId = new Map(m.resources.map((r) => [r.id, r]));
  const out: SharedMaterial[] = [];
  for (const p of m.layout) {
    const r = byId.get(p.id);
    if (!r || r.deleted || !r.activeVersionId) continue;
    const v = activeVersion(r);
    out.push({
      id: r.id, title: r.title, description: r.description, href: r.viewHref || v?.viewHref || '/materials', kind: resourceCategory(r),
      location: p.location, builtin: r.builtin, versionLabel: v && !v.builtin ? `Version ${v.number}` : undefined,
    });
  }
  return out;
}

/**
 * Server manifest for signed-in users (polled and refreshed on focus, keyed by account),
 * bundled non-synced defaults for guests. Never falls back to browser-local layouts.
 */
export function useCourseManifest() {
  const access = useClassroomAccess();
  const { local } = useAppState();
  const actor = !local && access.online && !access.isError && !!access.role && access.userId ? access.userId : null;
  const q = useGetCourseFiles({
    query: { queryKey: courseFilesKey(actor ?? 'none'), enabled: !!actor, refetchInterval: actor ? POLL_MS : false, refetchOnWindowFocus: 'always', staleTime: 5000, retry: (n, e) => n < 2 && ![401, 403].includes(statusOf(e) ?? 0) },
  });
  const manifest = actor && q.data ? q.data : undefined;
  const materials = useMemo(() => (manifest ? materialsFromManifest(manifest) : actor ? [] : bundledDefaults()), [manifest, actor]);
  const textbook = useMemo(() => {
    if (!manifest?.activeTextbookVersionId) return undefined;
    for (const r of manifest.resources) {
      const v = r.versions.find((x) => x.id === manifest.activeTextbookVersionId);
      if (v) return { resource: r, version: v };
    }
    return undefined;
  }, [manifest]);
  // Built-in catalogue entries that are hidden, archived or replaced by an uploaded version for the class.
  // Explicit historical routes (tb-p IDs, unit/section, document/video links) keep working regardless.
  const hiddenBuiltins = useMemo(() => {
    const hidden = new Set<string>();
    if (!manifest) return hidden;
    const byId = new Map(manifest.resources.map((r) => [r.id, r]));
    for (const m of builtInMaterialCatalogue()) {
      const r = byId.get(m.id);
      const v = r ? activeVersion(r) : undefined;
      if (!r || r.deleted || !v || (!v.builtin && !supplementaryVideoForVersion(r.id, v.contentType))) hidden.add(m.id);
    }
    return hidden;
  }, [manifest]);
  // Special slots match by id first, then by canonical kind ('textbook' / 'slides') from the server.
  const live = (r: CourseFileResource) => !r.deleted && !!r.activeVersionId;
  const resource = (slot: string) => manifest?.resources.find((r) => r.id === slot && live(r)) ?? manifest?.resources.find((r) => r.kind === slot && live(r));
  return {
    hiddenBuiltins,
    resource,
    synced: !!actor,
    actor,
    manifest,
    materials,
    isLoading: !!actor && q.isLoading,
    isError: !!actor && q.isError,
    refetch: () => void q.refetch(),
    /** Replacement textbook version when the class textbook is no longer the bundled Newstead edition. */
    replacementTextbook: textbook && !textbook.version.builtin ? textbook : undefined,
  };
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const isPdf = (t: string) => t === 'application/pdf';
export const isVideo = (t: string) => t === 'video/mp4' || t === 'video/webm';
export const isImage = (t: string) => t === 'image/png' || t === 'image/jpeg';
export const isText = (t: string) => t.startsWith('text/plain');
export const ACCEPTED = 'application/pdf,video/mp4,video/webm,image/png,image/jpeg,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const ACCEPTED_TYPES = new Set(ACCEPTED.split(','));

export const versionHref = (versionId: string, page?: number) => `/materials?file=${encodeURIComponent(versionId)}${page ? `&page=${page}` : ''}`;
export const problemHref = (versionId: string, problemId: string) => `/materials?file=${encodeURIComponent(versionId)}&problem=${encodeURIComponent(problemId)}`;
export const isNewProblemId = (id: string | null | undefined) => !!id && id.startsWith('cfex-');
export const isNewSourceId = (id: string | null | undefined) => !!id && id.startsWith('cf-');

export function conflictText(e: unknown): string {
  const s = statusOf(e);
  if (s === 409) return 'Someone changed this since you loaded it. Reload the latest state, check it again and reconfirm. Nothing was overwritten.';
  if (s === 403) return 'Your account is not allowed to do this. Sign in again as the course instructor.';
  if (s === 401) return 'Your session ended. Sign in again.';
  return e instanceof Error && e.message ? e.message : 'The request failed.';
}
