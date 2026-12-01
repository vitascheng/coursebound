import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { ResourceRow, type IndexProgress } from '@/components/instructor-files/resource-row';
import { GroupedList, HelpPopover, RemovedFiles, SearchBox } from '@/components/instructor-files/library';
import { filterCourseFiles } from '@/lib/course-file-library';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetInstructorFiles, getGetInstructorFilesQueryKey, getGetCourseFilesQueryKey,
  useRequestCourseFileUpload, useCompleteCourseFileUpload, useIndexCourseFile,
  usePublishCourseFileVersion, useRenameCourseFile, useDeleteCourseFile, useCreateCourseFileEditDraft, getGetCourseFileVersionQueryKey,
  type InstructorFileConsole, type CourseFileManifest, type CourseFileResource, type CourseFileVersion,
} from '@workspace/api-client-react';
import {
  AlertTriangle, CheckCircle2, CloudUpload,
  Loader2, Lock, Plus, RefreshCw, RotateCcw, X,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ReviewDialog } from '@/components/instructor-file-review';
import { CourseFileCategoryField } from '@/components/course-file-category-field';
import { useClassroomAccess } from '@/lib/classroom-access';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  ACCEPTED, ACCEPTED_TYPES, conflictText, formatBytes, isPdf, resourceCategory, POLL_MS,
} from '@/lib/course-files';
import { courseFileUploadLimit } from '@workspace/course-content';

type Manifest = InstructorFileConsole;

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
          setProgress((p) => ({ ...p, [v.id]: { running: false, formatted: next.formattedPages, total: next.pageCount, error: `${next.failedPages} page${next.failedPages === 1 ? '' : 's'} failed. Use Resume preparation to retry.` } }));
          break;
        }
        if (next.status !== 'indexing' && next.status !== 'uploaded') {
          if (next.status === 'needs_review') toast({ title: 'Reading view ready for review', description: `${v.title}: review the proposed directory and exercises before publishing.` });
          if (next.status === 'failed') setProgress((p) => ({ ...p, [v.id]: { running: false, formatted: next.formattedPages, total: next.pageCount, error: next.error ?? 'Preparation failed.' } }));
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
  const editM = useCreateCourseFileEditDraft();
  const editInFlight = useRef(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [published, setPublished] = useState<{ id: string; title: string } | null>(null);

  const editContent = async (r: CourseFileResource, v: CourseFileVersion) => {
    if (editInFlight.current) return;
    editInFlight.current = true;
    setEditingId(v.id);
    setRowError((e) => ({ ...e, [r.id]: '' }));
    try {
      const result = await editM.mutateAsync({ id: v.id, data: {
        expectedAccountId: actor, expectedRevision: v.revision, expectedResourceRevision: r.revision,
      } });
      if (!alive.current) return;
      qc.setQueryData(getGetCourseFileVersionQueryKey(result.version.id), result.version);
      setReviewing(result.version.id);
      toast({ title: result.reused ? 'Continuing saved draft' : 'Editing draft created', description: `v${result.version.number} · no upload needed. Students keep the live version until you publish this draft.` });
    } catch (e) {
      if (alive.current) setRowError((x) => ({ ...x, [r.id]: conflictText(e) }));
    } finally {
      editInFlight.current = false;
      if (alive.current) { setEditingId(null); refresh(); }
    }
  };

  const publish = (r: CourseFileResource, v: CourseFileVersion) => {
    if (!m) return;
    const rollback = v.status === 'archived';
    const go = async () => {
      setRowError((e) => ({ ...e, [r.id]: '' }));
      try {
        await publishM.mutateAsync({ id: v.id, data: { expectedAccountId: actor, expectedRevision: v.revision, expectedManifestRevision: m.revision } });
        if (!alive.current) return;
        setPublished({ id: r.id, title: r.title });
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
    } else setConfirm({
      title: `Publish ${r.title} v${v.number}?`,
      action: 'Publish file',
      body: <>This version becomes available to students immediately, including through any existing Handout links. The previous version is archived. This does not publish changes to the Handout page or add a new link there.</>,
      run: go,
    });
  };

  const remove = (r: CourseFileResource) => setConfirm({
    title: `Remove ${r.title} for the whole class?`, action: 'Remove for everyone', danger: true,
    body: <>Students can no longer open this file, and any Handout link to it stops working until a version is published again. Historical versions are retained {r.builtin ? 'and the original citation source stays readable from existing links' : 'for your records'}.</>,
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
  const matches = filterCourseFiles(visible, query);
  const searching = query.trim().length > 0;

  return (
    <div className="space-y-4">
      {published && <div role="status" data-testid="status-file-published" className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1"><p className="font-semibold">{published.title} is live.</p><p className="mt-1 text-muted-foreground">Next, place it in your Handout. Page changes stay a draft until you publish the page.</p></div>
        <Link href={`/materials?edit=1&addFile=${encodeURIComponent(published.id)}`} data-testid="link-published-add-handout" className="rounded-lg bg-primary px-3 py-2 font-medium text-primary-foreground">Add to Handout</Link>
        <button type="button" onClick={() => setPublished(null)} aria-label="Dismiss publication notice" className="rounded-md p-2 hover:bg-primary/10"><X className="h-4 w-4" /></button>
      </div>}
      {!m.storageConfigured && (
        <p role="status" data-testid="status-storage-missing" className="flex items-start gap-2 rounded-lg border border-accent/40 bg-accent/5 p-3 text-xs text-accent"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />File storage is not configured on the server, so new uploads are unavailable. Publishing, layout and existing versions still work.</p>
      )}
      <section aria-labelledby="resources-h" className="overflow-hidden rounded-2xl border border-card-border bg-card shadow-sm">
        <header className="space-y-4 border-b border-border p-5 md:p-6">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="resources-h" className="font-display text-xl font-semibold text-primary md:text-2xl">Resources and versions</h2>
              <p className="mt-1 text-sm text-muted-foreground">{visible.length} resources · upload, prepare &amp; review, then publish.</p>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={refresh} data-testid="button-refresh-files" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"><RefreshCw className={cn('h-4 w-4', q.isFetching && 'animate-spin')} />Refresh</button>
              <button type="button" disabled={!m.storageConfigured} onClick={() => setUploadFor('new')} data-testid="button-upload-new" className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition active:scale-95 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"><Plus className="h-4 w-4" />Upload file</button>
            </div>
          </div>
          {uploadsActive > 0 && <p role="status" className="text-xs text-muted-foreground">An upload is in progress here. Finish it before leaving this page.</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
            <div className="min-w-0 flex-1 space-y-1.5">
              <SearchBox value={query} onChange={setQuery} />
              <p className="text-xs text-muted-foreground" data-testid="text-search-scope">Searches file details and versions, not PDF page text.</p>
            </div>
            <div role="group" aria-label="File library help" className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1">
              <HelpPopover label="File requirements" testId="file-requirements">
                <p>Upload PDF, MP4/WebM video, PNG/JPEG, plain text or Word files.</p>
                <p>PDFs are typeset page by page. Review the formatted content before publishing, then place the file in the Handout editor.</p>
                <p>Built-in sources can be replaced or hidden, never erased.</p>
              </HelpPopover>
              <HelpPopover label="How publishing works" testId="publishing-help">
                <ol className="list-decimal space-y-2 pl-4">
                  <li><strong className="font-semibold text-foreground">Upload.</strong> The original goes directly to secure storage.</li>
                  <li><strong className="font-semibold text-foreground">Prepare &amp; review.</strong> PDFs are prepared in resumable batches. Check the pages, directory, exercises and tutor exclusions against the original.</li>
                  <li><strong className="font-semibold text-foreground">Publish file.</strong> Students receive this version. The previous one is archived, not overwritten.</li>
                </ol>
                <p>Adding a file to the Handout changes its draft only. Use Publish page changes in Handout to release a new page layout.</p>
                <p className="border-t border-border pt-3"><strong className="font-semibold text-foreground">Editing a live PDF?</strong> Choose Edit content, save and review the draft, then publish it. No re-upload or re-indexing is needed.</p>
                <p className="flex items-center gap-1 text-[11px]"><RefreshCw aria-hidden className="h-3 w-3" />Revision {m.revision} · refreshes every 30 s and on focus</p>
              </HelpPopover>
            </div>
          </div>
          {searching && <p role="status" aria-live="polite" className="text-xs text-muted-foreground" data-testid="text-search-count">{matches.length} of {visible.length} current files match</p>}
        </header>
        {searching && matches.length === 0 ? (
          <div className="p-6 text-center text-sm" data-testid="status-search-empty">
            <p className="font-semibold">No current files match &ldquo;{query.trim()}&rdquo;</p>
            <p className="mt-1 text-xs text-muted-foreground">Try a title, category, original filename or version number such as v2. PDF page text is not searched. Removed files are listed separately below.</p>
            <button type="button" onClick={() => setQuery('')} data-testid="button-clear-search" className="mt-3 inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-semibold hover:border-primary">Clear search</button>
          </div>
        ) : visible.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground" data-testid="status-files-empty">No course files yet. Use Upload file to add the first one.</p>
        ) : (
          <GroupedList resources={matches} query={query} renderRow={(r) => (
            <ResourceRow key={r.id} r={r} storage={m.storageConfigured} progress={progress} error={rowError[r.id]} forceHistory={searching} editingId={editingId}
              onUpload={() => setUploadFor(r)} onRename={() => setRenaming(r)} onDelete={() => remove(r)}
              onEdit={(v) => void editContent(r, v)}
              onIndex={(v) => void runIndex(v)} onReview={(v) => setReviewing(v.id)} onPublish={(v) => publish(r, v)} />
          )} />
        )}
      </section>
      <RemovedFiles removed={removed} query={query} />

      {uploadFor && (
        <UploadDialog actor={actor} target={uploadFor === 'new' ? null : uploadFor} resources={m.resources} aborters={aborters.current}
          onClose={() => setUploadFor(null)} onActive={(d) => setUploadsActive((n) => Math.max(0, n + d))}
          onDone={(v) => { refresh(); if (isPdf(v.contentType)) void runIndex(v); }} />
      )}
      {reviewing && <ReviewDialog actor={actor} versionId={reviewing} onClose={() => setReviewing(null)} onDone={refresh} />}
      {renaming && <RenameDialog actor={actor} r={renaming} resources={m.resources} onClose={() => setRenaming(null)} onDone={refresh} />}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

type Phase = 'idle' | 'requesting' | 'uploading' | 'completing' | 'done' | 'error';

export function UploadDialog({ actor, target, resources, aborters, onClose, onActive, onDone, doneNote }: {
  actor: string; target: CourseFileResource | null; aborters: Set<AbortController>; doneNote?: string;
  resources: CourseFileResource[];
  onClose: () => void; onActive: (d: 1 | -1) => void; onDone: (v: CourseFileVersion, category: string) => void;
}) {
  const textbook = target?.kind === 'textbook';
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(target?.title ?? '');
  const [description, setDescription] = useState(textbook ? '' : target?.description ?? '');
  const [category, setCategory] = useState('');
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
  const ok = typeOk && title.trim().length > 0 && descOk && (!!target || !!category.trim()) && !!file && file.size > 0 && file.size <= maxSize;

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
        ...(target ? { resourceId: target.id, expectedResourceRevision: target.revision } : { category: category.trim() }),
      } });
      if (c.signal.aborted) return;
      setPhase('uploading');
      await put(ticket.uploadURL, file, c.signal);
      setPhase('completing');
      const v = await complete.mutateAsync({ id: ticket.version.id, data: { expectedAccountId: actor, expectedRevision: ticket.version.revision } });
      setPhase('done');
      onDone(v, target ? resourceCategory(target) : category.trim());
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') { setPhase('idle'); return; }
      setErr(conflictText(e)); setPhase('error');
    } finally { aborters.delete(c); onActive(-1); ctl.current = null; }
  };

  const close = () => { ctl.current?.abort(); onClose(); };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto bg-card">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-primary">{textbook ? 'Replace the class textbook' : target ? `New version of ${target.title}` : 'Upload a course file'}</DialogTitle>
          <DialogDescription>{textbook ? 'PDF only. It becomes a draft version: it is indexed, reviewed by you and only then can be activated. Original Newstead citations stay valid as an archive.' : target ? 'Becomes a draft version. Students keep the current version until you publish.' : 'Lands in the Handout library once published.'}</DialogDescription>
        </DialogHeader>
        {phase === 'done' ? (
          <div className="animate-in fade-in zoom-in-95 rounded-lg bg-[hsl(var(--sage))]/10 p-4 text-sm duration-300">
            <p className="flex items-center gap-2 font-semibold text-[hsl(var(--sage))]"><CheckCircle2 className="h-4 w-4" />Uploaded</p>
            <p className="mt-1 text-muted-foreground">{doneNote ? doneNote : file && isPdf(file.type) ? 'Indexing has started in short batches. You can close this dialog; progress shows on the version row and resumes if you come back later.' : 'Ready to publish from the version row.'}</p>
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
            {target
              ? <p className="text-xs text-muted-foreground">Category: <span className="font-semibold text-foreground">{resourceCategory(target)}</span>. New versions keep this category; use Edit details to change it.</p>
              : <CourseFileCategoryField resources={resources} value={category} onChange={setCategory} disabled={busy} />}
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

function RenameDialog({ actor, r, resources, onClose, onDone }: { actor: string; r: CourseFileResource; resources: CourseFileResource[]; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const [title, setTitle] = useState(r.title);
  const [description, setDescription] = useState(r.description);
  const [category, setCategory] = useState(resourceCategory(r));
  const [err, setErr] = useState<string | null>(null);
  const rename = useRenameCourseFile();
  const save = async () => {
    setErr(null);
    try { await rename.mutateAsync({ id: r.id, data: { expectedAccountId: actor, expectedRevision: r.revision, title: title.trim(), description: description.trim(), category: category.trim() } }); toast({ title: 'Details updated' }); onDone(); onClose(); }
    catch (e) { setErr(conflictText(e)); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90dvh] max-w-md overflow-y-auto bg-card">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-primary">Edit file details</DialogTitle>
          <DialogDescription>Updates the title, description and category immediately, including for published files. File versions and Handout placement are untouched; a category never changes which book is the active textbook.</DialogDescription>
        </DialogHeader>
        <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} data-testid="input-rename-title" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
        <textarea value={description} maxLength={1000} rows={3} onChange={(e) => setDescription(e.target.value)} data-testid="input-rename-description" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
        <CourseFileCategoryField resources={resources} value={category} onChange={setCategory} disabled={rename.isPending} />
        {err && <p role="alert" className="text-xs text-destructive">{err}</p>}
        <DialogFooter>
          <button type="button" onClick={onClose} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Cancel</button>
          <button type="button" onClick={() => void save()} disabled={!title.trim() || !category.trim() || rename.isPending} data-testid="button-save-rename" className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">Save</button>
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
