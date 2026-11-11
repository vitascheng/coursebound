import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useCreateTutorConversation, useGetTutorConversation, useListTutorConversations, type TutorConversation,
} from '@workspace/api-client-react';
import { ExternalLink, Lock, MessageSquareText, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { SavedTopicChat, TranscriptSkeleton } from '@/components/saved-topic-chat';
import { DeleteTopicDialog } from '@/components/delete-topic-dialog';
import { ago } from '@/components/topic-rail';
import { isUuid, lastTopic, statusOf, titleFrom, topicKeys } from '@/lib/tutor-topics';
import { cn } from '@/lib/utils';
import { useFullChatSharing } from '@/lib/chat-sharing';

/** Exercise threads bound to the original problemId, saved to the signed-in account and resumable here or in Workspace. */
export function SavedProblemChat({ actor, problemId, solutionRevealed }: { actor: string; problemId: string; solutionRevealed: boolean }) {
  const qc = useQueryClient();
  const search = useSearch();
  const [, setLocation] = useLocation();
  const create = useCreateTutorConversation();
  const sharingActive = useFullChatSharing().active;
  const scope = `problem:${problemId}`;
  const [deleting, setDeleting] = useState(false);
  const [fresh, setFresh] = useState(false);

  const params = { kind: 'problem' as const, problemId, limit: 20, offset: 0 };
  const list = useListTutorConversations(params, { query: { queryKey: topicKeys.list(actor, params), staleTime: 10000 } });
  const threads = list.isError ? [] : list.data?.conversations ?? [];

  const urlChat = new URLSearchParams(search).get('chat');
  const remembered = lastTopic.get(actor, scope);
  const candidate = isUuid(urlChat) ? urlChat : fresh ? null : remembered && threads.some((t) => t.id === remembered) ? remembered : threads[0]?.id ?? null;
  const selectedId = list.isLoading && !isUuid(urlChat) ? null : candidate;

  const meta = useGetTutorConversation(selectedId ?? '', {
    query: { queryKey: topicKeys.topic(actor, selectedId ?? ''), enabled: !!selectedId, retry: (n, e) => n < 1 && ![401, 403, 404].includes(statusOf(e) ?? 0) },
  });
  // Only a topic bound to this exact exercise may continue here.
  const topic = selectedId && !meta.isError && meta.data?.id === selectedId && meta.data.kind === 'problem' && meta.data.problemId === problemId ? meta.data : null;
  const mismatch = !!selectedId && !!meta.data && !topic && !meta.isError;
  const missing = !!selectedId && meta.isError && [403, 404].includes(statusOf(meta.error) ?? 0);

  // Current view; a late creation only selects its topic if the user is still on this exercise's new-thread view.
  const viewRef = useRef<string | null>(selectedId);
  viewRef.current = selectedId;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (topic) lastTopic.set(actor, scope, topic.id); }, [topic, actor, scope]);

  const setChat = (id: string | null) => {
    const p = new URLSearchParams(search);
    if (id) p.set('chat', id); else p.delete('chat');
    setFresh(id === null);
    if (id === null) lastTopic.set(actor, scope, null);
    setLocation(`/materials?${p.toString()}`, { replace: true });
  };

  const createTopic = async (q: string): Promise<TutorConversation> => {
    const t = await create.mutateAsync({ data: { expectedAccountId: actor, kind: 'problem', problemId, title: titleFrom(q) } });
    qc.setQueryData(topicKeys.topic(actor, t.id), t);
    void qc.invalidateQueries({ predicate: (x) => x.queryKey[0] === topicKeys.listPrefix() });
    if (mounted.current && viewRef.current === null) setChat(t.id);
    return t;
  };

  return (
    <section data-testid="section-problem-chat" className="mt-8 rounded-2xl border border-primary/20 bg-primary/[0.03] p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-primary"><MessageSquareText className="h-4 w-4" />Ask about this problem</p>
        <span className="inline-flex items-center gap-1 text-[11px] text-[hsl(var(--sage))]"><Lock className="h-3 w-3" />Saved to your account · {sharingActive ? 'turns sent while full-chat sharing is on also reach teachers' : 'only explicitly shared turns reach teachers'}</span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5" data-testid="list-problem-threads">
        {list.isLoading && <span className="h-6 w-40 animate-pulse rounded-full bg-secondary" />}
        {list.isError && <button type="button" onClick={() => void list.refetch()} data-testid="button-retry-problem-threads" className="inline-flex items-center gap-1 text-xs text-destructive underline"><RotateCcw className="h-3 w-3" />Could not load your threads. Retry</button>}
        {threads.map((t) => (
          <button key={t.id} type="button" onClick={() => setChat(t.id)} data-testid={`button-problem-thread-${t.id}`} title={t.title}
            className={cn('max-w-[220px] truncate rounded-full border px-2.5 py-0.5 text-xs transition', selectedId === t.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary')}>
            {t.title} <span className="opacity-70">· {t.exchangeCount}</span>
          </button>
        ))}
        {threads.length > 0 && (
          <button type="button" onClick={() => setChat(null)} data-testid="button-new-problem-thread"
            className={cn('inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-0.5 text-xs transition', !selectedId ? 'border-primary text-primary' : 'border-border hover:border-primary')}><Plus className="h-3 w-3" />New thread</button>
        )}
        {list.data && list.data.total > threads.length && <Link href="/" className="text-[11px] text-muted-foreground underline">All {list.data.total} in Workspace</Link>}
      </div>

      {topic && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span>{topic.exchangeCount} turn{topic.exchangeCount === 1 ? '' : 's'} · updated {ago(topic.updatedAt)}</span>
          <Link href={`/?chat=${topic.id}`} data-testid="link-thread-in-workspace" className="inline-flex items-center gap-1 hover:text-primary"><ExternalLink className="h-3 w-3" />Open in Workspace</Link>
          <button type="button" onClick={() => setDeleting(true)} data-testid="button-delete-problem-thread" className="inline-flex items-center gap-1 hover:text-destructive"><Trash2 className="h-3 w-3" />Delete</button>
        </div>
      )}

      <div className="mt-4">
        {missing || mismatch ? (
          <div data-testid="status-problem-thread-unavailable" className="rounded-lg border border-dashed border-border bg-card/70 p-4 text-sm">
            <p>{mismatch ? 'That saved thread belongs to a different exercise, so it is not continued here.' : 'That thread is not available. It may have been deleted, or it belongs to another account.'}</p>
            <button type="button" onClick={() => setChat(null)} data-testid="button-problem-thread-new" className="mt-2 text-xs font-semibold text-primary underline">Start a new thread for this exercise</button>
          </div>
        ) : selectedId && meta.isError ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">Could not load this thread. <button type="button" onClick={() => void meta.refetch()} className="font-semibold underline">Retry</button></div>
        ) : (selectedId && !topic) || list.isLoading ? (
          <TranscriptSkeleton />
        ) : (
          <SavedTopicChat actor={actor} topic={topic} createTopic={createTopic} variant="problem" sectionOf={(id) => id}
            problem={{ problemId, solutionRevealed }}
            placeholder="Stuck, or is the solution unclear? Ask about a step, a definition, or where your attempt went wrong."
            empty={<p className="text-xs text-muted-foreground" data-testid="status-problem-thread-empty">Your question starts a thread saved to your account and bound to this exercise. Come back later, here or from Workspace, and continue where you left off.</p>} />
        )}
      </div>
      <DeleteTopicDialog topic={topic} actor={actor} open={deleting && !!topic} onOpenChange={setDeleting} onDeleted={() => setChat(null)} />
    </section>
  );
}
