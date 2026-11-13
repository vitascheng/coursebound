import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useCreateTutorConversation, useGetTutorConversation, type HandoutNode, type TutorConversation } from '@workspace/api-client-react';
import { Lock, MessageCircleQuestion, Plus, RotateCcw } from 'lucide-react';
import { SavedTopicChat } from '@/components/saved-topic-chat';
import { useCourse } from '@/hooks/use-course';
import { isUuid, lastTopic, statusOf, topicKeys, useTutorAccess } from '@/lib/tutor-topics';
import { MathMarkdown } from '@/components/math-markdown';

/** A published tutor widget: private, saved per account, bound server-side to this widget's instructions. */
export function HandoutChatWidget({ node }: { node: HandoutNode }) {
  const { actor } = useTutorAccess();
  return (
    <div data-testid={`widget-chatbot-${node.id}`} className="rounded-2xl border border-primary/25 bg-primary/[0.035] p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-display text-lg font-semibold text-primary"><MessageCircleQuestion className="h-4 w-4 text-accent" />{node.title}</p>
        <span className="inline-flex items-center gap-1 text-[11px] text-[hsl(var(--sage))]"><Lock className="h-3 w-3" />Private to your account</span>
      </div>
      {node.body.trim() && <div className="mt-2 border-l-2 border-accent/50 pl-3 text-sm text-muted-foreground"><MathMarkdown source={node.body} compact /></div>}
      <div className="mt-4">
        {actor ? <WidgetChat key={`${actor}:${node.id}`} actor={actor} node={node} /> : (
          <p className="rounded-lg border border-dashed border-border bg-card/70 p-3 text-xs text-muted-foreground">Sign in online to talk this through with the tutor. Conversations are saved to your own account only.</p>
        )}
      </div>
    </div>
  );
}

function WidgetChat({ actor, node }: { actor: string; node: HandoutNode }) {
  const qc = useQueryClient();
  const { course } = useCourse();
  const create = useCreateTutorConversation();
  const scope = `handout:${node.id}`;
  const [selectedId, setSelectedId] = useState<string | null>(() => { const r = lastTopic.get(actor, scope); return isUuid(r) ? r : null; });
  const meta = useGetTutorConversation(selectedId ?? '', {
    query: { queryKey: topicKeys.topic(actor, selectedId ?? ''), enabled: !!selectedId, retry: (n, e) => n < 1 && ![401, 403, 404].includes(statusOf(e) ?? 0) },
  });
  const topic = selectedId && !meta.isError && meta.data?.id === selectedId && meta.data.handoutWidgetId === node.id ? meta.data : null;
  const mismatch = !!selectedId && !meta.isError && !!meta.data && meta.data.id === selectedId && meta.data.handoutWidgetId !== node.id;
  const gone = mismatch || (!!selectedId && meta.isError && [403, 404].includes(statusOf(meta.error) ?? 0));
  const transient = !!selectedId && meta.isError && !gone;
  useEffect(() => { if (gone) { lastTopic.set(actor, scope, null); setSelectedId(null); } }, [gone, actor, scope]);

  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const createTopic = async (): Promise<TutorConversation> => {
    const t = await create.mutateAsync({ data: { expectedAccountId: actor, kind: 'workspace', title: node.title.slice(0, 120), handoutWidgetId: node.id } });
    qc.setQueryData(topicKeys.topic(actor, t.id), t);
    void qc.invalidateQueries({ predicate: (x) => x.queryKey[0] === topicKeys.listPrefix() });
    lastTopic.set(actor, scope, t.id);
    if (mounted.current) setSelectedId(t.id);
    return t;
  };
  const sectionOf = (id: string) => course.materials.find((m) => m.id === id)?.section ?? id;
  const loading = !!selectedId && meta.isLoading;

  return (
    <div className="relative">
      {selectedId && (
        <div className="mb-3 flex justify-end">
          <button type="button" onClick={() => { lastTopic.set(actor, scope, null); setSelectedId(null); }} data-testid={`button-widget-new-${node.id}`}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground transition hover:border-primary hover:text-primary"><Plus className="h-3 w-3" />New chat</button>
        </div>
      )}
      {transient ? (
        <div role="alert" data-testid={`status-widget-error-${node.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <span>Could not load your saved conversation for this widget. It has not been replaced.</span>
          <button type="button" onClick={() => void meta.refetch()} data-testid={`button-widget-retry-${node.id}`} className="inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3 w-3" />Retry</button>
        </div>
      ) : loading || (!!selectedId && !topic) ? <div className="h-24 animate-pulse rounded-xl bg-card/70" /> : (
        <SavedTopicChat actor={actor} topic={topic} createTopic={createTopic} variant="workspace" sectionOf={sectionOf} draftScope={scope}
          placeholder="Start the activity or ask for feedback"
          empty={<p className="text-xs text-muted-foreground">Use this assistant for the learning activity described above.</p>} />
      )}
    </div>
  );
}
