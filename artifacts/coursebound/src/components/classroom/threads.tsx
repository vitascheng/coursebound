import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ChevronDown, GraduationCap, MessageSquare, RotateCcw, UserRound } from 'lucide-react';
import { normalizeDisplayMath } from '@workspace/course-content';
import {
  useGetClassroomThreads, getGetClassroomThreadsQueryKey,
  useGetClassroomThread, getGetClassroomThreadQueryKey,
  useGetClassroomReplies, getGetClassroomRepliesQueryKey,
  type ClassroomRole, type ClassroomThread, type ClassroomReply,
} from '@workspace/api-client-react';
import { MathMarkdown, MathText } from '@/components/math-markdown';
import { ReplyComposer } from '@/components/classroom/composer';
import { DeleteClassroomThreadDialog } from '@/components/classroom/delete-thread-dialog';
import { cn } from '@/lib/utils';

const POLL = 20000;

function when(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatDistanceToNow(d, { addSuffix: true });
}

export function RoleBadge({ role }: { role: ClassroomRole }) {
  return role === 'instructor' ? (
    <span data-testid="badge-professor" className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground">
      <GraduationCap className="h-3 w-3" />Professor
    </span>
  ) : (
    <span data-testid="badge-student" className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-secondary-foreground">
      <UserRound className="h-3 w-3" />Student
    </span>
  );
}

function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div data-testid="status-threads-loading" className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-border bg-card p-3">
          <div className="h-3 w-1/3 animate-pulse rounded bg-muted" /><div className="h-3 w-full animate-pulse rounded bg-muted" /><div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

function ErrorRow({ text, onRetry, testId }: { text: string; onRetry: () => void; testId: string }) {
  return (
    <div data-testid={testId} className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
      {text}
      <button onClick={onRetry} data-testid={`${testId}-retry`} className="ml-auto inline-flex items-center gap-1 font-semibold text-foreground"><RotateCcw className="h-3 w-3" />Retry</button>
    </div>
  );
}

function ThreadRow({ t, selected, onSelect }: { t: ClassroomThread; selected: boolean; onSelect: (id: string) => void }) {
  const firstLine = t.body.replace(/\$\$[\s\S]*?\$\$/g, ' [display maths] ').split('\n').find((l) => l.trim()) ?? '';
  return (
    <button data-testid={`row-thread-${t.id}`} onClick={() => onSelect(t.id)}
      className={cn('block w-full rounded-lg border p-3 text-left transition', selected ? 'border-primary bg-card shadow-sm margin-rule' : 'border-border bg-card/70 hover:border-primary/50 hover:bg-card')}>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span className="font-semibold text-foreground">{t.authorName}</span><RoleBadge role={t.authorRole} /><span>{when(t.createdAt)}</span>
      </div>
      <p className="mt-1.5 line-clamp-2 text-sm text-foreground"><MathText source={firstLine.slice(0, 240)} /></p>
      <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><MessageSquare className="h-3 w-3" />{t.replyCount} {t.replyCount === 1 ? 'reply' : 'replies'}</span>
        {t.hasInstructorReply && <span data-testid={`status-answered-${t.id}`} className="font-semibold text-[hsl(var(--sage))]">Professor replied</span>}
      </div>
    </button>
  );
}

/** Older page of threads; recursively mounts the next older page on request. Not polled. */
function OlderThreads({ cursor, scope, selectedId, onSelect, active }: { cursor: string; scope: string; active: boolean; selectedId: string | null; onSelect: (id: string) => void }) {
  const [more, setMore] = useState(false);
  const params = { cursor };
  const q = useGetClassroomThreads(params, { query: { queryKey: [...getGetClassroomThreadsQueryKey(params), scope], staleTime: 60000, enabled: active } });
  if (q.isLoading) return <ListSkeleton rows={2} />;
  if (q.isError || !q.data) return <ErrorRow testId="status-older-threads-error" text="Could not load older questions." onRetry={() => void q.refetch()} />;
  return (
    <>
      {q.data.items.map((t) => <ThreadRow key={t.id} t={t} selected={t.id === selectedId} onSelect={onSelect} />)}
      {q.data.nextCursor && (more
        ? <OlderThreads cursor={q.data.nextCursor} scope={scope} selectedId={selectedId} onSelect={onSelect} active={active} />
        : <LoadOlder label="Older questions" onClick={() => setMore(true)} testId="button-older-threads" />)}
    </>
  );
}

function LoadOlder({ label, onClick, testId }: { label: string; onClick: () => void; testId: string }) {
  return (
    <button data-testid={testId} onClick={onClick} className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-border py-2 text-xs font-semibold text-primary hover:bg-card">
      <ChevronDown className="h-3.5 w-3.5" />{label}
    </button>
  );
}

export function ThreadList({ scope, selectedId, onSelect, active }: { scope: string; active: boolean; selectedId: string | null; onSelect: (id: string) => void }) {
  const [more, setMore] = useState(false);
  const q = useGetClassroomThreads(undefined, { query: { queryKey: [...getGetClassroomThreadsQueryKey(), scope], enabled: active, refetchInterval: active ? POLL : false, refetchOnWindowFocus: active ? 'always' : false } });
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError || !q.data) return <ErrorRow testId="status-threads-error" text="Could not load class questions." onRetry={() => void q.refetch()} />;
  if (q.data.items.length === 0) {
    return (
      <div data-testid="empty-threads" className="rounded-lg border border-dashed border-border bg-card/60 p-6 text-center">
        <p className="font-display text-lg text-primary">No questions yet.</p>
        <p className="mt-1 text-xs text-muted-foreground">The first one asked here will be the first one anybody sees. There are no sample posts.</p>
      </div>
    );
  }
  return (
    <div data-testid="list-threads" className="space-y-2">
      {q.data.items.map((t) => <ThreadRow key={t.id} t={t} selected={t.id === selectedId} onSelect={onSelect} />)}
      {q.data.nextCursor && (more
        ? <OlderThreads cursor={q.data.nextCursor} scope={scope} selectedId={selectedId} onSelect={onSelect} active={active} />
        : <LoadOlder label="Older questions" onClick={() => setMore(true)} testId="button-older-threads" />)}
    </div>
  );
}

function ReplyItem({ r }: { r: ClassroomReply }) {
  const prof = r.authorRole === 'instructor';
  return (
    <li data-testid={`row-reply-${r.id}`} className={cn('rounded-lg border p-3', prof ? 'border-primary/40 bg-[hsl(var(--ink-soft))]/60 margin-rule' : 'border-border bg-card')}>
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
        <span className="font-semibold text-foreground">{r.authorName}</span><RoleBadge role={r.authorRole} />
        {prof && <span className="text-primary">Written by the professor, not AI</span>}
        <span className="ml-auto">{when(r.createdAt)}</span>
      </div>
      <div className="mt-1"><MathMarkdown source={normalizeDisplayMath(r.body)} compact /></div>
    </li>
  );
}

/** Older reply page shown above newer ones; its own "earlier" button mounts the next older page above it. */
function OlderReplies({ threadId, cursor, scope, active }: { threadId: string; cursor: string; scope: string; active: boolean }) {
  const [more, setMore] = useState(false);
  const params = { cursor };
  const q = useGetClassroomReplies(threadId, params, { query: { queryKey: [...getGetClassroomRepliesQueryKey(threadId, params), scope], staleTime: 60000, enabled: active } });
  if (q.isLoading) return <li className="h-10 animate-pulse rounded-lg bg-muted" />;
  if (q.isError || !q.data) return <li><ErrorRow testId="status-older-replies-error" text="Could not load earlier replies." onRetry={() => void q.refetch()} /></li>;
  return (
    <>
      {q.data.nextCursor && (more
        ? <OlderReplies threadId={threadId} cursor={q.data.nextCursor} scope={scope} active={active} />
        : <li><LoadOlder label="Earlier replies" onClick={() => setMore(true)} testId="button-older-replies" /></li>)}
      {q.data.items.map((r) => <ReplyItem key={r.id} r={r} />)}
    </>
  );
}

export function ThreadView({ threadId, scope, active, instructor = false, onDeleted }: { threadId: string; scope: string; active: boolean; instructor?: boolean; onDeleted: (threadId: string, actor: string) => void }) {
  const [more, setMore] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const t = useGetClassroomThread(threadId, { query: { queryKey: [...getGetClassroomThreadQueryKey(threadId), scope], enabled: active, refetchInterval: active ? POLL : false, refetchOnWindowFocus: active ? 'always' : false } });
  const r = useGetClassroomReplies(threadId, undefined, { query: { queryKey: [...getGetClassroomRepliesQueryKey(threadId), scope], enabled: active, refetchInterval: active ? POLL : false, refetchOnWindowFocus: active ? 'always' : false } });

  if (t.isLoading) return <ListSkeleton rows={2} />;
  if (t.isError || !t.data) {
    const notFound = (t.error as { status?: number } | null)?.status === 404;
    return <ErrorRow testId="status-thread-error" text={notFound ? 'This question no longer exists.' : 'Could not load this question.'} onRetry={() => void t.refetch()} />;
  }
  const th = t.data;
  return (
    <article data-testid={`thread-${th.id}`} className="space-y-4">
      <header className="rounded-xl border border-card-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{th.authorName}</span><RoleBadge role={th.authorRole} /><span>asked {when(th.createdAt)}</span>
          {instructor && <DeleteClassroomThreadDialog thread={th} actor={scope} active={active} open={deleteOpen} onOpenChange={setDeleteOpen} onDeleted={onDeleted} />}
        </div>
        <div data-testid="text-thread-body" className="mt-2"><MathMarkdown source={normalizeDisplayMath(th.body)} /></div>
      </header>
      <section>
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Replies from people in this course</h3>
        {r.isLoading ? <div className="h-16 animate-pulse rounded-lg bg-muted" /> : r.isError || !r.data ? (
          <ErrorRow testId="status-replies-error" text="Could not load replies." onRetry={() => void r.refetch()} />
        ) : (
          <ol className="space-y-2">
            {r.data.nextCursor && (more
              ? <OlderReplies threadId={threadId} cursor={r.data.nextCursor} scope={scope} active={active} />
              : <li><LoadOlder label="Earlier replies" onClick={() => setMore(true)} testId="button-older-replies" /></li>)}
            {r.data.items.length === 0 && <li data-testid="empty-replies" className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">No replies yet. Replies are written by people, never generated automatically.</li>}
            {r.data.items.map((x) => <ReplyItem key={x.id} r={x} />)}
          </ol>
        )}
      </section>
      <ReplyComposer key={threadId} threadId={threadId} locked={!active || deleteOpen} instructor={instructor} />
    </article>
  );
}
