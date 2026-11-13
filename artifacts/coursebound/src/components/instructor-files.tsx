import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetInstructorFiles, getGetInstructorFilesQueryKey, getGetCourseFilesQueryKey,
  useRequestCourseFileUpload, useCompleteCourseFileUpload, useIndexCourseFile, useReviewCourseFileIndex,
  usePublishCourseFileVersion, useRenameCourseFile, useDeleteCourseFile, usePublishCourseFileLayout,
  useGetCourseFileVersion, getGetCourseFileVersionQueryKey, useGetCourseFilePage, getGetCourseFilePageQueryKey,
  type InstructorFileConsole, type CourseFileManifest, type CourseFileResource, type CourseFileVersion,
  type CourseFilePlacement, type CourseFileSection, type CourseFileProblemInput,
} from '@workspace/api-client-react';
import {
  AlertTriangle, ArrowDown, ArrowUp, Archive, CheckCircle2, ChevronLeft, ChevronRight, CloudUpload, Download, ExternalLink,
  FileUp, History, Loader2, Lock, Pencil, Plus, RefreshCw, RotateCcw, Send, Trash2, X,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MathMarkdown } from '@/components/math-markdown';
import { useClassroomAccess } from '@/lib/classroom-access';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  ACCEPTED, ACCEPTED_TYPES, activeVersion, conflictText, formatBytes, isPdf, kindLabel, versionHref, POLL_MS,
} from '@/lib/course-files';
import { courseFileUploadLimit } from '@workspace/course-content';

type Manifest = InstructorFileConsole;
const sameLayout = (a: CourseFilePlacement[], b: CourseFilePlacement[]) => JSON.stringify(a) === JSON.stringify(b);

const STATUS: Record<string, { label: string; cls: string }> = {
  pending_upload: { label: 'Upload not finished', cls: 'bg-secondary text-muted-foreground' },
  uploaded: { label: 'Uploaded · needs indexing', cls: 'bg-chart-4/20 text-foreground' },
  indexing: { label: 'Indexing', cls: 'bg-chart-4/20 text-foreground' },
  needs_review: { label: 'Needs your review', cls: 'bg-accent/15 text-accent' },
  ready: { label: 'Ready to publish', cls: 'bg-[hsl(var(--sage))]/15 text-[hsl(var(--sage))]' },
  published: { label: 'Live for students', cls: 'bg-primary text-primary-foreground' },
  archived: { label: 'Archived', cls: 'bg-secondary text-muted-foreground' },
  failed: { label: 'Failed', cls: 'bg-destructive/10 text-destructive' },
};

export function InstructorFiles() {
  const access = useClassroomAccess();
  if (access.isLoading) return <ConsoleSkeleton />;
  if (!access.isInstructor || !access.userId) {
    return (
      <div data-testid="status-files-locked" className="rounded-xl border border-dashed border-border bg-card/70 p-8 text-center">
        <Lock className="mx-auto h-5 w-5 text-muted-foreground" />
        <p className="mt-2 font-display text-xl font-semibold">File management needs a verified instructor account</p>
        <p className="mt-1 text-sm text-muted-foreground">Sign in with the course instructor account. Nothing here is shown until the server confirms your role.</p>
      </div>
    );
  }
  // Remount per verified account: mutations, drafts and upload loops never carry across identities.
  return <FileConsole key={access.userId} actor={access.userId} />;
}

function ConsoleSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]" data-testid="status-files-loading">
      <div className="h-80 animate-pulse rounded-xl border border-card-border bg-card/70" />
      <div className="h-56 animate-pulse rounded-xl border border-card-border bg-card/70" />
    </div>
  );
}

type IndexProgress = { running: boolean; formatted: number; total: number; error?: string };

function FileConsole({ actor }: { actor: string }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const key = useMemo(() => [...getGetInstructorFilesQueryKey(), actor] as const, [actor]);
  const q = useGetInstructorFiles({ query: { queryKey: key, refetchInterval: POLL_MS, refetchOnWindowFocus: 'always', staleTime: 3000 } });
  const m = q.data;

  const alive = useRef(true);
  const aborters = useRef(new Set<AbortController>());
  useEffect(() => {
    alive.current = true;
    const set = aborters.current;
    return () => { alive.current = false; set.forEach((a) => a.abort()); set.clear(); };
  }, []);

  const refresh = useCallback(() => {
    void qc.invalidateQueries({ predicate: (x) => typeof x.queryKey[0] === 'string' && ((x.queryKey[0] as string).startsWith('/api/instructor/files') || (x.queryKey[0] as string).startsWith(getGetCourseFilesQueryKey()[0])) });
  }, [qc]);
  const adopt = useCallback((next: CourseFileManifest) => {
    qc.setQueryData<Manifest>(key, (old) => ({ ...next, storageConfigured: old?.storageConfigured ?? true }));
    refresh();
  }, [qc, key, refresh]);

  // Bounded, resumable indexing loop; stops on unmount (role change, logout, tab leave) and resumes from server progress.
  const indexM = useIndexCourseFile();
  const indexRef = useRef(indexM.mutateAsync); indexRef.current = indexM.mutateAsync;
  const [progress, setProgress] = useState<Record<string, IndexProgress>>({});
  const running = useRef(new Set<string>());
  const runIndex = useCallback(async (v: CourseFileVersion) => {
    if (running.current.has(v.id)) return;
    running.current.add(v.id);
    let rev = v.revision;
    setProgress((p) => ({ ...p, [v.id]: { running: true, formatted: v.formattedPages, total: v.pageCount } }));
    try {
      for (let i = 0; i < 1000 && alive.current; i++) {
        const next = await indexRef.current({ id: v.id, data: { expectedAccountId: actor, expectedRevision: rev } });
        if (!alive.current) return;
        rev = next.revision;
        setProgress((p) => ({ ...p, [v.id]: { running: next.status === 'indexing' || next.status === 'uploaded', formatted: next.formattedPages, total: next.pageCount } }));
        // Never auto-regenerate: any failure (status or per-page) ends the loop; the instructor retries explicitly.
        if (next.status === 'indexing' && next.failedPages > 0) {
          setProgress((p) => ({ ...p, [v.id]: { running: false, formatted: next.formattedPages, total: next.pageCount, error: `${next.failedPages} page${next.failedPages === 1 ? '' : 's'} failed. Use Resume indexing to retry.` } }));
          break;
        }
        if (next.status !== 'indexing' && next.status !== 'uploaded') {
          if (next.status === 'needs_review') toast({ title: 'Indexing finished', description: `${v.title}: review the proposed directory and exercises before publishing.` });
          if (next.status === 'failed') setProgress((p) => ({ ...p, [v.id]: { running: false, formatted: next.formattedPages, total: next.pageCount, error: next.error ?? 'Indexing failed.' } }));
          break;
        }
      }
    } catch (e) {
      if (alive.current) setProgress((p) => ({ ...p, [v.id]: { ...(p[v.id] ?? { formatted: 0, total: 0 }), running: false, error: conflictText(e) } }));
    } finally {
      running.current.delete(v.id);
      if (alive.current) refresh();
    }
  }, [actor, refresh, toast]);

  const [uploadFor, setUploadFor] = useState<CourseFileResource | 'new' | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<CourseFileResource | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; body: ReactNode; action: string; danger?: boolean; run: () => Promise<void> } | null>(null);
  const [uploadsActive, setUploadsActive] = useState(0);

  const publishM = usePublishCourseFileVersion();
  const deleteM = useDeleteCourseFile();
  const [rowError, setRowError] = useState<Record<string, string>>({});

  const publish = (r: CourseFileResource, v: CourseFileVersion) => {
    if (!m) return;
    const rollback = v.status === 'archived';
    const go = async () => {
      setRowError((e) => ({ ...e, [r.id]: '' }));
      try {
        await publishM.mutateAsync({ id: v.id, data: { expectedAccountId: actor, expectedRevision: v.revision, expectedManifestRevision: m.revision } });
        toast({ title: rollback ? `Rolled back to version ${v.number}` : `Version ${v.number} is live`, description: `${r.title} · the previous version is archived, not deleted.` });
      } catch (e) { setRowError((x) => ({ ...x, [r.id]: conflictText(e) })); }
      finally { refresh(); }
    };
    if (r.kind === 'textbook' || rollback) {
      setConfirm({
        title: rollback ? `Roll back ${r.title} to version ${v.number}?` : `Make version ${v.number} the class textbook?`,
        action: rollback ? 'Roll back for the class' : 'Activate textbook',
        body: r.kind === 'textbook'
          ? <>Every student immediately reads this version from the Textbook entry. New citations point at its pages. The original Newstead edition, its citations and the original Additional Problem Set stay available as a labelled archive; old solutions are never attached to the new book.</>
          : <>Version {v.number} becomes live again and the current version is archived. Nothing is overwritten.</>,
        run: go,
      });
    } else void go();
  };

  const remove = (r: CourseFileResource) => setConfirm({
    title: `Remove ${r.title} for the whole class?`, action: 'Remove for everyone', danger: true,
    body: <>Students lose the shortcut and the Handout entry right away. Historical versions are retained {r.builtin ? 'and the original citation source stays readable from existing links' : 'for your records'}.</>,
    run: async () => {
      setRowError((e) => ({ ...e, [r.id]: '' }));
      try { adopt(await deleteM.mutateAsync({ id: r.id, data: { expectedAccountId: actor, expectedRevision: r.revision } })); toast({ title: `${r.title} removed from the class` }); }
      catch (e) { setRowError((x) => ({ ...x, [r.id]: conflictText(e) })); refresh(); }
    },
  });

  if (q.isLoading) return <ConsoleSkeleton />;
  if (q.isError || !m) {
    return (
      <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
        <p className="font-semibold">Could not load course files.</p>
        <p className="mt-1">{conflictText(q.error)}</p>
        <button type="button" onClick={() => void q.refetch()} data-testid="button-retry-files" className="mt-2 inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3.5 w-3.5" />Retry</button>
      </div>
    );
  }

  const visible = m.resources.filter((r) => !r.deleted);
  const removed = m.resources.filter((r) => r.deleted);

  return (
    <div className="space-y-5">
      {!m.storageConfigured && (
        <p role="status" data-testid="status-storage-missing" className="flex items-start gap-2 rounded-lg border border-accent/40 bg-accent/5 p-3 text-xs text-accent"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />File storage is not configured on the server, so new uploads are unavailable. Publishing, layout and existing versions still work.</p>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <LayoutEditor manifest={m} actor={actor} adopt={adopt} refresh={refresh} uploading={uploadsActive > 0} />
        <aside className="space-y-3">
          <div className="rounded-xl border border-card-border bg-card p-4 shadow-sm">
            <p className="flex items-center gap-2 text-sm font-semibold"><CloudUpload className="h-4 w-4 text-accent" />Add a supplementary file</p>
            <p className="mt-1 text-xs text-muted-foreground">PDF, MP4/WebM video, PNG/JPEG, plain text or Word. PDFs are typeset page by page and reviewed by you before students see them. New files land in Handout.</p>
            <button type="button" disabled={!m.storageConfigured} onClick={() => setUploadFor('new')} data-testid="button-upload-new" className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition active:scale-95 disabled:opacity-40"><Plus className="h-4 w-4" />Upload file</button>
          </div>
          <div className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">How publishing works</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4">
              <li>Upload. Bytes go straight to storage.</li>
              <li>PDFs index in short resumable batches.</li>
              <li>You check the directory, exercises and tutor exclusions against the original.</li>
              <li>Publish. The previous version is archived, never overwritten.</li>
            </ol>
            <p className="mt-2 flex items-center gap-1"><RefreshCw className="h-3 w-3" />Revision {m.revision} · refreshes every 30 s and on focus</p>
          </div>
        </aside>
      </div>

      <section aria-labelledby="resources-h" className="rounded-xl border border-card-border bg-card shadow-md">
        <header className="paper-grid flex flex-wrap items-end justify-between gap-2 border-b border-border p-4 md:p-5">
          <div>
            <h2 id="resources-h" className="font-display text-xl font-semibold text-primary md:text-2xl">Resources and versions</h2>
            <p className="mt-1 text-xs text-muted-foreground">{visible.length} resources · built-in sources can be replaced or hidden, never erased.</p>
          </div>
          <button type="button" onClick={refresh} data-testid="button-refresh-files" className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-primary"><RefreshCw className={cn('h-3.5 w-3.5', q.isFetching && 'animate-spin')} />Refresh</button>
        </header>
        <ul className="divide-y divide-dashed divide-border">
          {visible.map((r) => (
            <ResourceRow key={r.id} r={r} storage={m.storageConfigured} progress={progress} error={rowError[r.id]}
              onUpload={() => setUploadFor(r)} onRename={() => setRenaming(r)} onDelete={() => remove(r)}
              onIndex={(v) => void runIndex(v)} onReview={(v) => setReviewing(v.id)} onPublish={(v) => publish(r, v)} />
          ))}
        </ul>
        {removed.length > 0 && (
          <details className="border-t border-border px-4 py-3 text-sm">
            <summary className="cursor-pointer text-xs font-semibold text-muted-foreground"><Archive className="mr-1 inline h-3.5 w-3.5" />{removed.length} removed from the class</summary>
            <ul className="mt-2 space-y-1">{removed.map((r) => <li key={r.id} className="text-xs text-muted-foreground">{r.title} · {r.versions.length} version{r.versions.length === 1 ? '' : 's'} retained</li>)}</ul>
          </details>
        )}
      </section>

      {uploadFor && (
        <UploadDialog actor={actor} target={uploadFor === 'new' ? null : uploadFor} aborters={aborters.current}
          onClose={() => setUploadFor(null)} onActive={(d) => setUploadsActive((n) => Math.max(0, n + d))}
          onDone={(v) => { refresh(); if (isPdf(v.contentType)) void runIndex(v); }} />
      )}
      {reviewing && <ReviewDialog actor={actor} versionId={reviewing} onClose={() => setReviewing(null)} onDone={refresh} />}
      {renaming && <RenameDialog actor={actor} r={renaming} onClose={() => setRenaming(null)} onDone={refresh} />}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

function ResourceRow({ r, storage, progress, error, onUpload, onRename, onDelete, onIndex, onReview, onPublish }: {
  r: CourseFileResource; storage: boolean; progress: Record<string, IndexProgress>; error?: string;
  onUpload: () => void; onRename: () => void; onDelete: () => void;
  onIndex: (v: CourseFileVersion) => void; onReview: (v: CourseFileVersion) => void; onPublish: (v: CourseFileVersion) => void;
}) {
  const active = activeVersion(r);
  const versions = [...r.versions].sort((a, b) => b.number - a.number);
  return (
    <li data-testid={`row-resource-${r.id}`} className="px-4 py-4 md:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {r.title}
            <span className="font-mono text-[10px] font-normal uppercase text-muted-foreground">{kindLabel(r.kind)}</span>
            {r.builtin && <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Built-in</span>}
            {!active && <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Not published</span>}
          </p>
          {r.description && <p className="mt-0.5 text-xs text-muted-foreground">{r.description}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {active && <Link href={r.viewHref || active.viewHref} data-testid={`link-view-${r.id}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-semibold hover:border-primary"><ExternalLink className="h-3 w-3" />View</Link>}
          <button type="button" onClick={onUpload} disabled={!storage} data-testid={`button-replace-${r.id}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-semibold hover:border-primary disabled:opacity-40"><FileUp className="h-3 w-3" />{r.kind === 'textbook' ? 'Replace textbook' : 'New version'}</button>
          <button type="button" onClick={onRename} data-testid={`button-rename-${r.id}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-semibold hover:border-primary"><Pencil className="h-3 w-3" />Rename</button>
          <button type="button" onClick={onDelete} data-testid={`button-delete-${r.id}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-semibold text-destructive hover:border-destructive"><Trash2 className="h-3 w-3" />{r.builtin ? 'Hide' : 'Remove'}</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-2 flex items-start gap-1.5 rounded-md bg-destructive/10 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{error}</p>}
      {versions.length > 0 && (
        <ol className="mt-3 space-y-1.5">
          {versions.map((v) => {
            const st = STATUS[v.status] ?? STATUS.failed;
            const pr = progress[v.id];
            const pdf = isPdf(v.contentType);
            const pct = pr && pr.total ? Math.round((pr.formatted / pr.total) * 100) : v.pageCount ? Math.round((v.formattedPages / v.pageCount) * 100) : 0;
            return (
              <li key={v.id} data-testid={`row-version-${v.id}`} className={cn('rounded-lg border px-3 py-2 text-xs transition', v.status === 'published' ? 'border-primary/40 bg-primary/[0.04]' : 'border-border bg-background/60')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold">v{v.number}</span>
                    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider', st.cls)} data-testid={`status-version-${v.id}`}>{st.label}</span>
                    {!v.builtin && <span className="truncate text-muted-foreground">{v.name} · {formatBytes(v.size)}{pdf && v.pageCount ? ` · ${v.pageCount} pages` : ''}</span>}
                    {v.builtin && <span className="text-muted-foreground">Original bundled source</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {pdf && (v.status === 'uploaded' || v.status === 'indexing' || (v.status === 'failed' && !!v.contentUrl && v.pageCount > 0)) && (
                      <button type="button" disabled={pr?.running} onClick={() => onIndex(v)} data-testid={`button-index-${v.id}`} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 font-semibold text-primary-foreground disabled:opacity-60">
                        {pr?.running ? <><Loader2 className="h-3 w-3 animate-spin" />Indexing {pct}%</> : <><RefreshCw className="h-3 w-3" />{v.formattedPages > 0 || v.status === 'failed' ? 'Resume indexing' : 'Start indexing'}</>}
                      </button>
                    )}
                    {v.status === 'needs_review' && <button type="button" onClick={() => onReview(v)} data-testid={`button-review-${v.id}`} className="inline-flex items-center gap-1 rounded-md bg-accent px-2 py-1 font-semibold text-accent-foreground">Review index</button>}
                    {(v.status === 'ready') && pdf && <button type="button" onClick={() => onReview(v)} data-testid={`button-rereview-${v.id}`} className="rounded-md border border-border px-2 py-1 font-semibold hover:border-primary">Edit review</button>}
                    {v.status === 'ready' && <button type="button" onClick={() => onPublish(v)} data-testid={`button-publish-${v.id}`} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 font-semibold text-primary-foreground active:scale-95"><Send className="h-3 w-3" />Publish</button>}
                    {v.status === 'archived' && <button type="button" onClick={() => onPublish(v)} data-testid={`button-rollback-${v.id}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 font-semibold hover:border-primary"><History className="h-3 w-3" />Roll back to this</button>}
                    {!v.builtin && (v.status === 'published' || v.status === 'ready' || v.status === 'archived' || v.status === 'needs_review') && <Link href={v.viewHref || versionHref(v.id)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-primary hover:underline"><ExternalLink className="h-3 w-3" />Preview</Link>}
                    {v.downloadUrl && <a href={v.downloadUrl} download={v.name} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-muted-foreground hover:text-primary"><Download className="h-3 w-3" />Original</a>}
                  </div>
                </div>
                {pdf && (v.status === 'indexing' || v.status === 'uploaded' || pr?.running) && (
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full origin-left rounded-full bg-accent transition-transform duration-500" style={{ transform: `scaleX(${pct / 100})` }} /></div>
                )}
                {v.status === 'pending_upload' && <p className="mt-1 text-muted-foreground">The bytes never arrived. Upload the file again to continue.</p>}
                {(pr?.error || v.error) && <p className="mt-1 text-destructive">{pr?.error || v.error}</p>}
                {v.failedPages > 0 && <p className="mt-1 text-accent">{v.failedPages} page{v.failedPages === 1 ? '' : 's'} could not be typeset. Check them against the original during review.</p>}
              </li>
            );
          })}
        </ol>
      )}
    </li>
  );
}

function LayoutEditor({ manifest, actor, adopt, refresh, uploading }: { manifest: Manifest; actor: string; adopt: (m: CourseFileManifest) => void; refresh: () => void; uploading: boolean }) {
  const { toast } = useToast();
  const live = useMemo(() => manifest.resources.filter((r) => !r.deleted && r.activeVersionId), [manifest.resources]);
  const byId = useMemo(() => new Map(live.map((r) => [r.id, r])), [live]);
  const server = useMemo(() => {
    const rows = manifest.layout.filter((p) => byId.has(p.id));
    const seen = new Set(rows.map((p) => p.id));
    return [...rows, ...live.filter((r) => !seen.has(r.id)).map((r) => ({ id: r.id, location: 'handout' as const }))];
  }, [manifest.layout, live, byId]);
  const [draft, setDraft] = useState<CourseFilePlacement[]>(server);
  const [base, setBase] = useState(manifest.revision);
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pub = usePublishCourseFileLayout();

  // Background refresh never wipes an unpublished draft.
  useEffect(() => { if (!dirty) { setDraft(server); setBase(manifest.revision); } }, [server, dirty, manifest.revision]);
  const stale = dirty && base !== manifest.revision;

  const edit = (next: CourseFilePlacement[]) => { setDraft(next); setDirty(!sameLayout(next, server)); setErr(null); };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= draft.length) return;
    const next = draft.slice(); [next[i], next[j]] = [next[j], next[i]]; edit(next);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-move="${next[j].id}-${d}"]`)?.focus());
  };
  const visibleDraft = draft.filter((p) => byId.has(p.id));
  const missing = live.filter((r) => !draft.some((p) => p.id === r.id));
  const homeCount = visibleDraft.filter((p) => p.location === 'home').length;

  const publish = async () => {
    setErr(null);
    const layout = [...visibleDraft, ...missing.map((r) => ({ id: r.id, location: 'handout' as const }))];
    try {
      adopt(await pub.mutateAsync({ data: { layout, expectedAccountId: actor, expectedRevision: manifest.revision } }));
      setDirty(false);
      toast({ title: 'Layout published to the class', description: `${layout.filter((p) => p.location === 'home').length} home shortcuts · every resource stays in Handout.` });
    } catch (e) { setErr(conflictText(e)); refresh(); }
  };
  const discard = () => { setDraft(server); setBase(manifest.revision); setDirty(false); setErr(null); };

  return (
    <section aria-labelledby="layout-h" className="rounded-xl border border-card-border bg-card shadow-md">
      <header className="paper-grid border-b border-border p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="layout-h" className="font-display text-xl font-semibold text-primary md:text-2xl">Student-side locations</h2>
          <span data-testid="status-layout-state" className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider', dirty ? 'bg-accent/15 text-accent' : 'bg-secondary text-muted-foreground')}>{dirty ? 'Unpublished changes' : 'Matches the class'}</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Published for every signed-in student. Home shows {homeCount} shortcut{homeCount === 1 ? '' : 's'} in the upper right, in this order; every published resource stays in the Handout library.</p>
      </header>
      {stale && (
        <p role="alert" data-testid="status-layout-stale" className="m-4 mb-0 flex flex-wrap items-center gap-2 rounded-md bg-accent/10 p-2 text-xs text-accent"><AlertTriangle className="h-3.5 w-3.5" />The class files changed while you were editing. Reload to start from the latest layout, or publish to try anyway.
          <button type="button" onClick={discard} className="font-semibold underline">Reload latest</button></p>
      )}
      {err && <p role="alert" data-testid="error-layout" className="m-4 mb-0 flex items-start gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{err}</p>}
      {visibleDraft.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">No published resources yet. Publish a file and it will appear here.</p>
      ) : (
        <ol aria-label="Resource order" className="max-h-[28rem] divide-y divide-dashed divide-border overflow-y-auto">
          {draft.map((p, i) => {
            const r = byId.get(p.id); if (!r) return null;
            return (
              <li key={p.id} data-testid={`row-material-${p.id}`} className="grid gap-2 px-4 py-3 sm:grid-cols-[auto_1fr_auto] sm:items-center">
                <div className="flex gap-1">
                  <button type="button" data-move={`${p.id}--1`} data-testid={`button-up-${p.id}`} aria-label={`Move ${r.title} up`} disabled={i === 0} onClick={() => move(i, -1)} className="grid h-7 w-7 place-items-center rounded border border-border bg-background hover:border-primary disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" data-move={`${p.id}-1`} data-testid={`button-down-${p.id}`} aria-label={`Move ${r.title} down`} disabled={i === draft.length - 1} onClick={() => move(i, 1)} className="grid h-7 w-7 place-items-center rounded border border-border bg-background hover:border-primary disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{r.title} <span className="font-mono text-[10px] font-normal uppercase text-muted-foreground">{kindLabel(r.kind)}</span></p>
                  <p className="truncate text-xs text-muted-foreground">{r.description}</p>
                </div>
                <div role="radiogroup" aria-label={`Location for ${r.title}`} className="flex gap-1 rounded-lg border border-border bg-background/70 p-1">
                  {(['home', 'handout'] as const).map((loc) => (
                    <button key={loc} type="button" role="radio" aria-checked={p.location === loc} data-testid={`radio-${p.id}-${loc}`} onClick={() => edit(draft.map((x, k) => (k === i ? { ...x, location: loc } : x)))}
                      className={cn('rounded-md px-2 py-1 text-xs font-semibold transition', p.location === loc ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                      {loc === 'home' ? 'Home, upper right' : 'Handout library only'}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <footer className="flex flex-wrap items-center gap-2 border-t border-border p-4">
        <button type="button" data-testid="button-publish-layout" onClick={() => void publish()} disabled={!dirty || pub.isPending || uploading} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition active:scale-95 disabled:opacity-40">
          {pub.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}Publish layout to the class
        </button>
        <button type="button" data-testid="button-discard-layout" onClick={discard} disabled={!dirty} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold hover:border-primary disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" />Discard changes</button>
        <Link href="/materials" data-testid="link-student-view" className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-semibold text-accent hover:underline"><ExternalLink className="h-3.5 w-3.5" />Open Handout</Link>
        {uploading && <span className="text-xs text-muted-foreground">Finish the upload in progress before publishing the layout.</span>}
      </footer>
    </section>
  );
}

type Phase = 'idle' | 'requesting' | 'uploading' | 'completing' | 'done' | 'error';

function UploadDialog({ actor, target, aborters, onClose, onActive, onDone }: {
  actor: string; target: CourseFileResource | null; aborters: Set<AbortController>;
  onClose: () => void; onActive: (d: 1 | -1) => void; onDone: (v: CourseFileVersion) => void;
}) {
  const textbook = target?.kind === 'textbook';
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(target?.title ?? '');
  const [description, setDescription] = useState(textbook ? '' : target?.description ?? '');
  const [phase, setPhase] = useState<Phase>('idle');
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const request = useRequestCourseFileUpload();
  const complete = useCompleteCourseFileUpload();
  const busy = phase === 'requesting' || phase === 'uploading' || phase === 'completing';

  const type = file?.type ?? '';
  const typeOk = !!file && (textbook ? type === 'application/pdf' : ACCEPTED_TYPES.has(type));
  const descOk = !textbook || description.trim().length >= 12;
  const maxSize = courseFileUploadLimit(type, target?.id);
  const ok = typeOk && title.trim().length > 0 && descOk && !!file && file.size > 0 && file.size <= maxSize;

  const put = (url: string, f: File, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', f.type);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) setPct(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Storage rejected the file (HTTP ${xhr.status}).`)));
    xhr.onerror = () => reject(new Error('The connection to storage failed.'));
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', () => xhr.abort());
    xhr.send(f);
  });

  const start = async () => {
    if (!file || !ok) return;
    const c = new AbortController(); ctl.current = c; aborters.add(c); onActive(1);
    setErr(null); setPct(0);
    try {
      setPhase('requesting');
      const ticket = await request.mutateAsync({ data: {
        expectedAccountId: actor, name: file.name, contentType: file.type, size: file.size, title: title.trim(), description: description.trim(),
        ...(target ? { resourceId: target.id, expectedResourceRevision: target.revision } : {}),
      } });
      if (c.signal.aborted) return;
      setPhase('uploading');
      await put(ticket.uploadURL, file, c.signal);
      setPhase('completing');
      const v = await complete.mutateAsync({ id: ticket.version.id, data: { expectedAccountId: actor, expectedRevision: ticket.version.revision } });
      setPhase('done');
      onDone(v);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') { setPhase('idle'); return; }
      setErr(conflictText(e)); setPhase('error');
    } finally { aborters.delete(c); onActive(-1); ctl.current = null; }
  };

  const close = () => { ctl.current?.abort(); onClose(); };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-lg bg-card">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-primary">{textbook ? 'Replace the class textbook' : target ? `New version of ${target.title}` : 'Upload a supplementary file'}</DialogTitle>
          <DialogDescription>{textbook ? 'PDF only. It becomes a draft version: it is indexed, reviewed by you and only then can be activated. Original Newstead citations stay valid as an archive.' : target ? 'Becomes a draft version. Students keep the current version until you publish.' : 'Lands in the Handout library once published.'}</DialogDescription>
        </DialogHeader>
        {phase === 'done' ? (
          <div className="animate-in fade-in zoom-in-95 rounded-lg bg-[hsl(var(--sage))]/10 p-4 text-sm duration-300">
            <p className="flex items-center gap-2 font-semibold text-[hsl(var(--sage))]"><CheckCircle2 className="h-4 w-4" />Uploaded</p>
            <p className="mt-1 text-muted-foreground">{file && isPdf(file.type) ? 'Indexing has started in short batches. You can close this dialog; progress shows on the version row and resumes if you come back later.' : 'Ready to publish from the version row.'}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold">File</span>
              <input type="file" accept={textbook ? 'application/pdf' : ACCEPTED} disabled={busy} data-testid="input-upload-file"
                onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !title.trim()) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, 200)); }}
                className="mt-1 block w-full rounded-md border border-input bg-background p-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-secondary file:px-2 file:py-1 file:text-xs file:font-semibold" />
              {file && !typeOk && <span className="mt-1 block text-xs text-destructive">{textbook ? 'The textbook must be a PDF.' : 'Unsupported type. Use PDF, MP4, WebM, PNG, JPEG, plain text or Word (.docx).'}</span>}
              {file && typeOk && file.size > maxSize && <span className="mt-1 block text-xs text-destructive">This file is limited to {formatBytes(maxSize)}.</span>}
              {target?.id === 'supp-latex-proofwriting' && <span className="mt-1 block text-xs text-muted-foreground">The existing long recording supports MP4 up to 2 GiB. Uploading does not publish it; confirm publication separately.</span>}
            </label>
            <label className="block">
              <span className="text-xs font-semibold">Title students see</span>
              <input value={title} maxLength={200} disabled={busy} onChange={(e) => setTitle(e.target.value)} data-testid="input-upload-title" className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold">{textbook ? 'Author, edition and source' : 'Description'}</span>
              <textarea value={description} maxLength={1000} rows={3} disabled={busy} onChange={(e) => setDescription(e.target.value)} data-testid="input-upload-description"
                placeholder={textbook ? 'e.g. Author name, 2nd edition (2024), publisher or URL and licence' : 'What this file is for'}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
              {textbook && !descOk && <span className="text-[11px] text-muted-foreground">Identify the author, edition and where the PDF came from.</span>}
            </label>
            {busy && (
              <div aria-live="polite" className="space-y-1">
                <p className="text-xs text-muted-foreground">{phase === 'requesting' ? 'Requesting a secure upload slot' : phase === 'uploading' ? `Sending to storage · ${pct}%` : 'Confirming with the server'}</p>
                <div className="h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full origin-left rounded-full bg-accent transition-transform duration-300" style={{ transform: `scaleX(${phase === 'uploading' ? pct / 100 : phase === 'completing' ? 1 : 0.05})` }} /></div>
              </div>
            )}
            {err && <p role="alert" className="flex items-start gap-1.5 rounded-md bg-destructive/10 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{err}</p>}
          </div>
        )}
        <DialogFooter>
          {phase === 'done' ? <button type="button" onClick={onClose} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Done</button> : (
            <>
              <button type="button" onClick={close} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">{busy ? 'Cancel upload' : 'Cancel'}</button>
              <button type="button" onClick={() => void start()} disabled={!ok || busy} data-testid="button-start-upload" className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}Upload</button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function validateSections(sections: CourseFileSection[], pageCount: number): string | null {
  if (!sections.length) return 'Add at least one section.';
  let expect = 1;
  for (const [i, s] of sections.entries()) {
    if (!s.title.trim()) return `Section ${i + 1} needs a title.`;
    if (s.startPage !== expect) return `Section "${s.title}" must start on page ${expect} so sections cover every page in order without gaps or overlaps.`;
    if (s.endPage < s.startPage) return `Section "${s.title}" ends before it starts.`;
    expect = s.endPage + 1;
  }
  if (expect - 1 !== pageCount) return `Sections end on page ${expect - 1}, but the PDF has ${pageCount} pages.`;
  return null;
}

function ReviewDialog({ actor, versionId, onClose, onDone }: { actor: string; versionId: string; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const vq = useGetCourseFileVersion(versionId, { query: { queryKey: getGetCourseFileVersionQueryKey(versionId) } });
  const v = vq.data;
  const [sections, setSections] = useState<CourseFileSection[]>([]);
  const [problems, setProblems] = useState<CourseFileProblemInput[]>([]);
  const [excluded, setExcluded] = useState('');
  const [verified, setVerified] = useState(false);
  const [noLegacy, setNoLegacy] = useState(false);
  const [page, setPage] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  const init = useRef<string | null>(null);
  const review = useReviewCourseFileIndex();

  // Initialise once per version; background refetches never overwrite edits.
  useEffect(() => {
    if (v && init.current !== v.id) {
      init.current = v.id;
      setSections(v.index?.sections.length ? v.index.sections.map((s) => ({ ...s })) : [{ title: v.title, startPage: 1, endPage: Math.max(1, v.pageCount) }]);
      setProblems((v.index?.problems ?? []).map((p) => ({ ...p })));
      setExcluded((v.index?.excludedTutorPages ?? []).join(', '));
    }
  }, [v]);

  const pageCount = Math.max(1, v?.pageCount ?? 1);
  const pp = { versionId, page };
  const pq = useGetCourseFilePage(pp, { query: { queryKey: getGetCourseFilePageQueryKey(pp), enabled: !!v } });

  const excludedPages = excluded.split(/[\s,]+/).filter(Boolean).map(Number);
  const exclErr = excludedPages.some((n) => !Number.isInteger(n) || n < 1 || n > pageCount) ? `Excluded pages must be whole numbers between 1 and ${pageCount}.` : null;
  const secErr = v ? validateSections(sections, pageCount) : null;
  const probErr = problems.find((p) => !p.label.trim() || !p.question.trim() || p.page < 1 || p.page > pageCount) ? 'Every exercise needs a label, a question and a page within the PDF.' : null;
  const problem = secErr ?? probErr ?? exclErr;
  const canSubmit = !!v && !problem && verified && noLegacy && !review.isPending;

  const submit = async () => {
    if (!v || !canSubmit) return;
    setErr(null);
    try {
      await review.mutateAsync({ id: v.id, data: {
        expectedAccountId: actor, expectedRevision: v.revision, sections,
        problems: problems.map((p) => ({ label: p.label.trim(), question: p.question.trim(), page: p.page })),
        excludedTutorPages: [...new Set(excludedPages)].sort((a, b) => a - b), verifiedAgainstOriginal: true, noLegacySolutionReuse: true,
      } });
      toast({ title: 'Review saved', description: 'This version is ready to publish.' });
      onDone(); onClose();
    } catch (e) { setErr(conflictText(e)); }
  };

  const setSec = (i: number, patch: Partial<CourseFileSection>) => { setSections((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x))); setVerified(false); };
  const setProb = (i: number, patch: Partial<CourseFileProblemInput>) => { setProblems((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x))); setVerified(false); };
  const num = (s: string) => Math.max(1, Math.floor(Number(s) || 1));

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[92dvh] max-w-5xl overflow-y-auto bg-card">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-primary">Review index{v ? ` · ${v.title} v${v.number}` : ''}</DialogTitle>
          <DialogDescription>Compare the typeset pages with the original PDF. Students and the tutor only use what you confirm here. New exercises get fresh IDs and carry no solutions.</DialogDescription>
        </DialogHeader>
        {vq.isLoading || !v ? (
          vq.isError ? <p className="text-sm text-destructive">{conflictText(vq.error)} <button type="button" className="underline" onClick={() => void vq.refetch()}>Retry</button></p> : <div className="h-64 animate-pulse rounded-lg bg-secondary" />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="min-w-0 space-y-5">
              <fieldset>
                <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Directory · {pageCount} pages</legend>
                <ol className="mt-2 space-y-1.5">
                  {sections.map((s, i) => (
                    <li key={i} className="grid grid-cols-[1fr_4rem_4rem_auto] items-center gap-1.5">
                      <input value={s.title} maxLength={200} onChange={(e) => setSec(i, { title: e.target.value })} aria-label={`Section ${i + 1} title`} className="rounded border border-input bg-background px-2 py-1 text-sm" />
                      <input type="number" min={1} max={pageCount} value={s.startPage} onChange={(e) => setSec(i, { startPage: num(e.target.value) })} aria-label="Start page" className="rounded border border-input bg-background px-2 py-1 text-sm" />
                      <input type="number" min={1} max={pageCount} value={s.endPage} onChange={(e) => setSec(i, { endPage: num(e.target.value) })} aria-label="End page" className="rounded border border-input bg-background px-2 py-1 text-sm" />
                      <button type="button" aria-label="Remove section" disabled={sections.length === 1} onClick={() => { setSections((x) => x.filter((_, k) => k !== i)); setVerified(false); }} className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:text-destructive disabled:opacity-30"><X className="h-3.5 w-3.5" /></button>
                    </li>
                  ))}
                </ol>
                <button type="button" onClick={() => { const last = sections[sections.length - 1]; const start = last ? Math.min(pageCount, last.endPage + 1) : 1; setSections((x) => [...x, { title: 'New section', startPage: start, endPage: pageCount }]); setVerified(false); }} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"><Plus className="h-3 w-3" />Add section</button>
              </fieldset>

              <fieldset>
                <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Exercises · {problems.length}</legend>
                <ol className="mt-2 max-h-80 space-y-2 overflow-y-auto pr-1">
                  {problems.map((p, i) => (
                    <li key={i} className="rounded-lg border border-border bg-background/60 p-2">
                      <div className="flex gap-1.5">
                        <input value={p.label} maxLength={120} onChange={(e) => setProb(i, { label: e.target.value })} aria-label="Exercise label" className="min-w-0 flex-1 rounded border border-input bg-background px-2 py-1 text-sm" />
                        <input type="number" min={1} max={pageCount} value={p.page} onChange={(e) => setProb(i, { page: num(e.target.value) })} aria-label="Page" className="w-16 rounded border border-input bg-background px-2 py-1 text-sm" />
                        <button type="button" onClick={() => setPage(p.page)} className="rounded px-1.5 text-xs text-primary underline">Inspect</button>
                        <button type="button" aria-label="Remove exercise" onClick={() => { setProblems((x) => x.filter((_, k) => k !== i)); setVerified(false); }} className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:text-destructive"><X className="h-3.5 w-3.5" /></button>
                      </div>
                      <textarea value={p.question} maxLength={12000} rows={3} onChange={(e) => setProb(i, { question: e.target.value })} aria-label="Question statement" className="mt-1.5 w-full rounded border border-input bg-background px-2 py-1 font-mono text-xs" />
                    </li>
                  ))}
                </ol>
                <button type="button" onClick={() => { setProblems((x) => [...x, { label: `Exercise ${x.length + 1}`, question: '', page }]); setVerified(false); }} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"><Plus className="h-3 w-3" />Add exercise on page {page}</button>
              </fieldset>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pages excluded from tutor answers</span>
                <input value={excluded} onChange={(e) => { setExcluded(e.target.value); setVerified(false); }} placeholder="e.g. 1, 2, 148" className="mt-1 w-full rounded border border-input bg-background px-2 py-1 text-sm" />
                <span className="text-[11px] text-muted-foreground">Answer keys, cover pages or anything the tutor must not quote.</span>
              </label>
            </div>

            <div className="min-w-0 rounded-xl border border-border bg-background/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={() => setPage((n) => Math.max(1, n - 1))} disabled={page <= 1} className="inline-flex items-center rounded border border-border px-2 py-1 text-xs disabled:opacity-30"><ChevronLeft className="h-3.5 w-3.5" /></button>
                <span className="font-mono text-xs">Page {page} / {pageCount}{excludedPages.includes(page) ? ' · excluded' : ''}</span>
                <button type="button" onClick={() => setPage((n) => Math.min(pageCount, n + 1))} disabled={page >= pageCount} className="inline-flex items-center rounded border border-border px-2 py-1 text-xs disabled:opacity-30"><ChevronRight className="h-3.5 w-3.5" /></button>
              </div>
              <div className="mt-3 max-h-[28rem] overflow-y-auto rounded-lg bg-card p-3">
                {pq.isLoading ? <div className="h-40 animate-pulse rounded bg-secondary" /> : pq.data ? (
                  <>
                    {!pq.data.ready && <p className="mb-2 rounded bg-accent/10 px-2 py-1 text-[11px] text-accent">Typesetting failed or incomplete for this page.</p>}
                    <MathMarkdown source={pq.data.markdown} compact />
                    {pq.data.checks.length > 0 && <ul className="mt-3 list-disc space-y-0.5 border-t border-dashed border-border pl-5 pt-2 text-[11px] text-accent">{pq.data.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>}
                  </>
                ) : <p className="text-xs text-destructive">Page could not be loaded. <button type="button" className="underline" onClick={() => void pq.refetch()}>Retry</button></p>}
              </div>
              {v.downloadUrl && <a href={v.downloadUrl} target="_blank" rel="noreferrer" data-testid="link-review-original" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary underline"><Download className="h-3 w-3" />Open the original PDF to compare</a>}
            </div>
          </div>
        )}
        {v && (
          <div className="space-y-2 border-t border-border pt-3">
            {problem && <p className="text-xs text-destructive" data-testid="error-review-validation">{problem}</p>}
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} data-testid="checkbox-verified-original" className="mt-1" />I compared the formatted pages, directory and exercises with the original PDF and they match.</label>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={noLegacy} onChange={(e) => setNoLegacy(e.target.checked)} data-testid="checkbox-no-legacy" className="mt-1" />These exercises are new. No old problem IDs or old reference solutions are reused for them.</label>
            {err && <p role="alert" className="flex items-start gap-1.5 rounded-md bg-destructive/10 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{err}{err.includes('Reload') && <button type="button" onClick={() => { init.current = null; setVerified(false); void vq.refetch(); }} className="ml-1 font-semibold underline">Reload latest</button>}</p>}
          </div>
        )}
        <DialogFooter>
          <button type="button" onClick={onClose} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Close</button>
          <button type="button" onClick={() => void submit()} disabled={!canSubmit} data-testid="button-submit-review" className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">{review.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Confirm review</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RenameDialog({ actor, r, onClose, onDone }: { actor: string; r: CourseFileResource; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [title, setTitle] = useState(r.title);
  const [description, setDescription] = useState(r.description);
  const [err, setErr] = useState<string | null>(null);
  const rename = useRenameCourseFile();
  const save = async () => {
    setErr(null);
    try { await rename.mutateAsync({ id: r.id, data: { expectedAccountId: actor, expectedRevision: r.revision, title: title.trim(), description: description.trim() } }); toast({ title: 'Details updated' }); onDone(); onClose(); }
    catch (e) { setErr(conflictText(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md bg-card">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-primary">Rename resource</DialogTitle>
          <DialogDescription>Changes the name and description students see. File versions are untouched.</DialogDescription>
        </DialogHeader>
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} data-testid="input-rename-title" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
        <textarea value={description} maxLength={1000} rows={3} onChange={(e) => setDescription(e.target.value)} data-testid="input-rename-description" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
        {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
        <DialogFooter>
          <button type="button" onClick={onClose} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Cancel</button>
          <button type="button" onClick={() => void save()} disabled={!title.trim() || rename.isPending} data-testid="button-save-rename" className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">Save</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDialog({ state, onClose }: { state: { title: string; body: ReactNode; action: string; danger?: boolean; run: () => Promise<void> } | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={!!state} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-md bg-card">
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-primary">{state?.title}</DialogTitle>
          <DialogDescription asChild><div className="text-sm text-muted-foreground">{state?.body}</div></DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Cancel</button>
          <button type="button" disabled={busy} data-testid="button-confirm-action" onClick={async () => { if (!state) return; setBusy(true); try { await state.run(); } finally { setBusy(false); onClose(); } }}
            className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold disabled:opacity-50', state?.danger ? 'bg-destructive text-destructive-foreground' : 'bg-primary text-primary-foreground')}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}{state?.action}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
