import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'wouter';
import { AnimatePresence, motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { useSendQuestion, useSetContribution, getGetInsightsQueryKey, type Turn } from '@workspace/api-client-react';
import { ArrowUp, BookMarked, Eye, Lock, RefreshCcw, ShieldAlert, Sparkles } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { MathMarkdown } from '@/components/math-markdown';
import { useAppState, errorText, type ChatMessage, type ReplySource } from '@/lib/app-state';
import { offlineGuidance, STARTERS, TAGS, TAG_LABEL } from '@/lib/offline-data';
import { useCourse } from '@/hooks/use-course';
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
        <p data-testid={`text-user-message-${m.id}`} className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-[0.95rem] text-primary-foreground shadow-md">{m.content}</p>
      </motion.div>
    );
  }
  const g = m.guidance;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: 'easeOut' }}
      className={cn('rounded-2xl rounded-tl-sm border bg-card p-5 shadow-sm', g?.safeFailure ? 'border-accent/50' : 'border-card-border')}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider">
        <span data-testid={`status-reply-source-${m.id}`} className={cn('rounded-full px-2 py-0.5', m.source === 'live' ? 'bg-primary/10 text-primary' : 'bg-accent/15 text-accent')}>{m.source ? SOURCE_LABEL[m.source] : ''}</span>
        {g?.safeFailure && <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-destructive"><ShieldAlert className="h-3 w-3" />Outside approved material</span>}
      </div>
      <div data-testid={`text-assistant-message-${m.id}`} className="font-display text-[1.05rem] leading-relaxed">
        <MathMarkdown source={m.content} compact className="prose-p:my-2 prose-p:text-[1.05rem] prose-p:leading-relaxed" />
      </div>
      {g && (g.citations.length > 0 || g.tags.length > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-border pt-3">
          {g.citations.map((c) => (
            <Link key={c} href={`/materials?s=${c}`} data-testid={`link-citation-${m.id}-${c}`}
              className="group inline-flex items-center gap-1 rounded-md border border-border bg-secondary/60 px-2 py-1 text-xs transition hover:-translate-y-0.5 hover:border-primary hover:text-primary">
              <BookMarked className="h-3 w-3" /><span className="font-mono text-accent">{c}</span> {sectionOf(c)}
            </Link>
          ))}
          {g.tags.map((t) => <span key={t} className="ml-auto rounded-full border border-border px-2 py-0.5 font-mono text-[11px] text-muted-foreground">{t}</span>)}
        </div>
      )}
    </motion.div>
  );
}

function ConsentPanel({ sessionTags }: { sessionTags: string[] }) {
  const { local, mode, simulated, setSimulated, onlineShared, setOnlineShared } = useAppState();
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const contrib = useSetContribution();
  const current = local ? simulated : onlineShared;
  const preview = useMemo(() => [...new Set([...(current.enabled ? current.tags : []), ...sessionTags])].filter((t) => (TAGS as readonly string[]).includes(t)).slice(0, 4), [current, sessionTags]);

  const save = (enabled: boolean, tags: string[]) => {
    setErr(null);
    if (local) {
      setSimulated({ enabled, tags: enabled ? tags : [] });
      setServerMsg(enabled ? 'Simulated in this browser only. Nothing was sent to a server.' : 'Simulated contribution deleted from this browser.');
      return;
    }
    contrib.mutate({ data: { enabled, tags: enabled ? tags : [] } }, {
      onSuccess: (s) => {
        setOnlineShared({ enabled: s.enabled, tags: s.tags });
        setServerMsg(s.message);
        qc.invalidateQueries({ queryKey: getGetInsightsQueryKey() });
      },
      onError: (e) => setErr(errorText(e)),
    });
  };
  const saveRef = useRef(save);
  saveRef.current = save;
  const key = preview.join(',');
  useEffect(() => {
    if (current.enabled && key !== current.tags.join(',') && preview.length > 0 && !contrib.isPending) saveRef.current(true, preview);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, current.enabled]);

  return (
    <section className="rounded-xl border border-card-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Lock className="h-4 w-4 text-primary" />
        <h2 className="font-display text-lg font-semibold">Help shape recitation</h2>
        {local && <span data-testid="badge-simulated" className="ml-auto rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent">Simulated</span>}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Off by default. Only these concept labels enter the instructor aggregate, never your words or identity. Online questions are separately sent to the AI service.</p>
      <div className="mt-4 rounded-lg border border-dashed border-border bg-background/60 p-3">
        <p className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"><Eye className="h-3 w-3" />Exact preview of what would be shared</p>
        <div data-testid="text-consent-preview" className="flex min-h-[28px] flex-wrap gap-1.5">
          {preview.length === 0 ? <span className="text-xs italic text-muted-foreground">No concept tags yet. Ask a question first.</span> :
            preview.map((t) => <span key={t} className="rounded-md bg-primary/10 px-2 py-1 font-mono text-xs text-primary">{t}</span>)}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">Not included: transcript, name, email, timestamps.</p>
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-3">
        <Checkbox data-testid="checkbox-consent" checked={current.enabled} disabled={contrib.isPending}
          onCheckedChange={(v) => save(v === true, preview)} className="mt-0.5" />
        <span className="text-sm">
          {local ? 'Simulate sharing these tags in this browser (never sent)' : 'Share these concept tags with the instructor aggregate'}
          <span className="block text-xs text-muted-foreground">Unchecking withdraws and deletes this browser's contribution.</span>
        </span>
      </label>
      <div aria-live="polite" className="mt-3 text-xs">
        {contrib.isPending && <p className="text-muted-foreground">Saving...</p>}
        {err && <p data-testid="text-consent-error" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-destructive">Could not save: {err}. Your saved setting is unchanged.</p>}
        {!err && serverMsg && <p data-testid="text-consent-status" className="text-[hsl(var(--sage))]">{serverMsg}</p>}
        {!err && !serverMsg && current.enabled && <p data-testid="text-consent-status" className="text-muted-foreground">Currently sharing: {current.tags.join(', ') || 'no tags'}{mode === 'online' && !local ? ' (last confirmed by server)' : ''}</p>}
      </div>
    </section>
  );
}

export default function WorkspacePage() {
  const { local, mode, messages, setMessages, enterFallback } = useAppState();
  const { course } = useCourse();
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const send = useSendQuestion();
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages.length, thinking]);

  const sectionOf = (id: string) => course.materials.find((m) => m.id === id)?.section ?? id;
  const sessionTags = useMemo(() => [...new Set(messages.flatMap((m) => (m.guidance && !m.guidance.safeFailure ? m.guidance.tags : [])))], [messages]);

  const ask = (text: string) => {
    const q = text.trim().slice(0, 3000);
    if (!q || thinking) return;
    const history: Turn[] = messages.slice(-20).map((m) => ({ role: m.role, content: m.content.slice(0, 3000) }));
    setMessages((ms) => [...ms, { id: uid(), role: 'user', content: q }]);
    setDraft('');
    setThinking(true);
    const localReply = (source: ReplySource) => {
      const g = offlineGuidance(q, history);
      setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: g.content, guidance: g, source }]);
      setThinking(false);
    };
    if (local) { setTimeout(() => localReply(mode === 'offline' ? 'offline' : 'local-fallback'), 550); return; }
    send.mutate({ data: { message: q, history } }, {
      onSuccess: (g) => { setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: g.content, guidance: g, source: g.mode === 'live' ? 'live' : 'server-fallback' }]); setThinking(false); },
      onError: (e) => { enterFallback(`guidance: ${errorText(e)}`); localReply('local-fallback'); },
    });
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <section className="flex min-h-[70dvh] flex-col">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs text-muted-foreground">{course.code} {course.title}</p>
            <h1 className="font-display text-3xl font-semibold text-primary md:text-4xl">Reasoning workspace</h1>
          </div>
          <button data-testid="button-new-conversation" onClick={() => { setMessages(() => []); setDraft(''); inputRef.current?.focus(); }} disabled={messages.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium transition hover:border-primary active:scale-95 disabled:opacity-40">
            <RefreshCcw className="h-3.5 w-3.5" />New conversation
          </button>
        </div>

        <div className="flex-1 space-y-4">
          {messages.length === 0 ? (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-card-border bg-card/80 p-6 md:p-10">
              <p className="text-[11px] uppercase tracking-[0.2em] text-accent">A private place to be unsure</p>
              <h2 className="mt-2 font-display text-3xl leading-tight md:text-[2.6rem]">Which part of the argument feels shaky?</h2>
              <p className="mt-3 max-w-xl text-muted-foreground">This guide asks questions grounded in Newstead's textbook, the Class 7–28 lecture slides, and the supplementary notes. It retrieves relevant pages and slides rather than sending everything to AI, and it will not hand you a finished proof.</p>
              <div className="mt-6 flex flex-wrap gap-2">
                {STARTERS.map((s, i) => (
                  <button key={s.label} data-testid={`button-starter-${i}`} onClick={() => ask(s.prompt)}
                    className={cn('rounded-full border px-3.5 py-2 text-sm transition hover:-translate-y-0.5 active:scale-95', i === STARTERS.length - 1 ? 'border-dashed border-accent/60 text-accent hover:bg-accent/10' : 'border-border bg-background hover:border-primary hover:text-primary')}>
                    {s.label}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">The dashed prompt shows how the guide declines requests outside approved material.</p>
            </motion.div>
          ) : (
            <AnimatePresence initial={false}>{messages.map((m) => <Message key={m.id} m={m} sectionOf={sectionOf} />)}</AnimatePresence>
          )}
          {thinking && <Thinking />}
          <div ref={endRef} />
        </div>

        <form onSubmit={(e) => { e.preventDefault(); ask(draft); }} className="sticky bottom-3 mt-6">
          <div className="flex items-end gap-2 rounded-2xl border border-input bg-card p-2 shadow-lg transition focus-within:border-primary">
            <textarea ref={inputRef} data-testid="input-question" value={draft} maxLength={3000} rows={2}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(draft); } }}
              placeholder={local ? 'Ask about base case, hypothesis, step, or structure (prewritten replies)' : 'Describe where your reasoning stalls...'}
              className="min-h-[52px] flex-1 resize-none bg-transparent px-3 py-2 text-[0.95rem] outline-none placeholder:text-muted-foreground/70" />
            <button type="submit" data-testid="button-send" disabled={!draft.trim() || thinking} aria-label="Send question"
              className="mb-1 mr-1 grid h-10 w-10 place-items-center rounded-xl bg-primary text-primary-foreground transition hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-40">
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 px-2 text-[11px] text-muted-foreground">Session-only. Not saved to this device. {local ? 'Replies are prewritten, not AI.' : 'Your session history is sent with each question so the guide can follow up.'}</p>
        </form>
      </section>

      <aside className="space-y-5 lg:sticky lg:top-40 lg:self-start">
        <ConsentPanel sessionTags={sessionTags} />
        <section className="rounded-xl border border-card-border bg-card/70 p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Sparkles className="h-4 w-4 text-accent" />Supplementary notes</h2>
          <ul className="mt-3 space-y-1">
            {course.materials.slice(0, 4).map((m) => (
              <li key={m.id}>
                <Link href={`/materials?s=${m.id}`} data-testid={`link-aside-section-${m.id}`} className="flex gap-2 rounded-md px-2 py-1.5 text-sm transition hover:bg-secondary hover:text-primary">
                  <span className="font-mono text-xs text-accent">{m.id}</span>{m.section}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/materials" className="mt-3 block text-sm font-semibold text-primary underline">Search the textbook and slide library</Link>
          <p className="mt-3 text-[11px] text-muted-foreground">Aggregate labels: {TAGS.map((t) => TAG_LABEL[t]).join(', ')}. Textbook and slide topics outside induction use the general proof-structure label.</p>
        </section>
      </aside>
    </div>
  );
}
