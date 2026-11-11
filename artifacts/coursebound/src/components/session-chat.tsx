import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { useSendQuestion, type Turn } from '@workspace/api-client-react';
import { ArrowUp, BookMarked, RefreshCcw, ShieldAlert } from 'lucide-react';
import { SharingStatus } from '@/components/sharing-status';
import { useFullChatSharing, workspaceConversation } from '@/lib/chat-sharing';
import { MathMarkdown } from '@/components/math-markdown';
import { CitationChipLabel } from '@/components/citation-label';
import { useAppState, errorText, type ChatMessage, type ReplySource } from '@/lib/app-state';
import { offlineGuidance } from '@/lib/offline-data';
import { cn } from '@/lib/utils';

const SOURCE_LABEL: Record<ReplySource, string> = {
  live: 'Live guide',
  'server-fallback': 'Server fallback (no AI)',
  offline: 'Offline Demo, prewritten',
  'local-fallback': 'Fallback, prewritten',
};

const uid = () => Math.random().toString(36).slice(2);

function Thinking() {
  return (
    <div data-testid="status-thinking" className="flex items-center gap-1.5 px-1 text-sm text-muted-foreground">
      <span className="font-display italic">Considering a question back</span>
      {[0, 1, 2].map((i) => <span key={i} className="dot-pulse h-1.5 w-1.5 rounded-full bg-accent" style={{ animationDelay: `${i * 0.15}s` }} />)}
    </div>
  );
}

function Message({ m, sectionOf }: { m: ChatMessage; sectionOf: (id: string) => string }) {
  if (m.role === 'user') {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
        <p data-testid={`text-user-message-${m.id}`} className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-[0.95rem] text-primary-foreground shadow-sm">{m.content}</p>
      </motion.div>
    );
  }
  const g = m.guidance;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}
      className={cn('rounded-2xl rounded-tl-sm border bg-card p-4 shadow-sm md:p-5', g?.safeFailure ? 'border-accent/50' : 'border-card-border')}>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-wider">
        <span data-testid={`status-reply-source-${m.id}`} className={cn('rounded-full px-2 py-0.5', m.source === 'live' ? 'bg-primary/10 text-primary' : 'bg-accent/15 text-accent')}>{m.source ? SOURCE_LABEL[m.source] : ''}</span>
        {g?.safeFailure && <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-destructive"><ShieldAlert className="h-3 w-3" />Outside approved material</span>}
      </div>
      <div data-testid={`text-assistant-message-${m.id}`} className="font-display text-[1.05rem] leading-relaxed">
        <MathMarkdown source={m.content} compact className="prose-p:my-2 prose-p:text-[1.05rem] prose-p:leading-relaxed" />
      </div>
      {g && (g.citations.length > 0 || g.tags.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-border pt-3">
          {g.citations.map((c) => (
            <Link key={c} href={`/materials?s=${c}`} data-testid={`link-citation-${m.id}-${c}`}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/60 px-2 py-1 text-xs transition hover:-translate-y-0.5 hover:border-primary hover:text-primary">
              <BookMarked className="h-3 w-3" /><CitationChipLabel id={c} section={sectionOf(c)} />
            </Link>
          ))}
          {g.tags.map((t) => <span key={t} className="ml-auto rounded-full border border-border px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{t}</span>)}
        </div>
      )}
      <SharingStatus sharing={g?.sharing} testId={`status-reply-sharing-${m.id}`} />
    </motion.div>
  );
}

/** Guest, offline and unverified chat: tab memory only, never saved. Unchanged session semantics. */
export function SessionChat({ sectionOf, renderPrompts, notice }: {
  sectionOf: (id: string) => string;
  renderPrompts: (args: { messages: ChatMessage[]; draft: string; ask: (t: string) => void; rotate: () => void }) => ReactNode;
  notice: ReactNode;
}) {
  const { local, mode, messages, setMessages, enterFallback } = useAppState();
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const send = useSendQuestion();
  const sharing = useFullChatSharing();
  const sharingUser = sharing.userId;
  const lastUser = useRef(sharingUser);
  lastUser.current = sharingUser;
  const epoch = workspaceConversation.epoch();
  const seenEpoch = useRef(epoch);
  useEffect(() => { if (seenEpoch.current !== epoch) { seenEpoch.current = epoch; setDraft(''); setThinking(false); } }, [epoch]);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [, setRot] = useState(0);
  useEffect(() => { if (messages.length || thinking) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages.length, thinking]);
  const hasMessages = messages.length > 0;

  function ask(text: string) {
    const q = text.trim().slice(0, 3000);
    if (!q || thinking) return;
    const history: Turn[] = messages.slice(-20).map((m) => ({ role: m.role, content: m.content.slice(0, 3000) }));
    setMessages((ms) => [...ms, { id: uid(), role: 'user', content: q }]);
    setDraft('');
    setThinking(true);
    const ep = workspaceConversation.epoch();
    const actor = sharingUser;
    const fresh = () => ep === workspaceConversation.epoch() && actor === lastUser.current;
    const localReply = (source: ReplySource) => {
      if (!fresh()) return;
      const g = offlineGuidance(q, history);
      setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: g.content, guidance: g, source }]);
      setThinking(false);
    };
    if (local) { setTimeout(() => localReply(mode === 'offline' ? 'offline' : 'local-fallback'), 550); return; }
    send.mutate({ data: { message: q, history, ...sharing.fields(workspaceConversation.key()) } }, {
      onSuccess: (g) => {
        if (!fresh()) return; setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: g.content, guidance: g, source: g.mode === 'live' ? 'live' : 'server-fallback' }]); setThinking(false); },
      onError: (e) => { if (!fresh()) return; enterFallback(`guidance: ${errorText(e)}`); localReply('local-fallback'); },
    });
  }

  return (
    <div className="flex min-w-0 flex-col">
      <div className="mb-3 flex items-center justify-between gap-3">
        {notice}
        <button data-testid="button-new-conversation" onClick={() => { workspaceConversation.reset(); setThinking(false); setMessages(() => []); setDraft(''); setRot((r) => r + 2); inputRef.current?.focus(); }} disabled={!hasMessages}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium transition hover:border-primary active:scale-95 disabled:opacity-40">
          <RefreshCcw className="h-3 w-3" />Clear session
        </button>
      </div>
      <div className="space-y-4">
        {!hasMessages ? (
          <motion.h2 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl leading-tight md:text-[2.4rem]">What questions do you have today?</motion.h2>
        ) : (
          <AnimatePresence initial={false}>{messages.map((m) => <Message key={m.id} m={m} sectionOf={sectionOf} />)}</AnimatePresence>
        )}
        {thinking && <Thinking />}
      </div>
      <div className="sticky bottom-0 z-10 -mx-1 mt-4 bg-gradient-to-t from-background via-background to-background/0 px-1 pb-2 pt-4">
        {!thinking && renderPrompts({ messages, draft, ask, rotate: () => setRot((r) => r + 1) })}
        <form onSubmit={(e) => { e.preventDefault(); ask(draft); }} className="mt-2">
          <div className="flex items-end gap-2 rounded-xl border border-input bg-card p-1.5 shadow-sm transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10">
            <textarea ref={inputRef} data-testid="input-question" value={draft} maxLength={3000} rows={2} aria-label="Your question"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(draft); } }}
              placeholder={local ? 'Ask about base case, hypothesis, step, or structure (prewritten replies)' : 'Describe where your reasoning stalls...'}
              className="max-h-[40dvh] min-h-[48px] flex-1 resize-none bg-transparent px-3 py-2 text-[0.95rem] outline-none placeholder:text-muted-foreground/70 [field-sizing:content]" />
            <button type="submit" data-testid="button-send" disabled={!draft.trim() || thinking} aria-label="Send question"
              className="mb-0.5 mr-0.5 grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-40">
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 px-2 text-[11px] text-muted-foreground">Session-only on this device, not saved to any account. {local ? 'Replies are prewritten, not AI. Nothing is shared.' : sharing.active ? 'Full-chat sharing is on: new questions and AI replies are saved for instructors. Shared follow-ups use only earlier shared turns, not your private history.' : 'Private: not shared with instructors. Your session history is sent with each question so the guide can follow up.'}</p>
        </form>
        <div ref={endRef} />
      </div>
    </div>
  );
}

