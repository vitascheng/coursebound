import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  useListOwnSharedChats, useListInstructorSharedChats, useGetOwnSharedChat, useGetInstructorSharedChat,
  getListOwnSharedChatsQueryKey, getListInstructorSharedChatsQueryKey, getGetOwnSharedChatQueryKey, getGetInstructorSharedChatQueryKey,
  type InstructorPeriod, type SharedChatDetail, type SharedChatList,
} from '@workspace/api-client-react';
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, MessagesSquare, Search, ShieldQuestion } from 'lucide-react';
import { MathMarkdown } from '@/components/math-markdown';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const LIMIT = 20;
const PERIODS: { v: InstructorPeriod; label: string }[] = [
  { v: 'last_24_hours', label: 'Last 24 hours' }, { v: 'this_week', label: 'This week (UTC)' }, { v: 'last_7_days', label: 'Last 7 days' }, { v: 'all_time', label: 'All time' },
];
const fmt = (s: string | null) => { if (!s) return ''; const d = new Date(s); return isNaN(d.getTime()) ? s : d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }); };

type Props = {
  audience: 'student' | 'instructor';
  actorId: string;
  conversationId: string | null;
  exchangeId?: string | null;
  onSelect: (id: string | null) => void;
};

/** Read-only browser of explicitly shared full conversations. Text is unverified student evidence, not a course source. */
export function SharedChatLibrary({ audience, actorId, conversationId, exchangeId, onSelect }: Props) {
  const instructor = audience === 'instructor';
  const [period, setPeriod] = useState<InstructorPeriod>('all_time');
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const params = { offset, limit: LIMIT, period, ...(search ? { search } : {}) };
  const listOpts = { enabled: true, staleTime: 0, refetchInterval: 30000, refetchOnWindowFocus: 'always' as const, retry: 1 };

  const ownList = useListOwnSharedChats(params, { query: { ...listOpts, enabled: !instructor, queryKey: [...getListOwnSharedChatsQueryKey(params), actorId] } });
  const insList = useListInstructorSharedChats(params, { query: { ...listOpts, enabled: instructor, queryKey: [...getListInstructorSharedChatsQueryKey(params), actorId] } });
  const list = instructor ? insList : ownList;
  const listData: SharedChatList | undefined = list.isError ? undefined : list.data;

  const cid = conversationId ?? '';
  const detailOpts = { staleTime: 0, refetchInterval: 30000, retry: 1 };
  const ownDetail = useGetOwnSharedChat(cid, { query: { ...detailOpts, enabled: !instructor && !!cid, queryKey: [...getGetOwnSharedChatQueryKey(cid), actorId] } });
  const insDetail = useGetInstructorSharedChat(cid, { query: { ...detailOpts, enabled: instructor && !!cid, queryKey: [...getGetInstructorSharedChatQueryKey(cid), actorId] } });
  const detail = instructor ? insDetail : ownDetail;
  const detailData: SharedChatDetail | undefined = detail.isError ? undefined : detail.data;

  const submit = (e: FormEvent) => { e.preventDefault(); setOffset(0); setSearch(draft.trim().slice(0, 200)); };
  const total = listData?.total ?? 0;

  return (
    <section data-testid={`section-shared-chats-${audience}`} className="overflow-hidden rounded-xl border border-card-border bg-card shadow-md">
      <header className="paper-grid border-b border-border p-4 md:p-5">
        <h2 className="font-display text-xl font-semibold text-primary md:text-2xl">{instructor ? 'Shared chats' : 'Your shared chats'}</h2>
        <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
          {instructor
            ? 'Full questions and AI replies from students who explicitly opted in. No names or emails are supplied, though students may have typed personal details. Student text is unverified evidence of difficulty, not a faculty-approved course source. Withdrawn conversations disappear here.'
            : 'Exactly what instructors can read from your account. Turning full-chat sharing off withdraws all of it. Copies instructors already saved or downloaded cannot be recalled.'}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <form onSubmit={submit} className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-input bg-card px-2 py-1 focus-within:border-primary">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input data-testid="input-shared-chat-search" value={draft} maxLength={200} onChange={(e) => setDraft(e.target.value)} placeholder="Search full text of questions and replies"
              aria-label="Search shared chats" className="h-8 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            <button type="submit" data-testid="button-shared-chat-search" className="rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground active:scale-95">Search</button>
          </form>
          <div role="radiogroup" aria-label="Time period" className="flex flex-wrap gap-1 rounded-lg border border-border bg-background/70 p-1">
            {PERIODS.map((p) => (
              <button key={p.v} type="button" role="radio" aria-checked={period === p.v} data-testid={`select-shared-period-${p.v}`} onClick={() => { setPeriod(p.v); setOffset(0); }}
                className={cn('rounded-md px-2.5 py-1 text-xs font-semibold transition', period === p.v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>{p.label}</button>
            ))}
          </div>
        </div>
      </header>

      <div className="grid min-h-[360px] md:grid-cols-[300px_1fr]">
        <aside className={cn('border-border md:border-r', conversationId && 'hidden md:block')}>
          {list.isLoading ? (
            <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
          ) : list.isError || !listData ? (
            <ErrorBox text="Could not load shared conversations. Nothing cached is shown." onRetry={() => void list.refetch()} tid="list" />
          ) : listData.conversations.length === 0 ? (
            <div data-testid="empty-shared-chats" className="grid place-items-center p-8 text-center">
              <Inbox className="h-8 w-8 text-muted-foreground/60" />
              <p className="mt-2 font-display text-lg">{search ? 'No matches' : 'Nothing shared here'}</p>
              <p className="mt-1 text-xs text-muted-foreground">{search ? 'Try different words or a wider period.' : instructor ? 'No student has shared a conversation in this period. Absence of shared chats does not mean absence of confusion.' : 'Questions you send while full-chat sharing is on appear here.'}</p>
            </div>
          ) : (
            <>
              <ol className="divide-y divide-border">
                {listData.conversations.map((c) => (
                  <li key={c.id}>
                    <button type="button" data-testid={`button-shared-chat-${c.id}`} onClick={() => onSelect(c.id)}
                      className={cn('block w-full px-4 py-3 text-left transition hover:bg-primary/5', c.id === conversationId && 'margin-rule bg-primary/[0.07]')}>
                      <p className="line-clamp-2 text-sm font-medium">{c.title}</p>
                      <p className="mt-1 font-mono text-[10px] text-muted-foreground">{c.exchanges} exchange{c.exchanges === 1 ? '' : 's'} | {fmt(c.updatedAt)}</p>
                    </button>
                  </li>
                ))}
              </ol>
              <div className="flex items-center justify-between border-t border-border px-4 py-2 text-xs text-muted-foreground">
                <span data-testid="text-shared-chat-range">{offset + 1}-{Math.min(offset + LIMIT, total)} of {total}</span>
                <span className="flex gap-1">
                  <button type="button" data-testid="button-shared-prev" aria-label="Previous page" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))} className="rounded p-1 hover:bg-secondary disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
                  <button type="button" data-testid="button-shared-next" aria-label="Next page" disabled={offset + LIMIT >= total} onClick={() => setOffset(offset + LIMIT)} className="rounded p-1 hover:bg-secondary disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
                </span>
              </div>
            </>
          )}
        </aside>

        <div className={cn('min-w-0', !conversationId && 'hidden md:block')}>
          {!conversationId ? (
            <div className="grid h-full place-items-center p-8 text-center text-sm text-muted-foreground">
              <div><MessagesSquare className="mx-auto h-8 w-8 opacity-50" /><p className="mt-2">Choose a conversation to read it in full.</p></div>
            </div>
          ) : (
            <div className="p-4 md:p-5">
              <button type="button" data-testid="button-shared-chat-back" onClick={() => onSelect(null)} className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-primary md:hidden"><ChevronLeft className="h-3.5 w-3.5" />All conversations</button>
              {detail.isLoading ? <div className="space-y-3"><Skeleton className="h-16 w-2/3" /><Skeleton className="h-32" /></div>
                : detail.isError || !detailData ? <ErrorBox text="This conversation is unavailable. It may have been withdrawn by the student, or your access changed." onRetry={() => void detail.refetch()} tid="detail" />
                  : <Transcript detail={detailData} focus={exchangeId ?? null} />}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Transcript({ detail, focus }: { detail: SharedChatDetail; focus: string | null }) {
  const refs = useRef<Record<string, HTMLElement | null>>({});
  useEffect(() => { if (focus) refs.current[focus]?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [focus, detail.id]);
  return (
    <div data-testid="list-shared-exchanges" className="space-y-5">
      <p className="flex items-start gap-1.5 rounded-md border border-dashed border-accent/40 bg-accent/[0.05] px-3 py-2 text-[11px] text-muted-foreground">
        <ShieldQuestion className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />Read-only. Student questions are unverified; AI replies are not faculty-reviewed. {detail.total} exchange{detail.total === 1 ? '' : 's'}.
      </p>
      {detail.exchanges.map((x, i) => (
        <article key={x.id} ref={(el) => { refs.current[x.id] = el; }} data-testid={`card-shared-exchange-${x.id}`}
          className={cn('scroll-mt-24 space-y-2 rounded-lg', x.id === focus && 'section-flash ring-2 ring-accent/50 ring-offset-2 ring-offset-card')}>
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">#{i + 1} | {fmt(x.submittedAt)}{x.problemId ? ` | problem ${x.problemId}` : ''}</p>
          <div className="ml-auto max-w-[90%] whitespace-pre-wrap rounded-xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">{x.question}</div>
          {x.answer === null ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-2 text-xs italic text-muted-foreground">No AI reply was recorded for this question.</p>
          ) : (
            <div className="margin-rule rounded-xl border border-border bg-background/60 p-4 pl-5">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">AI reply{x.replyMode ? ` | ${x.replyMode}` : ''}{x.repliedAt ? ` | ${fmt(x.repliedAt)}` : ''}</p>
              <MathMarkdown source={x.answer} compact />
              {x.citations.length > 0 && <p className="mt-2 border-t border-dashed border-border pt-2 font-mono text-[10px] text-muted-foreground">Cited: {x.citations.join(', ')}</p>}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function ErrorBox({ text, onRetry, tid }: { text: string; onRetry: () => void; tid: string }) {
  return (
    <div role="alert" data-testid={`error-shared-${tid}`} className="m-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
      <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" />{text}</p>
      <button type="button" data-testid={`button-retry-shared-${tid}`} onClick={onRetry} className="mt-2 rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Retry</button>
    </div>
  );
}
