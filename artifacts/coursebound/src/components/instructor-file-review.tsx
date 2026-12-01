import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  useReviewCourseFileIndex, useGetCourseFileVersion, getGetCourseFileVersionQueryKey, useGetCourseFilePage, getGetCourseFilePageQueryKey,
  getGetInstructorFilesQueryKey,
  type CourseFileVersion, type CourseFileSection, type CourseFileProblemInput, type CourseFilePageEditResult,
} from '@workspace/api-client-react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Download, Loader2, Plus, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { CourseFilePageEditor, type PageEditorState } from '@/components/course-file-page-editor';
import { useToast } from '@/hooks/use-toast';
import { conflictText } from '@/lib/course-files';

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

const snap = (s: CourseFileSection[], p: CourseFileProblemInput[], e: string) => JSON.stringify([s, p, e.trim()]);
const CLEAN: PageEditorState = { dirty: false, busy: false, proposalPending: false };

type Guard = { title: string; body: ReactNode; action: string; run: () => void };

export function ReviewDialog({ actor, versionId, onClose, onDone }: { actor: string; versionId: string; onClose: () => void; onDone: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const vq = useGetCourseFileVersion(versionId, { query: { queryKey: getGetCourseFileVersionQueryKey(versionId) } });
  const v = vq.data;
  const [sections, setSections] = useState<CourseFileSection[]>([]);
  const [problems, setProblems] = useState<CourseFileProblemInput[]>([]);
  const [excluded, setExcluded] = useState('');
  const [verified, setVerified] = useState(false);
  const [noLegacy, setNoLegacy] = useState(false);
  const [page, setPage] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  const [editor, setEditor] = useState<PageEditorState>(CLEAN);
  const [editorKey, setEditorKey] = useState(0);
  const [guard, setGuard] = useState<Guard | null>(null);
  const pagePane = useRef<HTMLDivElement>(null);
  const init = useRef<string | null>(null);
  const baseline = useRef('');
  const reviewRevision = useRef<number | null>(null);
  const review = useReviewCourseFileIndex();
  useEffect(() => { pagePane.current?.scrollTo({ top: 0 }); }, [page]);

  // Initialise once per version; background refetches and page saves never overwrite index edits.
  useEffect(() => {
    if (v && init.current !== v.id) {
      init.current = v.id;
      const s = v.index?.sections.length ? v.index.sections.map((x) => ({ ...x })) : [{ title: v.title, startPage: 1, endPage: Math.max(1, v.pageCount) }];
      const p = (v.index?.problems ?? []).map((x) => ({ ...x }));
      const e = (v.index?.excludedTutorPages ?? []).join(', ');
      setSections(s); setProblems(p); setExcluded(e);
      baseline.current = snap(s, p, e);
      reviewRevision.current = v.revision;
    }
  }, [v]);

  const pageCount = Math.max(1, v?.pageCount ?? 1);
  const pp = { versionId, page };
  const pq = useGetCourseFilePage(pp, { query: { queryKey: getGetCourseFilePageQueryKey(pp), enabled: !!v } });

  const indexDirty = !!v && init.current === v.id && snap(sections, problems, excluded) !== baseline.current;
  const pageBlocked = editor.dirty || editor.busy || editor.proposalPending;
  const anyDirty = indexDirty || pageBlocked;

  useEffect(() => {
    if (!anyDirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [anyDirty]);

  const excludedPages = excluded.split(/[\s,]+/).filter(Boolean).map(Number);
  const exclErr = excludedPages.some((n) => !Number.isInteger(n) || n < 1 || n > pageCount) ? `Excluded pages must be whole numbers between 1 and ${pageCount}.` : null;
  const secErr = v ? validateSections(sections, pageCount) : null;
  const probErr = problems.find((p) => !p.label.trim() || !p.question.trim() || p.page < 1 || p.page > pageCount) ? 'Every exercise needs a label, a question and a page within the PDF.' : null;
  const problem = secErr ?? probErr ?? exclErr;
  const pageBlock = editor.busy ? 'Wait for the page save or AI request to finish.'
    : editor.proposalPending ? `Apply or discard the AI suggestion on page ${page}.`
    : editor.dirty ? `Save or revert your edits on page ${page} before confirming.` : null;
  const canSubmit = !!v && !v.publishedAt && ['needs_review', 'ready'].includes(v.status) && !problem && !pageBlock && verified && noLegacy && !review.isPending;

  const resetChecks = useCallback(() => { setVerified(false); setNoLegacy(false); }, []);

  const submit = async () => {
    if (!v || !canSubmit) return;
    setErr(null);
    try {
      await review.mutateAsync({ id: v.id, data: {
        expectedAccountId: actor, expectedRevision: reviewRevision.current ?? v.revision, sections,
        problems: problems.map((p) => ({ label: p.label.trim(), question: p.question.trim(), page: p.page })),
        excludedTutorPages: [...new Set(excludedPages)].sort((a, b) => a - b), verifiedAgainstOriginal: true, noLegacySolutionReuse: true,
      } });
      baseline.current = snap(sections, problems, excluded);
      toast({ title: 'Review saved', description: 'This version is ready to publish.' });
      onDone(); onClose();
    } catch (e) { setErr(conflictText(e)); }
  };

  const onSaved = (r: CourseFileEditResultLike) => {
    reviewRevision.current = r.version.revision;
    qc.setQueryData<CourseFileVersion>(getGetCourseFileVersionQueryKey(versionId), (old) => ({ ...r.version, index: r.version.index ?? old?.index, problems: r.version.problems ?? old?.problems }));
    qc.setQueryData(getGetCourseFilePageQueryKey({ versionId, page: r.page.page }), r.page);
    const root = getGetInstructorFilesQueryKey()[0];
    void qc.invalidateQueries({ predicate: (x) => x.queryKey[0] === root });
    setErr(null);
    toast({ title: `Page ${r.page.page} saved`, description: `Revision ${r.version.revision}. Confirm the review again before publishing.` });
  };

  const ask = (g: Guard) => setGuard(g);
  const goPage = (n: number) => {
    if (editor.busy || review.isPending) return;
    const next = Math.min(pageCount, Math.max(1, n));
    if (next === page) return;
    const go = () => { setPage(next); setEditor(CLEAN); };
    if (pageBlocked) ask({ title: `Leave page ${page} with unsaved edits?`, body: <>Your edits{editor.proposalPending ? ' and the unreviewed AI suggestion' : ''} on page {page} will be discarded. Directory and exercise edits are kept.</>, action: 'Discard page edits', run: go });
    else go();
  };
  const requestClose = () => {
    if (editor.busy || review.isPending) {
      toast({ title: 'Operation in progress', description: 'Wait for saving to finish, or cancel the AI request before closing.' });
      return;
    }
    if (anyDirty) ask({ title: 'Close review with unsaved work?', body: <>{pageBlocked && <>Unsaved edits on page {page} will be lost. </>}{indexDirty && <>Directory, exercise and exclusion changes are only kept once you confirm the review.</>}</>, action: 'Discard and close', run: onClose });
    else onClose();
  };
  const reloadAll = () => {
    const go = () => { init.current = null; resetChecks(); setErr(null); setEditor(CLEAN); setEditorKey((k) => k + 1); void vq.refetch(); void pq.refetch(); };
    if (anyDirty) ask({ title: 'Reload the latest version?', body: <>All unsaved page, directory, exercise and exclusion edits in this dialog will be replaced by the server copy.</>, action: 'Discard and reload', run: go });
    else go();
  };
  const reloadPage = () => {
    const go = () => { setEditor(CLEAN); setEditorKey((k) => k + 1); resetChecks(); void vq.refetch(); void pq.refetch(); };
    ask({ title: `Reload page ${page} from the server?`, body: <>Your unsaved draft for page {page} will be discarded. Directory and exercise edits stay.</>, action: 'Discard draft and reload', run: go });
  };

  const setSec = (i: number, patch: Partial<CourseFileSection>) => { setSections((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x))); setVerified(false); };
  const setProb = (i: number, patch: Partial<CourseFileProblemInput>) => { setProblems((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x))); setVerified(false); };
  const num = (s: string) => Math.max(1, Math.floor(Number(s) || 1));
  const locked = v?.status === 'published' || v?.status === 'archived';

  return (
    <>
    <Dialog open onOpenChange={(o) => { if (!o) requestClose(); }}>
      <DialogContent fullscreen data-testid="dialog-file-review" className="bg-card">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3 pr-12 text-left sm:px-6 sm:pr-14">
          <DialogTitle className="line-clamp-2 font-display text-lg text-primary sm:text-xl">{v?.editSourceVersionId ? 'Edit content' : 'Review index'}{v ? ` · ${v.title} v${v.number}` : ''}</DialogTitle>
          <DialogDescription className="max-w-5xl text-xs">Compare the typeset pages with the original PDF and correct them here. Students and the tutor only use what you confirm. New exercises get fresh IDs and carry no solutions.</DialogDescription>
        </DialogHeader>
        {vq.isLoading || !v ? (
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            {vq.isError ? <p className="text-sm text-destructive">{conflictText(vq.error)} <button type="button" data-testid="button-review-retry" className="underline" onClick={() => void vq.refetch()}>Retry</button></p> : <div className="h-64 animate-pulse rounded-lg bg-secondary" />}
          </div>
        ) : (
          <fieldset disabled={review.isPending} data-testid="review-workspace" className="m-0 grid min-h-0 min-w-0 flex-1 grid-cols-1 overflow-y-auto border-0 p-0 lg:grid-cols-[minmax(20rem,0.34fr)_minmax(0,1fr)] lg:overflow-hidden">
            <div data-testid="review-index-pane" className="min-w-0 space-y-6 border-b border-border p-4 sm:p-6 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:border-b-0 lg:border-r">
              {v.editSourceVersionId && <p role="status" data-testid="status-editing-draft" className="rounded-md border border-accent/30 bg-accent/5 px-3 py-2 text-xs text-muted-foreground">Editing draft v{v.number}. Save each changed page, confirm the review, then Publish from Files. Students keep the current published version until then. The original PDF is unchanged.</p>}
              {indexDirty && <p data-testid="status-index-dirty" className="rounded-md bg-accent/10 px-2 py-1 text-[11px] font-semibold text-accent">Directory or exercise edits not yet confirmed</p>}
              <fieldset>
                <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Directory · {pageCount} pages</legend>
                <ol className="mt-2 space-y-1.5">
                  {sections.map((s, i) => (
                    <li key={i} className="grid grid-cols-[minmax(0,1fr)_3rem_3rem_auto] items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_4rem_4rem_auto]">
                      <input value={s.title} maxLength={200} onChange={(e) => setSec(i, { title: e.target.value })} aria-label={`Section ${i + 1} title`} data-testid={`input-section-title-${i}`} className="min-w-0 rounded border border-input bg-background px-2 py-1 text-sm" />
                      <input type="number" min={1} max={pageCount} value={s.startPage} onChange={(e) => setSec(i, { startPage: num(e.target.value) })} aria-label="Start page" data-testid={`input-section-start-${i}`} className="min-w-0 rounded border border-input bg-background px-2 py-1 text-sm" />
                      <input type="number" min={1} max={pageCount} value={s.endPage} onChange={(e) => setSec(i, { endPage: num(e.target.value) })} aria-label="End page" data-testid={`input-section-end-${i}`} className="min-w-0 rounded border border-input bg-background px-2 py-1 text-sm" />
                      <button type="button" aria-label="Remove section" data-testid={`button-remove-section-${i}`} disabled={sections.length === 1} onClick={() => { setSections((x) => x.filter((_, k) => k !== i)); setVerified(false); }} className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:text-destructive disabled:opacity-30"><X className="h-3.5 w-3.5" /></button>
                    </li>
                  ))}
                </ol>
                <button type="button" data-testid="button-add-section" onClick={() => { const last = sections[sections.length - 1]; const start = last ? Math.min(pageCount, last.endPage + 1) : 1; setSections((x) => [...x, { title: 'New section', startPage: start, endPage: pageCount }]); setVerified(false); }} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"><Plus className="h-3 w-3" />Add section</button>
              </fieldset>

              <fieldset>
                <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Exercises · {problems.length}</legend>
                <ol className="mt-2 space-y-2">
                  {problems.map((p, i) => (
                    <li key={i} className="rounded-lg border border-border bg-background/60 p-2">
                      <div className="flex gap-1.5">
                        <input value={p.label} maxLength={120} onChange={(e) => setProb(i, { label: e.target.value })} aria-label="Exercise label" data-testid={`input-exercise-label-${i}`} className="min-w-0 flex-1 rounded border border-input bg-background px-2 py-1 text-sm" />
                        <input type="number" min={1} max={pageCount} value={p.page} onChange={(e) => setProb(i, { page: num(e.target.value) })} aria-label="Page" data-testid={`input-exercise-page-${i}`} className="w-16 rounded border border-input bg-background px-2 py-1 text-sm" />
                        <button type="button" data-testid={`button-inspect-exercise-${i}`} onClick={() => goPage(p.page)} className="rounded px-1.5 text-xs text-primary underline">Inspect</button>
                        <button type="button" aria-label="Remove exercise" data-testid={`button-remove-exercise-${i}`} onClick={() => { setProblems((x) => x.filter((_, k) => k !== i)); setVerified(false); }} className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:text-destructive"><X className="h-3.5 w-3.5" /></button>
                      </div>
                      <textarea value={p.question} maxLength={12000} rows={3} onChange={(e) => setProb(i, { question: e.target.value })} aria-label="Question statement" data-testid={`input-exercise-question-${i}`} className="mt-1.5 w-full rounded border border-input bg-background px-2 py-1 font-mono text-xs" />
                    </li>
                  ))}
                </ol>
                <button type="button" data-testid="button-add-exercise" onClick={() => { setProblems((x) => [...x, { label: `Exercise ${x.length + 1}`, question: '', page }]); setVerified(false); }} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"><Plus className="h-3 w-3" />Add exercise on page {page}</button>
              </fieldset>

              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pages excluded from tutor answers</span>
                <input value={excluded} data-testid="input-excluded-pages" onChange={(e) => { setExcluded(e.target.value); setVerified(false); }} placeholder="e.g. 1, 2, 148" className="mt-1 w-full rounded border border-input bg-background px-2 py-1 text-sm" />
                <span className="text-[11px] text-muted-foreground">Answer keys, cover pages or anything the tutor must not quote.</span>
              </label>
              <div className="space-y-3 border-t border-border pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Before confirming</p>
                <label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} data-testid="checkbox-verified-original" className="mt-1 shrink-0" />I compared the formatted pages, directory and exercises with the original PDF and they match.</label>
                <label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" checked={noLegacy} onChange={(e) => setNoLegacy(e.target.checked)} data-testid="checkbox-no-legacy" className="mt-1 shrink-0" />These exercises are new. No old problem IDs or old reference solutions are reused for them.</label>
              </div>
            </div>

            <div className="flex min-h-0 min-w-0 flex-col bg-background/40">
              <div data-testid="review-page-navigation" className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 sm:px-6">
                <div className="flex items-center gap-3">
                  <button type="button" aria-label="Previous page" data-testid="button-page-prev" onClick={() => goPage(page - 1)} disabled={page <= 1 || editor.busy} className="inline-flex items-center rounded border border-border px-2 py-1 text-xs disabled:opacity-30"><ChevronLeft className="h-3.5 w-3.5" /></button>
                  <label className="flex items-center gap-1 font-mono text-xs">Page
                    <select value={page} disabled={editor.busy} onChange={(e) => goPage(Number(e.target.value))} aria-label="Jump to page" data-testid="select-review-page" className="rounded border border-input bg-background px-1 py-0.5">
                      {Array.from({ length: pageCount }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                    </select>
                    / {pageCount}{excludedPages.includes(page) ? ' · excluded' : ''}
                  </label>
                  <button type="button" aria-label="Next page" data-testid="button-page-next" onClick={() => goPage(page + 1)} disabled={page >= pageCount || editor.busy} className="inline-flex items-center rounded border border-border px-2 py-1 text-xs disabled:opacity-30"><ChevronRight className="h-3.5 w-3.5" /></button>
                </div>
                {v.downloadUrl && <a href={v.downloadUrl} target="_blank" rel="noreferrer" data-testid="link-review-original" className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline"><Download className="h-3 w-3" />Original PDF · page {page}</a>}
              </div>
              <div ref={pagePane} data-testid="review-page-pane" className="min-w-0 p-4 sm:p-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
                {pq.isLoading ? <div className="h-40 animate-pulse rounded bg-secondary" data-testid="status-page-loading" /> : pq.data ? (
                  <>
                    {!pq.data.ready && <p data-testid="status-page-not-ready" className="mb-2 rounded bg-accent/10 px-2 py-1 text-[11px] text-accent">Typesetting failed or incomplete for this page.{locked ? '' : ' Correct it below.'}</p>}
                    {pq.data.checks.length > 0 && <ul data-testid="list-page-checks" className="mb-3 list-disc space-y-0.5 border-b border-dashed border-border pb-2 pl-5 text-[11px] text-accent">{pq.data.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>}
                    <CourseFilePageEditor key={`${page}-${editorKey}`} actor={actor} version={v} page={pq.data}
                      onState={setEditor} onChanged={resetChecks} onSaved={onSaved} onReloadLatest={reloadPage} />
                  </>
                ) : <p className="text-xs text-destructive">Page could not be loaded. <button type="button" data-testid="button-page-retry" className="underline" onClick={() => void pq.refetch()}>Retry</button></p>}
              </div>
            </div>
          </fieldset>
        )}
        <div data-testid="review-footer" className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border bg-card px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <div className="min-w-0 basis-full space-y-1 sm:basis-0 sm:grow">
            {v && problem && <p className="text-xs text-destructive" data-testid="error-review-validation">{problem}</p>}
            {v && pageBlock && <p className="text-xs text-accent" data-testid="status-review-blocked">{pageBlock}</p>}
            {v && !problem && !pageBlock && <p className="text-xs text-muted-foreground">{verified && noLegacy ? 'Review checks complete. This saves the review, not publication.' : 'Complete both review checks in the directory panel, then confirm.'}</p>}
            {err && <p role="alert" data-testid="error-review" className="flex items-start gap-1.5 rounded-md bg-destructive/10 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{err}{err.includes('Reload') && <button type="button" data-testid="button-review-reload-latest" onClick={reloadAll} className="ml-1 font-semibold underline">Reload latest</button>}</p>}
          </div>
          <DialogFooter className="ml-auto shrink-0 flex-row gap-2 sm:space-x-0">
            <button type="button" onClick={requestClose} data-testid="button-close-review" className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Close</button>
            <button type="button" onClick={() => void submit()} disabled={!canSubmit} data-testid="button-submit-review" className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">{review.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Confirm review</button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
    <AlertDialog open={!!guard} onOpenChange={(o) => { if (!o) setGuard(null); }}>
      <AlertDialogContent className="bg-card">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-primary">{guard?.title}</AlertDialogTitle>
          <AlertDialogDescription>{guard?.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-guard-keep">Keep editing</AlertDialogCancel>
          <AlertDialogAction data-testid="button-guard-discard" className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { const g = guard; setGuard(null); g?.run(); }}>{guard?.action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}

type CourseFileEditResultLike = CourseFilePageEditResult;
