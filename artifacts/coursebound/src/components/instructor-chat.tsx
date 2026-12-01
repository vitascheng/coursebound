import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { motion } from 'framer-motion';
import { useSendInstructorMessage, type InstructorReply, type InstructorScope, type InstructorPeriod, type Turn } from '@workspace/api-client-react';
import { AlertTriangle, ArrowRight, ArrowUp, ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { SnapshotProvenance, sourceLabel } from '@/components/chat-evidence';
import { useAppState, errorText } from '@/lib/app-state';
import { instructorDemoReply } from '@/lib/instructor-demo';
import { MathMarkdown } from '@/components/math-markdown';
import { InstructorPdfButton } from '@/components/instructor-pdf-button';
import { instructorReplyPdf } from '@/lib/instructor-pdf-document';
import { cn } from '@/lib/utils';

type Msg = { id: string; role: 'user' | 'assistant'; content: string; reply?: InstructorReply };

const MAX = 3000;
const STARTERS = ['Which concepts or proof steps are my students finding hardest right now?', 'How should I address the most common difficulty in my next class?'];
const FOLLOWUPS = ['Explain the top theme and its limits', 'Suggest one in-class question for that theme', 'What evidence is too thin to act on?'];
const SCOPES: { v: InstructorScope; label: string; hint: string }[] = [
  { v: 'shared', label: 'Shared student conversations', hint: 'AI analyzes opted-in questions and replies without exposing original chats. Counts are exchanges, not unique students; absent data does not mean no confusion.' },
  { v: 'demo', label: 'Simulated sample only', hint: 'Undated demo sample. Not actual weekly student data.' },
];
const PERIODS: { v: InstructorPeriod; label: string }[] = [
  { v: 'last_24_hours', label: 'Last 24 hours' },
  { v: 'this_week', label: 'This week (UTC)' },
  { v: 'last_7_days', label: 'Last 7 days' },
  { v: 'all_time', label: 'All available' },
];

let seq = 0;
const nid = () => `m${Date.now()}-${seq++}`;

function Segmented<T extends string>({ label, testid, value, options, onChange, disabled }: { label: string; testid: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; disabled: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} data-testid={testid} className="flex flex-wrap gap-1 rounded-lg border border-border bg-background/70 p-1">
      {options.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={value === o.v} disabled={disabled} data-testid={`${testid}-${o.v}`} onClick={() => onChange(o.v)}
          className={cn('min-h-9 rounded-md px-3 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50', value === o.v ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const ScopePicker = Segmented<InstructorScope>;
const PeriodPicker = Segmented<InstructorPeriod>;

export function InstructorChat() {
  const { local, mode, simulated } = useAppState();
  const send = useSendInstructorMessage();
  const [scope, setScope] = useState<InstructorScope>(() => (local ? 'demo' : 'shared'));
  const [period, setPeriod] = useState<InstructorPeriod>('this_week');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<{ text: string; error: string } | null>(null);
  const [showScope, setShowScope] = useState(false);
  const reqId = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (local) setScope('demo'); }, [local]);

  const reset = () => { reqId.current++; setMsgs([]); setFailed(null); setPending(false); setInput(''); };
  useEffect(() => { reset(); }, [scope, period, local]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [msgs.length, pending, failed]);

  const ask = async (raw: string, base: Msg[]) => {
    const text = raw.trim().slice(0, MAX);
    if (!text || pending) return;
    const id = ++reqId.current;
    const history: Turn[] = base.slice(-12).map((m) => ({ role: m.role, content: m.content.slice(0, MAX) }));
    setMsgs([...base, { id: nid(), role: 'user', content: text }]);
    setInput(''); setFailed(null); setPending(true);
    try {
      const reply = local
        ? instructorDemoReply(text, scope, period, simulated.enabled ? simulated.tags : [])
        : await send.mutateAsync({ data: { message: text, history, scope, period, ...(scope === 'shared' ? { useSharedChats: true } : {}) } });
      if (id !== reqId.current) return;
      setMsgs((m) => [...m, { id: nid(), role: 'assistant', content: reply.content, reply }]);
    } catch (e) {
      if (id !== reqId.current) return;
      setMsgs(base);
      setFailed({ text, error: errorText(e) });
    } finally {
      if (id === reqId.current) setPending(false);
    }
  };

  const submit = (e?: FormEvent) => { e?.preventDefault(); void ask(input, msgs); };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } };
  const scopeHint = SCOPES.find((s) => s.v === scope)!.hint;
  const lastAssistant = msgs.length > 0 && msgs[msgs.length - 1].role === 'assistant';
  const scopeLabel = SCOPES.find((s) => s.v === scope)!.label;
  const periodLabel = PERIODS.find((p) => p.v === period)!.label;
  const empty = msgs.length === 0 && !pending && !failed;

  return (
    <section data-testid="section-instructor-chat" aria-label="Instructor analysis conversation" className="overflow-hidden rounded-xl border border-card-border bg-card shadow-sm">
      <header className="border-b border-border px-4 py-3 md:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <p data-testid="text-chat-scope-summary" className="min-w-0 flex-1 text-muted-foreground">
            Reading <span className="font-medium text-foreground">{scopeLabel}</span> from <span className="font-medium text-foreground">{periodLabel}</span>
          </p>
          <button type="button" data-testid="button-toggle-chat-scope" aria-expanded={showScope} aria-controls="chat-scope-controls" onClick={() => setShowScope((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-primary transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <SlidersHorizontal className="h-4 w-4" />Change<ChevronDown className={cn('h-4 w-4 transition-transform duration-200', showScope && 'rotate-180')} />
          </button>
          <button type="button" data-testid="button-new-conversation" onClick={reset} disabled={pending || (msgs.length === 0 && !failed)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 font-medium transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 disabled:opacity-40">
            <RotateCcw className="h-4 w-4" />New conversation
          </button>
        </div>
        <div id="chat-scope-controls" hidden={!showScope} className="mt-3 space-y-3 rounded-lg bg-secondary/50 p-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <p className="mb-1.5 text-sm font-medium text-foreground">Data source</p>
              <ScopePicker label="Data source" testid="select-chat-source" value={scope} options={SCOPES} onChange={setScope} disabled={pending} />
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-foreground">Time period</p>
              <PeriodPicker label="Time period" testid="select-chat-period" value={period} options={PERIODS} onChange={setPeriod} disabled={pending} />
            </div>
          </div>
          <p data-testid="text-chat-scope-hint" className="text-sm leading-relaxed text-muted-foreground">
            {scopeHint}{scope === 'demo' && ' Theme counts may overlap and are not distinct student totals.'} Changing either setting starts a new conversation.
            {pending && <span className="mt-1 block">Source and period are locked while a reply is pending.</span>}
          </p>
        </div>
        {local && <p data-testid="text-chat-local-mode" role="status" className="mt-3 rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-sm font-medium text-accent">{mode === 'offline' ? 'Offline Demo' : 'Fallback mode'}: answers come from a bundled rule-based summary. Shared data is unavailable offline.</p>}
      </header>

      <div data-testid="list-chat-messages" aria-live="polite" className={cn('space-y-4 overflow-y-auto p-4 md:p-5', empty ? '' : 'max-h-[min(60dvh,560px)] min-h-[180px]')}>
        {empty && (
          <div data-testid="empty-chat" className="py-2">
            <p className="font-display text-xl text-foreground">Try one of these, or write your own below.</p>
            <p className="mt-1 text-sm text-muted-foreground">If the shared evidence is too thin to answer, the reply will say so rather than guess.</p>
            <div className="mt-4 grid gap-2">
              {STARTERS.map((s, i) => (
                <button key={s} type="button" data-testid={`button-starter-${i}`} onClick={() => void ask(s, msgs)}
                  className="group flex items-start justify-between gap-3 rounded-lg border border-border bg-background px-4 py-3 text-left text-[15px] leading-snug text-foreground transition hover:border-primary/60 hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]">
                  <span>{s}</span><ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5" />
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => m.role === 'user' ? (
          <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} data-testid={`message-user-${i}`}
            className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">{m.content}</motion.div>
        ) : (
          <motion.article key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} data-testid={`message-assistant-${i}`} className="rounded-xl border border-border bg-background/60 p-4 md:p-5">
            {m.reply && (
              <p className="mb-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                <span data-testid={`status-reply-mode-${i}`} className={cn('font-medium', m.reply.mode === 'live' ? 'text-primary' : 'text-accent')}>{m.reply.mode === 'live' ? 'Live AI' : 'Rule-based summary'}</span>
                <span aria-hidden>·</span><span>{sourceLabel(m.reply.snapshot)}</span>
                <span aria-hidden>·</span><span data-testid={`text-reply-period-${i}`}>{m.reply.snapshot.periodLabel}</span>
              </p>
            )}
            <MathMarkdown source={m.content} compact className="cb-body-copy" />
            {m.reply && (
              <>
                <SnapshotProvenance snapshot={m.reply.snapshot} testId={`text-reply-provenance-${i}`} />
                <div className="mt-3">
                  <InstructorPdfButton document={instructorReplyPdf(m.reply, msgs[i - 1]?.role === 'user' ? msgs[i - 1].content : '')}
                    testId={`button-download-instructor-pdf-${i}`} />
                </div>
              </>
            )}
          </motion.article>
        ))}
        {pending && (
          <div data-testid="status-chat-pending" className="flex items-center gap-1.5 rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
            {scope === 'shared' ? 'Reading shared conversations' : 'Reading the theme snapshot'}
            {[0, 1, 2].map((d) => <span key={d} className="dot-pulse inline-block h-1.5 w-1.5 rounded-full bg-accent" style={{ animationDelay: `${d * 0.15}s` }} />)}
          </div>
        )}
        {failed && (
          <div data-testid="error-chat" role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" />The analysis request failed</p>
            <p className="mt-1 text-muted-foreground">{failed.error}</p>
            <button type="button" data-testid="button-retry-chat" onClick={() => void ask(failed.text, msgs)} className="mt-3 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground active:scale-95">Retry</button>
          </div>
        )}
        {lastAssistant && !pending && (
          <div className="flex flex-wrap gap-2 pt-1">
            {FOLLOWUPS.map((f, i) => (
              <button key={f} type="button" data-testid={`button-followup-${i}`} onClick={() => void ask(f, msgs)}
                className="rounded-full border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95">{f}</button>
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className={cn('p-3 md:p-4', !empty && 'border-t border-border bg-background/50')}>
        <label htmlFor="instructor-chat-input" className="sr-only">Ask about your class</label>
        <div className="flex items-end gap-2 rounded-lg border border-input bg-card p-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15 transition">
          <textarea id="instructor-chat-input" data-testid="input-instructor-chat" value={input} onChange={(e) => setInput(e.target.value.slice(0, MAX))} onKeyDown={onKey}
            rows={2} disabled={pending} placeholder="Ask about your students' difficulties or how to teach a topic"
            className="min-h-[48px] flex-1 resize-none bg-transparent px-1 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground disabled:opacity-60" />
          <button type="submit" data-testid="button-send-instructor-chat" aria-label="Send" disabled={pending || !input.trim()}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground transition active:scale-95 disabled:opacity-40">
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1.5 flex justify-between gap-2 text-xs text-muted-foreground"><span>Enter to send, Shift+Enter for a new line</span><span className="font-mono">{input.length}/{MAX}</span></p>
      </form>
    </section>
  );
}
