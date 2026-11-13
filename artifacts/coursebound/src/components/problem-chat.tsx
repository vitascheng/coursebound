import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { AlertTriangle, CornerDownLeft, MessageSquareText, RotateCcw, WifiOff } from 'lucide-react';
import { useSendQuestion, type Guidance, type Turn } from '@workspace/api-client-react';
import { textbookPages } from '@workspace/course-content';
import { MathMarkdown } from '@/components/math-markdown';
import { useAppState, errorText } from '@/lib/app-state';
import { cn } from '@/lib/utils';
import { SharingStatus } from '@/components/sharing-status';
import { useFullChatSharing, newConversationKey } from '@/lib/chat-sharing';
import { FileCitationLabel } from '@/components/citation-label';
import { isNewSourceId } from '@/lib/course-files';
import { SavedProblemChat } from '@/components/saved-problem-chat';
import { useTutorAccess } from '@/lib/tutor-topics';

const MAX = 3000;
type Msg = { role: 'user' | 'assistant'; content: string; guidance?: Guidance };
const known = new Set(textbookPages.map(p => p.id));

function Citation({ id }: { id: string }) {
  if (isNewSourceId(id)) return <Link href={`/materials?s=${encodeURIComponent(id)}`} className="font-semibold text-primary underline-offset-2 hover:underline"><FileCitationLabel id={id} /></Link>;
  const m = /^tb-p(\d+)$/.exec(id);
  const label = m ? `Book PDF p. ${m[1]}` : id;
  if (known.has(id)) return <Link href={`/materials?s=${encodeURIComponent(id)}`} className="font-semibold text-primary underline-offset-2 hover:underline">{label}</Link>;
  return <span className="font-mono">{label}</span>;
}

/** Session-only tutor conversation scoped to one problem. Remount (key) on problem change to reset. */
function SessionProblemChat({ problemId, solutionRevealed }: { problemId: string; solutionRevealed: boolean }) {
  const { local } = useAppState();
  const send = useSendQuestion();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [failed, setFailed] = useState<{ text: string; error: string } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const sharing = useFullChatSharing();
  // Stable key for this problem conversation (component remounts per problem); epoch guards stale replies.
  const convKey = useRef(newConversationKey());
  const epoch = useRef(0);
  const lastUser = useRef(sharing.userId);
  const actorRef = useRef(sharing.userId);
  actorRef.current = sharing.userId;
  useEffect(() => {
    if (lastUser.current === sharing.userId) return;
    lastUser.current = sharing.userId; epoch.current++; convKey.current = newConversationKey();
    setMsgs([]); setFailed(null); setDraft('');
  }, [sharing.userId]);
  useEffect(() => () => { epoch.current++; }, []);

  const submit = (text: string) => {
    const message = text.trim().slice(0, MAX);
    if (!message || send.isPending || local) return;
    const history: Turn[] = msgs.slice(-20).map(m => ({ role: m.role, content: m.content.slice(0, MAX) }));
    setFailed(null);
    setMsgs(m => [...m, { role: 'user', content: message }]);
    setDraft('');
    const id = epoch.current;
    const actor = sharing.userId;
    send.mutate({ data: { message, history, problemId, solutionRevealed, ...sharing.fields(convKey.current) } }, {
      onSuccess: g => {
        if (id !== epoch.current || actor !== actorRef.current) return;
        setMsgs(m => [...m, { role: 'assistant', content: g.content, guidance: g }]);
        setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
      },
      onError: e => {
        if (id !== epoch.current || actor !== actorRef.current) return;
        setMsgs(m => m.slice(0, -1));
        setDraft(message);
        setFailed({ text: message, error: errorText(e) });
      },
    });
  };

  return (
    <section data-testid="section-problem-chat" className="mt-8 rounded-2xl border border-primary/20 bg-primary/[0.03] p-5">
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-primary"><MessageSquareText className="h-4 w-4" />Ask about this problem</p>
      <p className="mt-1 text-xs text-muted-foreground">Live AI tutor, grounded in this exercise. {sharing.active ? 'New questions and AI replies contribute to AI teaching analysis; instructors cannot browse originals. Follow-ups use earlier contributed turns in this problem, not private history.' : 'Your question and recent turns are sent to the AI service. Session-only: not saved to any account or used for teaching analysis; it is cleared when you move on. Sign in online to keep exercise threads.'}</p>

      {local ? (
        <div data-testid="status-problem-chat-offline" className="mt-4 flex gap-3 rounded-lg border border-dashed border-border bg-card/70 p-4 text-sm">
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p>This problem-specific chat needs <span className="font-semibold">Online mode</span>. Offline answers are not grounded in this exercise, so none are given here. Switch to Online mode from the header to ask a question.</p>
        </div>
      ) : (
        <>
          {msgs.length > 0 && (
            <ol className="mt-4 space-y-3">
              {msgs.map((m, i) => (
                <li key={i} className={cn('animate-in fade-in slide-in-from-bottom-1 duration-300', m.role === 'user' ? 'ml-8 rounded-xl bg-primary px-4 py-2.5 text-sm text-primary-foreground' : 'mr-4 rounded-xl border border-card-border bg-card px-4 py-3')} data-testid={`text-problem-chat-${m.role}-${i}`}>
                  {m.role === 'user' ? <p className="whitespace-pre-wrap">{m.content}</p> : (
                    <>
                      {m.guidance?.mode === 'fallback' && (
                        <p className="mb-2 inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent"><AlertTriangle className="h-3 w-3" />Contextual tutor unavailable</p>
                      )}
                      <MathMarkdown source={m.content} compact />
                      {m.guidance && m.guidance.citations.length > 0 && (
                        <p className="mt-2 flex flex-wrap gap-x-2 border-t border-border pt-2 text-xs text-muted-foreground">Referenced: {m.guidance.citations.map((c, k) => <span key={c}>{k > 0 && '· '}<Citation id={c} /></span>)}</p>
                      )}
                      <SharingStatus sharing={m.guidance?.sharing} testId={`status-problem-chat-sharing-${i}`} />
                    </>
                  )}
                </li>
              ))}
              {send.isPending && (
                <li className="mr-4 flex items-center gap-1 rounded-xl border border-card-border bg-card px-4 py-3" data-testid="status-problem-chat-pending">
                  {[0, 1, 2].map(k => <span key={k} className="dot-pulse h-1.5 w-1.5 rounded-full bg-primary" style={{ animationDelay: `${k * 0.15}s` }} />)}
                  <span className="ml-2 text-xs text-muted-foreground">Thinking about this problem</span>
                </li>
              )}
            </ol>
          )}
          <div ref={endRef} />
          {failed && (
            <div data-testid="status-problem-chat-error" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              <span>Could not reach the tutor ({failed.error}). Your question is kept below.</span>
              <button onClick={() => submit(draft || failed.text)} data-testid="button-retry-problem-question" className="inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3 w-3" />Retry</button>
            </div>
          )}
          <form className="mt-4" onSubmit={e => { e.preventDefault(); submit(draft); }}>
            <textarea value={draft} onChange={e => setDraft(e.target.value.slice(0, MAX))} rows={3} data-testid="input-problem-question"
              aria-label="Ask about this problem"
              onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(draft); } }}
              placeholder="Stuck, or is the solution unclear? Ask about a step, a definition, or where your attempt went wrong."
              className="w-full resize-y rounded-lg border border-input bg-card px-3 py-2.5 text-sm outline-none transition focus:border-primary" />
            <div className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
              <span className="font-mono">{draft.length} / {MAX}</span>
              <button type="submit" disabled={!draft.trim() || send.isPending} data-testid="button-send-problem-question"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:-translate-y-0.5 active:scale-[0.98] disabled:translate-y-0 disabled:opacity-40">
                {send.isPending ? 'Sending' : 'Ask'}<CornerDownLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}

/** Saved, resumable threads for a verified online account; session-only otherwise. */
export function ProblemChat({ problemId, solutionRevealed }: { problemId: string; solutionRevealed: boolean }) {
  const { eligible, actor } = useTutorAccess();
  if (eligible && actor) return <SavedProblemChat key={actor} actor={actor} problemId={problemId} solutionRevealed={solutionRevealed} />;
  return <SessionProblemChat problemId={problemId} solutionRevealed={solutionRevealed} />;
}
