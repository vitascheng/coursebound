import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import {
  useGetCourseFileVersion, getGetCourseFileVersionQueryKey, useGetCourseFilePage, getGetCourseFilePageQueryKey,
  useGetCourseFileSource, getGetCourseFileSourceQueryKey, useGetCourseFileProblem, getGetCourseFileProblemQueryKey,
  type CourseFileVersion,
} from '@workspace/api-client-react';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, FileText, ListChecks, LogIn, RotateCcw, ShieldAlert } from 'lucide-react';
import { MathMarkdown } from '@/components/math-markdown';
import { ProblemChat } from '@/components/problem-chat';
import { isImage, isPdf, isText, isVideo, problemHref, versionHref, formatBytes } from '@/lib/course-files';
import { statusOf } from '@/lib/tutor-topics';
import { cn } from '@/lib/utils';

function Shell({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">{children}</div>;
}

function Failure({ error, retry, what }: { error: unknown; retry: () => void; what: string }) {
  const s = statusOf(error);
  return (
    <Shell>
      {s === 401 ? (
        <>
          <p className="font-display text-2xl font-semibold text-primary">Sign in to read this {what}</p>
          <p className="mt-2 text-sm text-muted-foreground">Files shared by your instructor are available to signed-in class members. Original bundled sources stay readable without an account.</p>
          <Link href="/login" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary underline"><LogIn className="h-4 w-4" />Sign in</Link>
        </>
      ) : s === 404 || s === 403 ? (
        <>
          <p className="font-display text-2xl font-semibold text-primary">This {what} is not available</p>
          <p className="mt-2 text-sm text-muted-foreground">It may have been withdrawn or not yet published to the class.</p>
          <Link href="/materials" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary underline"><ArrowLeft className="h-4 w-4" />All materials</Link>
        </>
      ) : (
        <>
          <p className="font-display text-2xl font-semibold text-primary">Could not load this {what}</p>
          <button type="button" onClick={retry} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary underline"><RotateCcw className="h-4 w-4" />Retry</button>
        </>
      )}
    </Shell>
  );
}

function ReaderSkeleton() {
  return (
    <div className="space-y-3 rounded-2xl border border-card-border bg-card p-8" data-testid="status-file-loading">
      <div className="h-3 w-32 animate-pulse rounded bg-muted" /><div className="h-7 w-2/3 animate-pulse rounded bg-muted" />
      <div className="mt-6 h-3 w-full animate-pulse rounded bg-muted" /><div className="h-3 w-11/12 animate-pulse rounded bg-muted" /><div className="h-3 w-4/5 animate-pulse rounded bg-muted" />
    </div>
  );
}

export function DownloadOriginal({ version }: { version: CourseFileVersion }) {
  if (!version.downloadUrl) return null;
  return (
    <a href={version.downloadUrl} download={version.name} data-testid="link-download-original"
      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold transition hover:border-primary hover:text-primary">
      <Download className="h-4 w-4" />Download original · {version.name} <span className="font-mono text-[11px] font-normal text-muted-foreground">{formatBytes(version.size)}</span>
    </a>
  );
}

/** Version-bound native reader: /materials?file=VERSION&page=N. Never embeds the PDF itself. */
export function CourseFileReader({ versionId, page }: { versionId: string; page?: number }) {
  const [, navigate] = useLocation();
  const vq = useGetCourseFileVersion(versionId, { query: { queryKey: getGetCourseFileVersionQueryKey(versionId), retry: (n, e) => n < 1 && ![401, 403, 404].includes(statusOf(e) ?? 0) } });
  const v = vq.data;
  const paged = !!v && (isPdf(v.contentType) || isText(v.contentType));
  const count = Math.max(1, v?.pageCount ?? 1);
  const p = Math.min(Math.max(1, Number.isFinite(page) && page ? Math.floor(page) : 1), count);
  const params = { versionId, page: p };
  const pq = useGetCourseFilePage(params, { query: { queryKey: getGetCourseFilePageQueryKey(params), enabled: paged, retry: (n, e) => n < 1 && ![401, 403, 404].includes(statusOf(e) ?? 0) } });
  const go = (n: number) => navigate(versionHref(versionId, n));

  useEffect(() => {
    if (!paged) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
      if (e.key === 'ArrowLeft' && p > 1) go(p - 1);
      if (e.key === 'ArrowRight' && p < count) go(p + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paged, p, count, versionId]);

  if (vq.isLoading) return <ReaderSkeleton />;
  if (vq.isError || !v) return <Failure error={vq.error} retry={() => void vq.refetch()} what="file" />;

  const section = v.index?.sections.find((s) => p >= s.startPage && p <= s.endPage);
  const pageProblems = (v.problems ?? []).filter((x) => x.page === p);
  const nav = (
    <div className="flex items-center gap-2">
      <button onClick={() => go(p - 1)} disabled={p <= 1} data-testid="button-file-previous" className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30"><ChevronLeft className="h-4 w-4" />Prev</button>
      <span data-testid="text-file-position" className="font-mono text-xs text-muted-foreground">{p} / {count}</span>
      <button onClick={() => go(p + 1)} disabled={p >= count} data-testid="button-file-next" className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30">Next<ChevronRight className="h-4 w-4" /></button>
    </div>
  );

  return (
    <section data-testid={`section-file-${v.id}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/materials" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />All materials</Link>
        {paged && nav}
      </div>
      {paged && count > 1 && <div className="mb-4 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full origin-left rounded-full bg-accent transition-transform duration-500" style={{ transform: `scaleX(${p / count})` }} /></div>}

      {v.index && v.index.sections.length > 1 && (
        <details className="mb-4 rounded-xl border border-card-border bg-card/70 px-4 py-2 text-sm">
          <summary className="cursor-pointer font-semibold">Contents · {v.index.sections.length} sections</summary>
          <ol className="mt-2 space-y-0.5 pb-2">
            {v.index.sections.map((s, i) => (
              <li key={i}><Link href={versionHref(v.id, s.startPage)} className={cn('flex justify-between gap-3 rounded px-2 py-1 hover:bg-secondary', section === s && 'bg-secondary font-semibold text-primary')}>
                <span className="truncate">{s.title}</span><span className="font-mono text-xs text-muted-foreground">p. {s.startPage}{s.endPage > s.startPage ? `–${s.endPage}` : ''}</span>
              </Link></li>
            ))}
          </ol>
        </details>
      )}

      <div key={`${v.id}-${p}`} className="animate-in fade-in slide-in-from-right-2 rounded-2xl border border-accent/40 bg-card p-6 shadow-lg duration-300 md:p-10">
        <div className="border-b border-dashed border-border pb-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Version {v.number}{paged ? <> · page {p} · <span className="font-mono text-accent">cf-{v.id}-p{p}</span></> : ''}</p>
          <h1 data-testid="text-file-title" className="mt-1 font-display text-2xl font-semibold leading-tight text-primary md:text-3xl">{section?.title ?? v.title}</h1>
          {section && <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{v.title}</p>}
          {v.description && <p className="mt-2 text-sm text-muted-foreground">{v.description}</p>}
        </div>

        {paged ? (
          pq.isLoading ? <div className="mt-6 space-y-2"><div className="h-3 w-full animate-pulse rounded bg-muted" /><div className="h-3 w-5/6 animate-pulse rounded bg-muted" /><div className="h-3 w-2/3 animate-pulse rounded bg-muted" /></div>
            : pq.isError || !pq.data ? <div className="mt-6 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">This page could not be loaded. <button type="button" onClick={() => void pq.refetch()} className="font-semibold underline">Retry</button></div>
              : (
                <>
                  {!pq.data.ready && <p className="mt-4 rounded-md bg-secondary px-3 py-2 text-xs text-muted-foreground">This page has not been fully typeset yet. Check the original file below.</p>}
                  <MathMarkdown source={pq.data.markdown} className="mt-6 font-display" />
                  {pq.data.checks.length > 0 && (
                    <div data-testid="text-file-verify-notes" className="mt-8 rounded-lg border border-accent/40 bg-accent/5 p-4 text-sm">
                      <p className="flex items-center gap-1.5 font-semibold text-accent"><ShieldAlert className="h-4 w-4" />Verify against the original</p>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-foreground/80">{pq.data.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>
                    </div>
                  )}
                  {!pq.data.tutorEligible && <p className="mt-4 text-xs text-muted-foreground">Your instructor has excluded this page from tutor answers.</p>}
                </>
              )
        ) : isVideo(v.contentType) && v.contentUrl ? (
          <video controls preload="metadata" src={v.contentUrl} data-testid="video-course-file" className="mt-6 w-full rounded-lg border border-border bg-foreground/5" />
        ) : isImage(v.contentType) && v.contentUrl ? (
          <img src={v.contentUrl} alt={v.title} data-testid="img-course-file" className="mt-6 w-full rounded-lg border border-border" />
        ) : (
          <div className="mt-6 flex items-start gap-3 rounded-lg bg-secondary/60 p-4 text-sm">
            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
            <p>This document is shared as a download. Open it with your usual document reader.</p>
          </div>
        )}

        {pageProblems.length > 0 && (
          <div className="mt-8 rounded-lg border border-primary/20 bg-primary/[0.03] p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-primary"><ListChecks className="h-4 w-4" />Exercises on this page</p>
            <ul className="mt-2 space-y-1">{pageProblems.map((x) => (
              <li key={x.id}><Link href={problemHref(v.id, x.id)} data-testid={`link-file-problem-${x.id}`} className="block rounded-md px-2 py-1.5 text-sm hover:bg-secondary hover:text-primary"><span className="font-semibold">{x.label}</span> <span className="text-muted-foreground">· ask the tutor</span></Link></li>
            ))}</ul>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">Shared by your instructor. Readable pages were re-typeset from the original; the original file is authoritative.</p>
          <DownloadOriginal version={v} />
        </div>
      </div>
      {paged && <div className="mt-4 flex justify-end">{nav}</div>}
    </section>
  );
}

/** Resolves a citation cf-VERSION-pN through the server, then opens the version-bound reader. */
export function CourseFileSourceRedirect({ sourceId }: { sourceId: string }) {
  const [, navigate] = useLocation();
  const q = useGetCourseFileSource(sourceId, { query: { queryKey: getGetCourseFileSourceQueryKey(sourceId), retry: (n, e) => n < 1 && ![401, 403, 404].includes(statusOf(e) ?? 0) } });
  useEffect(() => { if (q.data) navigate(versionHref(q.data.versionId, q.data.page), { replace: true }); }, [q.data, navigate]);
  if (q.isError) return <Failure error={q.error} retry={() => void q.refetch()} what="source" />;
  return <ReaderSkeleton />;
}

/** New exercise from an uploaded version. Question statement only; there is never a reference solution. */
export function CourseFileProblemView({ problemId }: { problemId: string }) {
  const q = useGetCourseFileProblem(problemId, { query: { queryKey: getGetCourseFileProblemQueryKey(problemId), retry: (n, e) => n < 1 && ![401, 403, 404].includes(statusOf(e) ?? 0) } });
  if (q.isLoading) return <ReaderSkeleton />;
  if (q.isError || !q.data) return <Failure error={q.error} retry={() => void q.refetch()} what="exercise" />;
  const x = q.data;
  return (
    <section data-testid={`section-file-problem-${x.id}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={versionHref(x.versionId, x.page)} data-testid="link-problem-source-page" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />Back to page {x.page}</Link>
        <span className="rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Question only · no reference solution</span>
      </div>
      <div className="animate-in fade-in slide-in-from-bottom-1 rounded-2xl border border-accent/40 bg-card p-6 shadow-lg duration-300 md:p-10">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Exercise · <span className="font-mono text-accent">{x.id}</span></p>
        <h1 data-testid="text-file-problem-label" className="mt-1 font-display text-2xl font-semibold text-primary md:text-3xl">{x.label}</h1>
        <MathMarkdown source={x.question} className="mt-6 font-display" />
        <p className="mt-6 border-t border-border pt-3 text-xs text-muted-foreground">From the instructor-shared file, page {x.page}. The tutor guides your reasoning; it does not hand over a finished solution.</p>
      </div>
      <ProblemChat key={x.id} problemId={x.id} solutionRevealed={false} />
    </section>
  );
}
