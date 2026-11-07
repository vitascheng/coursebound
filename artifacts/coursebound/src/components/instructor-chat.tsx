import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { motion } from 'framer-motion';
import { useSendInstructorMessage, type InstructorReply, type InstructorScope, type InstructorPeriod, type Turn } from '@workspace/api-client-react';
import { AlertTriangle, ArrowUp, MessagesSquare, RotateCcw, ShieldCheck } from 'lucide-react';
import { useAppState, errorText } from '@/lib/app-state';
import { instructorDemoReply } from '@/lib/instructor-demo';
import { MathMarkdown } from '@/components/math-markdown';
import { InstructorPdfButton } from '@/components/instructor-pdf-button';
import { instructorReplyPdf } from '@/lib/instructor-pdf-document';
import { cn } from '@/lib/utils';

type Msg = { id: string; role: 'user' | 'assistant'; content: string; reply?: InstructorReply };

const MAX = 3000;
const STARTERS = ['Which concepts need attention?', 'How should I respond in class?'];
const FOLLOWUPS = ['Explain the top theme and its limits', 'Suggest one in-class question for that theme', 'What evidence is too thin to act on?'];
const SCOPES: { v: InstructorScope; label: string; hint: string }[] = [
  { v: 'demo', label: 'Simulated sample only', hint: 'Undated demo sample. Not actual weekly student data.' },
  { v: 'shared', label: 'Opt-in shared only', hint: 'Only browser contributions that opted in. No simulated baseline.' },
];
const PERIODS: { v: InstructorPeriod; label: string }[] = [
  { v: 'this_week', label: 'This week (UTC)' },
  { v: 'last_7_days', label: 'Last 7 days' },
  { v: 'all_time', label: 'All available' },
];

const fmt = (s: string) => {
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toLocaleString('en-US', { timeZone: 'UTC', timeZoneName: 'short' });
};
let seq = 0;
const nid = () => `m${Date.now()}-${seq++}`;

function Segmented<T extends string>({ label, testid, value, options, onChange, disabled }: { label: string; testid: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; disabled: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} data-testid={testid} className="flex flex-wrap gap-1 rounded-lg border border-border bg-background/70 p-1">
      {options.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={value === o.v} disabled={disabled} data-testid={`${testid}-${o.v}`} onClick={() => onChange(o.v)}
          className={cn('rounded-md px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50', value === o.v ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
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
  const [scope, setScope] = useState<InstructorScope>('demo');
  const [period, setPeriod] = useState<InstructorPeriod>('this_week');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<{ text: string; error: string } | null>(null);
  const reqId = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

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
        : await send.mutateAsync({ data: { message: text, history, scope, period } });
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

  return (
    <section data-testid="section-instructor-chat" aria-label="Instructor analysis conversation" className="overflow-hidden rounded-xl border border-card-border bg-card shadow-md">
      <header className="paper-grid border-b border-border p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-primary md:text-2xl">Analysis conversation</h2>
            <p className="mt-1 max-w-xl text-xs text-muted-foreground">Aggregated question themes only, never homework answers or individual conversations. Separate from student chat. Kept while you switch tabs; cleared on reload. Online, your prompts and the released aggregate snapshot are sent to AI; this app does not save the conversation.</p>
          </div>
          <button type="button" data-testid="button-new-conversation" onClick={reset} disabled={pending || (msgs.length === 0 && !failed)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary active:scale-95 disabled:opacity-40">
            <RotateCcw className="h-3.5 w-3.5" />New conversation
          </button>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Data source</p>
            <ScopePicker label="Data source" testid="select-chat-source" value={scope} options={SCOPES} onChange={setScope} disabled={pending} />
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Time period</p>
            <PeriodPicker label="Time period" testid="select-chat-period" value={period} options={PERIODS} onChange={setPeriod} disabled={pending} />
          </div>
        </div>
        <p data-testid="text-chat-scope-hint" className="mt-3 text-xs text-muted-foreground">
          {scopeHint} Theme counts may overlap and are not distinct student totals. Themes under 5 contributions are never shown.
          {local && <span className="mt-1 block font-semibold text-accent">{mode === 'offline' ? 'Offline Demo' : 'Fallback mode'}: answers come from a bundled rule-based summary. Shared data is unavailable offline.</span>}
          {pending && <span className="mt-1 block">Source and period are locked while a reply is pending.</span>}
        </p>
      </header>

      <div data-testid="list-chat-messages" aria-live="polite" className="max-h-[min(52dvh,460px)] min-h-[180px] space-y-4 overflow-y-auto p-4 md:p-5">
        {msgs.length === 0 && !pending && !failed && (
          <div data-testid="empty-chat" className="grid place-items-center py-6 text-center">
            <MessagesSquare className="h-8 w-8 text-muted-foreground/60" />
            <p className="mt-3 font-display text-xl">Start with a question</p>
            <p className="mt-1 text-sm text-muted-foreground">If the selected snapshot has no theme above the threshold, the answer will say evidence is insufficient.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {STARTERS.map((s, i) => (
                <button key={s} type="button" data-testid={`button-starter-${i}`} onClick={() => void ask(s, msgs)}
                  className="rounded-full border border-border bg-background px-3 py-1.5 text-sm transition hover:border-accent hover:text-accent active:scale-95">{s}</button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => m.role === 'user' ? (
          <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} data-testid={`message-user-${i}`}
            className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">{m.content}</motion.div>
        ) : (
          <motion.article key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} data-testid={`message-assistant-${i}`} className="margin-rule rounded-xl border border-border bg-background/60 p-4 pl-5">
            {m.reply && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
                <span data-testid={`status-reply-mode-${i}`} className={cn('rounded-full px-2 py-0.5', m.reply.mode === 'live' ? 'bg-primary/10 text-primary' : 'bg-accent/15 text-accent')}>{m.reply.mode === 'live' ? 'Live AI' : 'Rule-based summary'}</span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">{m.reply.snapshot.scope === 'demo' ? 'Simulated sample' : 'Opt-in shared'}</span>
                <span data-testid={`text-reply-period-${i}`} className="rounded-full bg-secondary px-2 py-0.5 normal-case tracking-normal text-muted-foreground">{m.reply.snapshot.periodLabel}</span>
              </div>
            )}
            <MathMarkdown source={m.content} compact />
            {m.reply && (
              <footer data-testid={`text-reply-provenance-${i}`} className="mt-3 border-t border-dashed border-border pt-2 text-xs text-muted-foreground">
                <p className="flex items-start gap-1.5"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />{m.reply.snapshot.note}</p>
                <p className="mt-1 font-mono">
                  {m.reply.snapshot.scope === 'demo' ? 'Undated sample — no observed date range'
                    : m.reply.snapshot.start ? `${fmt(m.reply.snapshot.start)} to ${fmt(m.reply.snapshot.end)}` : `Up to ${fmt(m.reply.snapshot.end)}`}
                  {' | '}snapshot {fmt(m.reply.snapshot.generatedAt)}{' | '}threshold {m.reply.snapshot.threshold}{' | '}{m.reply.snapshot.themes.filter((t) => t.count >= m.reply!.snapshot.threshold).length} visible themes
                </p>
                {m.reply.snapshot.scope === 'demo' && <p className="mt-1">Undated demo sample: not actual weekly student data. Counts may overlap across themes.</p>}
                <div className="mt-3">
                  <InstructorPdfButton document={instructorReplyPdf(m.reply, msgs[i - 1]?.role === 'user' ? msgs[i - 1].content : '')}
                    testId={`button-download-instructor-pdf-${i}`} />
                </div>
              </footer>
            )}
          </motion.article>
        ))}
        {pending && (
          <div data-testid="status-chat-pending" className="flex items-center gap-1.5 rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
            Reading the theme snapshot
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
                className="rounded-full border border-border bg-card px-3 py-1 text-xs transition hover:border-accent hover:text-accent active:scale-95">{f}</button>
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="border-t border-border bg-background/50 p-3 md:p-4">
        <label htmlFor="instructor-chat-input" className="sr-only">Ask about question themes</label>
        <div className="flex items-end gap-2 rounded-lg border border-input bg-card p-2 focus-within:border-primary">
          <textarea id="instructor-chat-input" data-testid="input-instructor-chat" value={input} onChange={(e) => setInput(e.target.value.slice(0, MAX))} onKeyDown={onKey}
            rows={2} disabled={pending} placeholder="Ask which concepts need attention, or how to respond in class"
            className="min-h-[44px] flex-1 resize-none bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-60" />
          <button type="submit" data-testid="button-send-instructor-chat" aria-label="Send" disabled={pending || !input.trim()}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground transition active:scale-95 disabled:opacity-40">
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 text-right font-mono text-[10px] text-muted-foreground">{input.length}/{MAX}</p>
      </form>
    </section>
  );
}
