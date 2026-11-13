import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import {
  listTutorExchanges, useListTutorExchanges, useSendQuestion,
  type Guidance, type TutorConversation, type TutorExchange,
} from '@workspace/api-client-react';
import { AlertTriangle, ArrowUp, BookMarked, ChevronUp, CloudOff, Loader2, Lock, PencilLine, RotateCcw, ShieldAlert } from 'lucide-react';
import { MathMarkdown } from '@/components/math-markdown';
import { CitationChipLabel } from '@/components/citation-label';
import { SharingStatus } from '@/components/sharing-status';
import { SavedChatStatus } from '@/components/saved-chat-status';
import { errorText } from '@/lib/app-state';
import { useFullChatSharing } from '@/lib/chat-sharing';
import { newConversationKey, workspaceConversation } from '@/lib/conversation-identity';
import { deletedTopics, pendingSends, statusOf, topicDrafts, topicKeys, useTutorAccess } from '@/lib/tutor-topics';
import { cn } from '@/lib/utils';

const MAX = 3000;
const PAGE = 25;

export type PromptMessage = { role: 'user' | 'assistant'; content: string; guidance?: { safeFailure: boolean; citations: string[] } };

export function exchangesToMessages(list: TutorExchange[]): PromptMessage[] {
  return list.flatMap((x) => {
    const out: PromptMessage[] = [{ role: 'user', content: x.question }];
    if (x.answer) out.push({ role: 'assistant', content: x.answer.content, guidance: x.answer });
    return out;
  });
}

function UserBubble({ text, testId, muted }: { text: string; testId: string; muted?: boolean }) {
  return (
    <div className="flex justify-end animate-in fade-in slide-in-from-bottom-1 duration-300">
      <p data-testid={testId} className={cn('max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-sm px-4 py-2.5 text-[0.95rem] leading-relaxed shadow-sm', muted ? 'bg-primary/70 text-primary-foreground' : 'bg-primary text-primary-foreground')}>{text}</p>
    </div>
  );
}

function Reply({ g, id, sectionOf, compact }: { g: Guidance; id: string; sectionOf: (id: string) => string; compact?: boolean }) {
  return (
    <div className={cn('rounded-2xl rounded-tl-sm border bg-card shadow-sm animate-in fade-in slide-in-from-bottom-1 duration-300', compact ? 'p-4' : 'p-4 md:p-5', g.safeFailure ? 'border-accent/50' : 'border-card-border')}>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
        <span className={cn('rounded-full px-2 py-0.5', g.mode === 'live' ? 'bg-primary/10 text-primary' : 'bg-accent/15 text-accent')}>{g.mode === 'live' ? 'Live guide' : 'Server fallback (no AI)'}</span>
        {g.safeFailure && <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-destructive"><ShieldAlert className="h-3 w-3" />Outside approved material</span>}
      </div>
      <div data-testid={`text-saved-reply-${id}`} className={cn(!compact && 'font-display text-[1.05rem] leading-relaxed')}>
        <MathMarkdown source={g.content} compact className={compact ? undefined : 'prose-p:my-2 prose-p:text-[1.05rem] prose-p:leading-relaxed'} />
      </div>
      {(g.citations.length > 0 || g.tags.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-border pt-3">
          {g.citations.map((c) => (
            <Link key={c} href={`/materials?s=${encodeURIComponent(c)}`} data-testid={`link-citation-${id}-${c}`}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/60 px-2 py-1 text-xs transition hover:-translate-y-0.5 hover:border-primary hover:text-primary">
              <BookMarked className="h-3 w-3" /><CitationChipLabel id={c} section={sectionOf(c)} />
            </Link>
          ))}
          {g.tags.map((t) => <span key={t} className="ml-auto rounded-full border border-border px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{t}</span>)}
        </div>
      )}
      <SavedChatStatus saved={g.savedChat} testId={`status-saved-chat-${id}`} />
      <SharingStatus sharing={g.sharing} testId={`status-reply-sharing-${id}`} />
    </div>
  );
}

function Writing({ label }: { label: string }) {
  return (
    <div data-testid="status-reply-processing" className="flex items-center gap-1.5 px-1 text-sm text-muted-foreground">
      <span className="font-display italic">{label}</span>
      {[0, 1, 2].map((i) => <span key={i} className="dot-pulse h-1.5 w-1.5 rounded-full bg-accent" style={{ animationDelay: `${i * 0.15}s` }} />)}
    </div>
  );
}

export function TranscriptSkeleton() {
  return (
    <div className="space-y-4" data-testid="status-transcript-loading">
      <div className="ml-auto h-10 w-2/3 animate-pulse rounded-2xl bg-primary/15" />
      <div className="space-y-2 rounded-2xl border border-card-border bg-card p-5"><div className="h-3 w-11/12 animate-pulse rounded bg-muted" /><div className="h-3 w-4/5 animate-pulse rounded bg-muted" /><div className="h-3 w-2/3 animate-pulse rounded bg-muted" /></div>
      <div className="ml-auto h-8 w-1/2 animate-pulse rounded-2xl bg-primary/10" />
    </div>
  );
}

/**
 * One owned, server-saved topic: paginated original history, honest pending state, deduplicated retries.
 * The parent supplies the topic (or null for a not-yet-created one) and a creator.
 */
export function SavedTopicChat({
  actor, topic, createTopic, problem, variant, sectionOf, renderPrompts, empty, placeholder,
}: {
  actor: string;
  topic: TutorConversation | null;
  createTopic: (question: string) => Promise<TutorConversation>;
  /** Current problem view state, for exercise topics opened from Materials. */
  problem?: { problemId: string; solutionRevealed: boolean };
  variant: 'workspace' | 'problem';
  sectionOf: (id: string) => string;
  renderPrompts?: (args: { messages: PromptMessage[]; draft: string; ask: (text: string) => void }) => ReactNode;
  empty?: ReactNode;
  placeholder: string;
}) {
  const qc = useQueryClient();
  const send = useSendQuestion();
  const sharing = useFullChatSharing();
  const { actor: liveActor } = useTutorAccess();
  const actorRef = useRef(liveActor); actorRef.current = liveActor;
  const topicId = topic?.id ?? null;
  const topicRef = useRef(topicId); topicRef.current = topicId;
  const draftSlot = topicId ?? `new:${variant}:${problem?.problemId ?? ''}`;

  const [draft, setDraftState] = useState(() => topicDrafts.get(actor, draftSlot));
  const allPending = useSyncExternalStore(pendingSends.subscribe, pendingSends.snapshot);
  // Creation is bound to the view (slot) it started in; switching topics does not carry it along.
  const [creatingFor, setCreatingFor] = useState<{ slot: string; text: string } | null>(null);
  const creating = !!creatingFor && creatingFor.slot === draftSlot;
  const creatingText = creating ? creatingFor.text : null;
  const [createError, setCreateError] = useState<string | null>(null);
  const [older, setOlder] = useState<TutorExchange[]>([]);
  const [olderMore, setOlderMore] = useState<boolean | null>(null);
  const [olderBusy, setOlderBusy] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const scrollAdjust = useRef<number | null>(null);

  const setDraft = (text: string) => { setDraftState(text); topicDrafts.set(actor, draftSlot, text); };

  // Switching topics swaps drafts; nothing leaks between topics or accounts.
  const slotRef = useRef(draftSlot);
  useEffect(() => {
    if (slotRef.current === draftSlot) return;
    slotRef.current = draftSlot;
    setDraftState(topicDrafts.get(actor, draftSlot));
    setOlder([]); setOlderMore(null); setOlderError(null); setCreateError(null);
  }, [draftSlot, actor]);

  // Global reset (account change, explicit reset) drops pending replies and drafts, even ones started while unmounted.
  const epoch = workspaceConversation.epoch();
  const seenEpoch = useRef(epoch);
  useEffect(() => { if (seenEpoch.current !== epoch) { seenEpoch.current = epoch; setDraftState(''); setOlder([]); } }, [epoch]);

  const latestParams = { conversationId: topicId ?? '', limit: PAGE };
  const latest = useListTutorExchanges(latestParams, {
    query: {
      queryKey: topicKeys.exchanges(actor, latestParams),
      enabled: !!topicId,
      staleTime: 5000,
      refetchOnWindowFocus: true,
      // Poll while the server reports processing, or briefly while this tab knows a send is in flight.
      refetchInterval: (q) => (q.state.data?.exchanges.some((x) => x.status === 'processing')
        || pendingSends.snapshot().some((p) => p.topicId === topicId && p.actor === actor && p.state !== 'failed' && !p.guidance) ? 3000 : false),
    },
  });
  const page = latest.isError ? undefined : latest.data;

  const merged = useMemo(() => {
    const byId = new Map<string, TutorExchange>();
    for (const x of older) byId.set(x.id, x);
    for (const x of page?.exchanges ?? []) byId.set(x.id, x);
    return [...byId.values()].sort((a, b) => a.sequence - b.sequence);
  }, [older, page]);
  const hasMore = older.length ? !!olderMore : !!page?.hasMore;
  const savedIds = useMemo(() => new Set(merged.map((x) => x.requestId)), [merged]);
  const pending = allPending.filter((p) => p.actor === actor && p.epoch === epoch && p.topicId === topicId);
  const pendingById = new Map(pending.map((p) => [p.requestId, p]));
  const visiblePending = pending.filter((p) => !savedIds.has(p.requestId));
  const inFlight = pending.some((p) => p.state !== 'failed' && !p.guidance) || merged.some((x) => x.status === 'processing');

  // If the newest page moved past older pages already loaded, fill the gap so no turn goes missing.
  useEffect(() => {
    if (!topicId || !older.length || !page?.exchanges.length) return;
    const minLatest = page.exchanges[0].sequence;
    const maxOlder = older[older.length - 1].sequence;
    if (minLatest <= maxOlder + 1) return;
    const params = { conversationId: topicId, beforeSequence: minLatest, limit: Math.min(100, minLatest - maxOlder - 1) };
    void qc.fetchQuery({ queryKey: topicKeys.exchanges(actor, params), queryFn: () => listTutorExchanges(params) })
      .then((r) => { if (topicRef.current === topicId) setOlder((cur) => [...cur, ...r.exchanges].sort((a, b) => a.sequence - b.sequence)); })
      .catch(() => undefined);
  }, [page, older, topicId, actor, qc]);

  const loadOlder = async () => {
    if (!topicId || olderBusy) return;
    const cursor = merged[0]?.sequence;
    if (!cursor) return;
    setOlderBusy(true); setOlderError(null);
    const params = { conversationId: topicId, beforeSequence: cursor, limit: PAGE };
    try {
      const r = await qc.fetchQuery({ queryKey: topicKeys.exchanges(actor, params), queryFn: () => listTutorExchanges(params) });
      if (topicRef.current !== topicId) return;
      scrollAdjust.current = document.documentElement.scrollHeight;
      setOlder((cur) => {
        const ids = new Set(cur.map((x) => x.id));
        return [...r.exchanges.filter((x) => !ids.has(x.id)), ...cur].sort((a, b) => a.sequence - b.sequence);
      });
      setOlderMore(r.hasMore);
    } catch (e) { setOlderError(errorText(e)); } finally { setOlderBusy(false); }
  };

  // Keep the reader's place when earlier turns are prepended.
  useLayoutEffect(() => {
    if (scrollAdjust.current === null) return;
    const delta = document.documentElement.scrollHeight - scrollAdjust.current;
    scrollAdjust.current = null;
    if (delta > 0) window.scrollBy(0, delta);
  }, [older]);

  // Scroll to the newest turn on open and whenever a turn is appended (not prepended).
  const tail = `${topicId}|${merged.at(-1)?.id ?? ''}|${merged.at(-1)?.status ?? ''}|${visiblePending.length}`;
  const lastTail = useRef('');
  useEffect(() => {
    if (lastTail.current === tail || (topicId && latest.isLoading)) return;
    const first = !lastTail.current.startsWith(`${topicId}|`);
    lastTail.current = tail;
    if (merged.length || visiblePending.length) endRef.current?.scrollIntoView({ behavior: first ? 'auto' : 'smooth', block: 'end' });
  }, [tail, topicId, latest.isLoading, merged.length, visiblePending.length]);

  const refreshTopic = useCallback((id: string) => {
    void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === topicKeys.listPrefix() });
    void qc.invalidateQueries({ queryKey: topicKeys.topic(actor, id) });
    return qc.refetchQueries({ queryKey: topicKeys.exchanges(actor, { conversationId: id, limit: PAGE }) });
  }, [qc, actor]);

  const dispatch = (t: TutorConversation, requestId: string, question: string) => {
    const ep = workspaceConversation.epoch();
    const act = actor;
    const fresh = () => ep === workspaceConversation.epoch() && actorRef.current === act && !deletedTopics.has(t.id);
    const patch = (fn: (p: import('@/lib/tutor-topics').PendingSend) => import('@/lib/tutor-topics').PendingSend) => pendingSends.patch(requestId, fn);
    pendingSends.upsert({ actor: act, epoch: ep, topicId: t.id, requestId, question, state: 'sending' });
    const problemId = t.kind === 'problem' ? t.problemId ?? undefined : undefined;
    const solutionRevealed = problemId ? (problem?.problemId === problemId ? problem.solutionRevealed : t.solutionRevealed) : undefined;
    send.mutateAsync({ data: {
      message: question, history: [], conversationId: t.id, conversationAccountId: act, clientRequestId: requestId,
      ...(problemId ? { problemId, solutionRevealed } : {}),
      ...sharing.fields(t.id),
    } }).then(async (g) => {
      if (!fresh()) return;
      patch((p) => ({ ...p, guidance: g }));
      await refreshTopic(t.id).catch(() => undefined);
    }).catch(async (e) => {
      if (!fresh()) return;
      // A lost response may still have been saved: check history before offering a resend.
      patch((p) => ({ ...p, state: 'checking' }));
      await refreshTopic(t.id).catch(() => undefined);
      if (!fresh()) return;
      patch((p) => ({ ...p, state: 'failed', error: statusOf(e) === 404 ? 'This topic no longer exists.' : errorText(e) }));
    });
  };

  const ask = async (text: string) => {
    const q = text.trim().slice(0, MAX);
    if (!q || inFlight || creating) return;
    const slot = draftSlot;
    setDraft('');
    let t = topic;
    if (!t) {
      const ep = workspaceConversation.epoch();
      setCreatingFor({ slot, text: q }); setCreateError(null);
      try { t = await createTopic(q); } catch (e) {
        if (ep === workspaceConversation.epoch() && slotRef.current === slot) { setDraftState(q); topicDrafts.set(actor, slot, q); setCreateError(errorText(e)); }
        return;
      } finally { setCreatingFor((c) => (c?.slot === slot ? null : c)); }
      if (ep !== workspaceConversation.epoch() || actorRef.current !== actor) return;
    }
    dispatch(t, newConversationKey(), q);
  };

  const messages = useMemo(() => exchangesToMessages(merged), [merged]);
  const showEmpty = !topicId || (page && merged.length === 0 && visiblePending.length === 0);

  return (
    <div className="flex min-w-0 flex-col" data-testid={`panel-saved-chat-${variant}`}>
      <div className="space-y-4">
        {topicId && latest.isLoading && <TranscriptSkeleton />}
        {topicId && latest.isError && (
          <div data-testid="status-history-error" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            <span className="inline-flex items-center gap-2"><CloudOff className="h-4 w-4" />Could not load this topic's history. Nothing is shown until it loads from your account.</span>
            <button type="button" onClick={() => void latest.refetch()} data-testid="button-retry-history" className="inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3 w-3" />Retry</button>
          </div>
        )}
        {hasMore && (
          <div className="flex flex-col items-center gap-1">
            <button type="button" onClick={() => void loadOlder()} disabled={olderBusy} data-testid="button-load-older"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition hover:border-primary hover:text-primary disabled:opacity-60">
              {olderBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <ChevronUp className="h-3 w-3" />}Earlier turns
            </button>
            {olderError && <span className="text-[11px] text-destructive">Could not load earlier turns: {olderError}</span>}
          </div>
        )}
        {showEmpty && !creating && empty}

        {merged.map((x) => (
          <div key={x.id} className="space-y-3" data-testid={`row-exchange-${x.sequence}`}>
            <UserBubble text={x.question} testId={`text-saved-question-${x.sequence}`} />
            {x.status === 'complete' && x.answer && <Reply g={x.answer} id={String(x.sequence)} sectionOf={sectionOf} compact={variant === 'problem'} />}
            {x.status === 'processing' && <Writing label="Reply in progress. It is saved to this topic, so you can leave and come back" />}
            {x.status === 'failed' && pendingById.get(x.requestId) && pendingById.get(x.requestId)!.state !== 'failed' && !pendingById.get(x.requestId)!.guidance && <Writing label="Retrying your saved question with its original request" />}
            {x.status === 'failed' && pendingById.get(x.requestId)?.state === 'failed' && <p className="px-1 text-[11px] text-destructive" data-testid={`status-retry-failed-${x.sequence}`}>Retry not confirmed: {pendingById.get(x.requestId)!.error}</p>}
            {x.status === 'failed' && !(pendingById.get(x.requestId) && pendingById.get(x.requestId)!.state !== 'failed' && !pendingById.get(x.requestId)!.guidance) && (
              <div data-testid={`status-exchange-failed-${x.sequence}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-xs text-destructive">
                <span className="inline-flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" />No reply was produced{x.lastError ? `: ${x.lastError}` : '.'} Your question is still saved.</span>
                <span className="flex gap-3">
                  <button type="button" disabled={inFlight || !topic} onClick={() => topic && dispatch(topic, x.requestId, x.question)} data-testid={`button-retry-saved-${x.sequence}`} className="inline-flex items-center gap-1 font-semibold underline disabled:opacity-50"><RotateCcw className="h-3 w-3" />Retry saved question</button>
                  <button type="button" onClick={() => { setDraft(x.question); inputRef.current?.focus(); }} data-testid={`button-reask-${x.sequence}`} className="inline-flex items-center gap-1 font-semibold underline"><PencilLine className="h-3 w-3" />Edit as new question</button>
                </span>
              </div>
            )}
          </div>
        ))}

        {creating && <><UserBubble text={creatingText ?? ''} testId="text-creating-topic" muted /><Writing label="Creating a saved topic" /></>}
        {visiblePending.map((p) => (
          <div key={p.requestId} className="space-y-3">
            <UserBubble text={p.question} testId={`text-pending-question-${p.requestId}`} muted={p.state !== 'sending'} />
            {p.guidance ? <Reply g={p.guidance} id={p.requestId} sectionOf={sectionOf} compact={variant === 'problem'} />
              : p.state === 'sending' ? <Writing label="Considering a question back" />
              : p.state === 'checking' ? <Writing label="Connection dropped. Checking whether your question was saved" />
              : (
                <div data-testid="status-send-failed" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-xs text-destructive">
                  <span>Not confirmed saved: {p.error}. Retrying reuses the same request, so it is never saved or answered twice.</span>
                  <span className="flex gap-3">
                    <button type="button" data-testid="button-retry-send" onClick={() => topic && topic.id === p.topicId && dispatch(topic, p.requestId, p.question)} className="inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3 w-3" />Retry</button>
                    <button type="button" data-testid="button-edit-failed" onClick={() => { pendingSends.remove(p.requestId); setDraft(p.question); inputRef.current?.focus(); }} className="font-semibold underline">Edit instead</button>
                  </span>
                </div>
              )}
          </div>
        ))}
        {createError && <p data-testid="status-create-error" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">Could not start a saved topic: {createError}. Your question is back in the box below.</p>}
      </div>

      <div className={cn(variant === 'workspace' && !showEmpty ? 'sticky bottom-0 z-10 -mx-1 mt-4 bg-gradient-to-t from-background via-background to-background/0 px-1 pb-2 pt-4' : 'mt-4')}>
        {!inFlight && !creating && renderPrompts?.({ messages, draft, ask: (t) => void ask(t) })}
        <form onSubmit={(e) => { e.preventDefault(); void ask(draft); }} className="mt-2">
          <div className="flex items-end gap-2 rounded-xl border border-input bg-card p-1.5 shadow-sm transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10">
            <textarea ref={inputRef} value={draft} maxLength={MAX} rows={variant === 'workspace' ? 2 : 2} aria-label="Your question"
              data-testid={variant === 'workspace' ? 'input-question' : 'input-problem-question'}
              onChange={(e) => setDraft(e.target.value.slice(0, MAX))}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void ask(draft); } }}
              placeholder={placeholder}
              className="max-h-[40dvh] min-h-[48px] flex-1 resize-none bg-transparent px-3 py-2 text-[0.95rem] outline-none placeholder:text-muted-foreground/70 [field-sizing:content]" />
            <button type="submit" disabled={!draft.trim() || inFlight || creating} aria-label="Send question"
              data-testid={variant === 'workspace' ? 'button-send' : 'button-send-problem-question'}
              className="mb-0.5 mr-0.5 grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-40">
              {inFlight || creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
            </button>
          </div>
          <p data-testid="text-saved-privacy" className="mt-1.5 flex items-start gap-1.5 px-2 text-[11px] leading-snug text-muted-foreground">
            <Lock className="mt-0.5 h-3 w-3 shrink-0 text-[hsl(var(--sage))]" />
            <span>
              {topicId ? 'Saved to your account; only you can list and reopen this topic.' : 'Sending starts a topic saved to your account; only you can list and reopen it.'}
              {' '}{sharing.active ? 'Full-chat sharing is on: new turns here are also shared with instructors, and shared replies use only earlier shared turns.' : 'Sharing is off, so new turns are not shared with teachers. Only explicitly shared turns ever reach teachers.'}
              {' '}Unsent drafts stay in this tab. Shift+Enter for a new line.
            </span>
          </p>
        </form>
        <div ref={endRef} />
      </div>
    </div>
  );
}
