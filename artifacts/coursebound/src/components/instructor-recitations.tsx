import { useRef, useState } from 'react';
import { Link } from 'wouter';
import { motion } from 'framer-motion';
import {
  useGetTeachingTopics, getGetTeachingTopicsQueryKey, useCreateRecitation,
  type Plan, type InstructorScope, type InstructorPeriod, type InstructorSnapshot, type PlanInputTag, type Theme,
} from '@workspace/api-client-react';
import { normalizeDisplayMath, problemById } from '@workspace/course-content';
import { AlertTriangle, Clock, Download, EyeOff, FileDown, FileText, RefreshCcw, ShieldCheck, WifiOff, X } from 'lucide-react';
import { useAppState, errorText } from '@/lib/app-state';
import { offlineInsights, TAGS, THRESHOLD } from '@/lib/offline-data';
import { downloadElementPdf, planMarkdown } from '@/lib/teaching-exports';
import { saveTeachingDraft, type TeachingHistoryDraft, type TeachingHistoryRecord } from '@/lib/teaching-history';
import { useTeachingHistory } from '@/lib/use-teaching-history';
import { TeachingHistory, SaveNotice, type SaveState } from '@/components/teaching-history';
import { MathMarkdown, MathText } from '@/components/math-markdown';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const SCOPES: { v: InstructorScope; label: string }[] = [{ v: 'demo', label: 'Simulated sample' }, { v: 'shared', label: 'Shared concepts' }];
const PERIODS: { v: InstructorPeriod; label: string }[] = [{ v: 'this_week', label: 'This week (UTC)' }, { v: 'last_7_days', label: 'Last 7 days' }, { v: 'all_time', label: 'All available' }];
const PRESETS = [30, 50, 75, 90];
const fmt = (s: string) => { const d = new Date(s); return isNaN(d.getTime()) ? s : d.toLocaleString('en-US', { timeZone: 'UTC', timeZoneName: 'short' }); };

/** Link a source ID: textbook pages and problems resolve to /materials; anything else is shown verbatim. */
export function SourceRef({ id }: { id: string }) {
  const prob = problemById(id);
  if (prob) {
    const label = `Exercise ${prob.number}`;
    return <Link href={`/materials?collection=problems&unit=${encodeURIComponent(prob.unitId)}&section=${encodeURIComponent(prob.sectionId)}&problem=${encodeURIComponent(prob.id)}`} data-testid={`link-source-${id}`} className="font-semibold text-primary underline-offset-2 hover:underline">{label}</Link>;
  }
  const m = /^tb-p(\d+)$/.exec(id);
  return <Link href={`/materials?s=${encodeURIComponent(id)}`} data-testid={`link-source-${id}`} className="font-mono text-primary underline-offset-2 hover:underline">{m ? Number(m[1]) > 14 ? `Book p. ${Number(m[1]) - 14} (PDF ${m[1]})` : `PDF p. ${m[1]}` : id}</Link>;
}

export function Seg<T extends string>({ label, value, opts, on, tid, disabled }: { label: string; value: T; opts: { v: T; label: string }[]; on: (v: T) => void; tid: string; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} data-testid={tid} className="flex flex-wrap gap-1 rounded-lg border border-border bg-background/70 p-1">
      {opts.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={value === o.v} disabled={disabled} data-testid={`${tid}-${o.v}`} onClick={() => on(o.v)}
          className={cn('rounded-md px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50', value === o.v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>{o.label}</button>
      ))}
    </div>
  );
}

const planDraft = (p: Plan): TeachingHistoryDraft => ({ kind: 'recitation', payload: p, title: p.title, summary: `${p.totalMinutes} minutes | ${p.steps.length} agenda steps | Topic: ${p.topic}` });

type Result = { plan: Plan; scope: InstructorScope; period: InstructorPeriod; tag?: string; at: string };

export function InstructorRecitations({ active }: { active: boolean }) {
  const { local, mode, simulated } = useAppState();
  const [scope, setScope] = useState<InstructorScope>('demo');
  const [period, setPeriod] = useState<InstructorPeriod>('this_week');
  const q = useGetTeachingTopics({ scope, period }, { query: { queryKey: getGetTeachingTopicsQueryKey({ scope, period }), enabled: active && !local, retry: 1, refetchOnWindowFocus: false } });
  const create = useCreateRecitation();

  const [tag, setTag] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const [info, setInfo] = useState('');
  const [durMode, setDurMode] = useState<number | 'custom'>(50);
  const [custom, setCustom] = useState('50');
  const [result, setResult] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const req = useRef(0);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const history = useTeachingHistory('recitation');
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>(null);
  const persist = async (p: Plan, id = req.current) => {
    setSave({ status: 'saving' });
    try { const rec = await saveTeachingDraft(planDraft(p)); if (id === req.current) { setHistoryId(rec.id); setSave({ status: 'saved' }); } history.refresh(); }
    catch (e) { if (id === req.current) setSave({ status: 'failed', error: errorText(e) }); }
  };
  const open = (rec: TeachingHistoryRecord) => {
    if (rec.kind !== 'recitation') return;
    req.current++; setPending(false); setErr(null);
    const p = rec.payload;
    setResult({ plan: p, scope: p.snapshot?.scope ?? scope, period: p.snapshot?.period ?? period, at: rec.createdAt });
    setHistoryId(rec.id); setSave(null);
    setFb({ ok: true, text: 'Opened saved plan. No new request was made.' });
  };

  // Local snapshot: only the demo scope has a labelled simulated sample. Shared data is never fabricated.
  const localDemo = local && scope === 'demo' ? offlineInsights(simulated.enabled ? simulated.tags : []) : null;
  const snap: Pick<InstructorSnapshot, 'threshold' | 'note' | 'themes'> | undefined = local ? (localDemo ?? undefined) : q.data;
  const threshold = snap?.threshold ?? THRESHOLD;
  const themes: Theme[] = (snap?.themes ?? []).filter((t) => t.count >= threshold).sort((a, b) => b.count - a.count);
  const selected = themes.find((t) => t.tag === tag) ?? null;

  const duration = durMode === 'custom' ? Number(custom) : durMode;
  const durValid = Number.isInteger(duration) && duration >= 10 && duration <= 180;
  const topicTrim = topic.trim();
  const effectiveTopic = topicTrim || selected?.title || '';
  const topicValid = effectiveTopic.length >= 3 && effectiveTopic.length <= 240;
  const canGenerate = !local && !pending && durValid && topicValid && info.length <= 5000;

  const changeFilter = (fn: () => void) => { fn(); setTag(null); };
  const pick = (t: Theme) => {
    setTag(tag === t.tag ? null : t.tag);
    setTopic(t.title);
    setFb(null);
  };

  const generate = async () => {
    if (!canGenerate) return;
    const id = ++req.current; setPending(true); setErr(null); setFb(null);
    const validTag = selected && (TAGS as readonly string[]).includes(selected.tag) ? (selected.tag as PlanInputTag) : undefined;
    try {
      const plan = await create.mutateAsync({ data: { topic: effectiveTopic, durationMinutes: duration, scope, period, ...(info.trim() ? { information: info.trim() } : {}), ...(validTag ? { tag: validTag } : {}) } });
      if (id === req.current) { setResult({ plan, scope, period, tag: validTag, at: new Date().toISOString() }); setHistoryId(null); void persist(plan, id); }
    } catch (e) { if (id === req.current) setErr(errorText(e)); }
    finally { if (id === req.current) setPending(false); }
  };
  const cancel = () => { req.current++; setPending(false); setFb({ ok: true, text: 'Request abandoned. The previous draft is kept.' }); };

  const slug = (result?.plan.topic ?? 'plan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'plan';
  const max = Math.max(1, ...themes.map((t) => t.count));
  const downloadPdf = async () => {
    const el = paperRef.current; if (!el || !result || pdfBusy || save?.status === 'saving') return;
    const rid = req.current;
    setPdfBusy(true); setFb({ ok: true, text: 'Preparing PDF...' });
    try {
      const rc = await downloadElementPdf(el, `recitation-${slug}-${result.plan.totalMinutes}min.pdf`, { draft: planDraft(result.plan), historyId });
      history.refresh();
      if (rid !== req.current) return;
      if (rc.historyId) setHistoryId(rc.historyId);
      if (rc.saved) setSave({ status: 'saved' });
      setFb(rc.saved ? { ok: true, text: 'PDF download started and saved to this browser.' } : { ok: false, text: `PDF download started, but it was not saved to browser history. ${rc.warning ?? ''}` });
    }
    catch (e) { if (rid === req.current) setFb({ ok: false, text: `PDF export failed: ${errorText(e)}` }); }
    finally { setPdfBusy(false); }
  };

  const plan = result?.plan;
  const stepSum = plan ? plan.steps.reduce((a, s) => a + s.minutes, 0) : 0;
  let clock = 0;
  const downloadMd = () => {
    if (!result) return;
    try {
      const url = URL.createObjectURL(new Blob([planMarkdown(result.plan)], { type: 'text/markdown' }));
      const a = document.createElement('a'); a.href = url; a.download = `recitation-${slug}-${result.plan.totalMinutes}min.md`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setFb({ ok: true, text: 'Markdown download started.' });
    } catch (e) { setFb({ ok: false, text: `Markdown export failed: ${errorText(e)}` }); }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-card-border bg-card shadow-md">
        <header className="paper-grid flex flex-wrap items-end gap-3 border-b border-border p-4 md:p-5">
          <div className="mr-auto">
            <h2 className="font-display text-xl font-semibold text-primary md:text-2xl">Recitation planner</h2>
            <p className="text-xs text-muted-foreground">Detailed, source-grounded teaching materials. Drafts for your review; nothing is published.</p>
          </div>
          <Seg label="Data source" value={scope} opts={SCOPES} on={(v) => changeFilter(() => setScope(v))} tid="select-recitation-source" disabled={pending} />
          <Seg label="Time period" value={period} opts={PERIODS} on={(v) => changeFilter(() => setPeriod(v))} tid="select-recitation-period" disabled={pending} />
        </header>

        {local && (
          <div role="status" data-testid="status-recitation-offline" className="flex items-start gap-2 border-b border-border bg-accent/[0.07] px-4 py-3 text-sm md:px-5">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>{mode === 'offline' ? 'Offline Demo is on.' : 'The app is in fallback mode.'} New recitation materials require the server. Reconnect to generate; no bundled template is substituted.{scope === 'demo' ? ' Recommendations below are the labelled simulated sample.' : ' Shared concept recommendations are unavailable until you reconnect.'}</span>
          </div>
        )}

        <div className="grid gap-6 p-4 md:p-5 lg:grid-cols-[1fr_1.15fr]">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Released recommendations <span className="normal-case tracking-normal text-muted-foreground">optional</span></h3>
              {!local && <button type="button" data-testid="button-refresh-topics" onClick={() => void q.refetch()} disabled={q.isFetching} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-semibold hover:border-primary disabled:opacity-60"><RefreshCcw className={cn('h-3 w-3', q.isFetching && 'animate-spin')} />Refresh</button>}
            </div>
            <p className="text-xs text-muted-foreground">{scope === 'demo' ? 'Simulated sample: undated demo data, not actual student activity.' : 'Shared concept tags, deduplicated per browser. Not verified distinct students.'} Shown only at {threshold}+ contributions.</p>
            {!local && q.isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
              : !local && q.isError ? (
                <div role="alert" data-testid="error-topics" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                  <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" />Could not load recommendations</p>
                  <p className="mt-1 text-xs text-muted-foreground">{errorText(q.error)} You can still type a topic.</p>
                  <button type="button" data-testid="button-retry-topics" onClick={() => void q.refetch()} className="mt-2 rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Retry</button>
                </div>
              ) : themes.length === 0 ? (
                <div data-testid="empty-topics" className="flex items-start gap-2 rounded-lg border border-dashed border-border bg-background/60 p-4 text-sm text-muted-foreground">
                  <EyeOff className="mt-0.5 h-4 w-4 shrink-0" />No theme reached the privacy threshold for this source and period. Type your own course topic instead.
                </div>
              ) : (
                <div className="space-y-2">
                  {themes.map((t, i) => (
                    <motion.button key={t.tag} type="button" aria-pressed={tag === t.tag} data-testid={`card-topic-${t.tag}`} onClick={() => pick(t)} disabled={pending}
                      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                      className={cn('w-full rounded-lg border bg-background/60 p-3 text-left transition hover:border-primary disabled:opacity-60', tag === t.tag ? 'margin-rule border-primary bg-primary/[0.04]' : 'border-border')}>
                      <div className="flex items-baseline justify-between gap-2"><span className="font-display text-base font-semibold">{t.title}</span><span className="font-mono text-sm font-semibold text-primary">{t.count}</span></div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full origin-left rounded-full bg-primary transition-transform" style={{ transform: `scaleX(${t.count / max})` }} /></div>
                    </motion.button>
                  ))}
                  {snap?.note && <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground"><ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />{snap.note}</p>}
                </div>
              )}
          </div>

          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void generate(); }}>
            <div>
              <label htmlFor="rec-topic" className="text-sm font-semibold">Course topic</label>
              {selected && <p data-testid="text-selected-topic" className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">Recommendation: {selected.title}<button type="button" aria-label="Clear recommendation" data-testid="button-clear-topic" onClick={() => setTag(null)}><X className="h-3 w-3" /></button></p>}
              <input id="rec-topic" data-testid="input-recitation-topic" value={topic} onChange={(e) => { setTopic(e.target.value); setTag(null); }} maxLength={240} disabled={pending}
                placeholder={selected ? `Optional: refine "${selected.title}"` : 'e.g. Strong induction and the well-ordering principle'}
                className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
              <p className="mt-1 text-[11px] text-muted-foreground">Type a topic, pick a recommendation, or both. 3 to 240 characters.</p>
            </div>
            <div>
              <label htmlFor="rec-info" className="text-sm font-semibold">Teaching information <span className="font-normal text-muted-foreground">optional</span></label>
              <textarea id="rec-info" data-testid="input-recitation-info" value={info} onChange={(e) => setInfo(e.target.value)} maxLength={5000} rows={4} disabled={pending}
                placeholder="Prior coverage, common misconceptions, room constraints, which exercises to emphasize..."
                className="mt-1.5 w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
              <p className="flex justify-between gap-2 text-[11px] text-muted-foreground"><span>Do not include student names or private transcripts.</span><span className="font-mono">{info.length}/5000</span></p>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold">Duration</legend>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {PRESETS.map((m) => (
                  <button key={m} type="button" aria-pressed={durMode === m} data-testid={`button-duration-${m}`} disabled={pending} onClick={() => setDurMode(m)}
                    className={cn('rounded-md border px-2.5 py-1 text-xs font-semibold', durMode === m ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary')}>
                    {m} min{m === 50 && <span className="ml-1 opacity-75">recommended</span>}
                  </button>
                ))}
                <button type="button" aria-pressed={durMode === 'custom'} data-testid="button-duration-custom" disabled={pending} onClick={() => setDurMode('custom')}
                  className={cn('rounded-md border px-2.5 py-1 text-xs font-semibold', durMode === 'custom' ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-primary')}>Custom</button>
                {durMode === 'custom' && (
                  <input type="number" inputMode="numeric" min={10} max={180} step={1} aria-label="Custom duration in minutes" data-testid="input-duration-custom" value={custom} onChange={(e) => setCustom(e.target.value)} disabled={pending}
                    className={cn('w-20 rounded-md border bg-background px-2 py-1 text-sm font-mono', durValid ? 'border-input' : 'border-destructive')} />
                )}
              </div>
              {!durValid && <p className="mt-1 text-xs text-destructive">Enter a whole number of minutes from 10 to 180.</p>}
            </fieldset>
            <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-border pt-3">
              <button type="submit" data-testid="button-generate-recitation" disabled={!canGenerate}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-sm font-semibold text-accent-foreground transition active:scale-95 disabled:opacity-50">
                <FileText className="h-4 w-4" />{pending ? 'Generating materials' : result ? 'Generate new draft' : 'Generate materials'}
              </button>
              {pending && <button type="button" data-testid="button-cancel-recitation" onClick={cancel} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Stop waiting</button>}
              <span className="text-xs text-muted-foreground">{local ? 'Reconnect to generate.' : !topicValid ? 'Add a topic or pick a recommendation.' : `${duration} minutes on "${effectiveTopic.slice(0, 60)}"`}</span>
            </div>
          </form>
        </div>
      </section>

      <section aria-live="polite">
        {pending ? (
          <div data-testid="status-recitation-pending" className="space-y-3 rounded-xl border border-card-border bg-card p-6">
            <p className="text-sm text-muted-foreground">Drafting a {duration}-minute plan from course sources. This can take a little while.</p>
            <Skeleton className="h-8 w-2/3" /><Skeleton className="h-4 w-1/2" />{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}
          </div>
        ) : err ? (
          <div role="alert" data-testid="error-recitation" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" />Recitation request failed</p>
            <p className="mt-1 text-muted-foreground">{err} No template was substituted.{result && ' Your previous draft is still below.'}</p>
            <div className="mt-2 flex gap-2">
              <button type="button" data-testid="button-retry-recitation" onClick={() => void generate()} disabled={!canGenerate} className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">Retry</button>
              <button type="button" onClick={() => setErr(null)} className="rounded-md border border-border px-3 py-1.5 text-xs font-semibold">Dismiss</button>
            </div>
          </div>
        ) : null}

        {plan && result && !pending && (
          <motion.article key={result.at} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} data-testid="card-plan" className={cn('rounded-xl border border-card-border bg-card shadow-lg', err && 'mt-4')}>
            <div data-no-export className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
              <button type="button" data-testid="button-download-plan-pdf" onClick={() => void downloadPdf()} disabled={pdfBusy || save?.status === 'saving'} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"><FileDown className="h-4 w-4" />{pdfBusy ? 'Preparing PDF' : 'Download PDF'}</button>
              <button type="button" data-testid="button-download-plan" onClick={downloadMd} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold hover:border-primary"><Download className="h-4 w-4" />Download .md</button>
              {fb && <span role="status" className={cn('text-xs', fb.ok ? 'text-muted-foreground' : 'text-destructive')}>{fb.text}</span>}
            </div>
            {save && <div data-no-export className="border-b border-border px-5 py-2"><SaveNotice state={save} onRetry={() => void persist(result.plan)} tid="recitation" /></div>}
            <div ref={paperRef} className="bg-card p-5 md:p-7">
              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
                <span data-testid="status-plan" className="rounded-full bg-accent/15 px-2 py-0.5 text-accent">{plan.status} / teacher review draft, not published</span>
                <span className={cn('rounded-full px-2 py-0.5', plan.mode === 'live' ? 'bg-primary/10 text-primary' : 'bg-secondary text-muted-foreground')}>{plan.mode === 'live' ? 'Live AI' : 'Server template'}</span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">{result.scope === 'demo' ? 'Simulated sample' : 'Shared concepts'}</span>
              </div>
              <h2 data-testid="text-plan-title" className="mt-3 font-display text-2xl font-semibold text-primary md:text-3xl"><MathText source={plan.title} /></h2>
              <p className="mt-1 text-sm text-muted-foreground">Topic: <MathText source={plan.topic} /></p>
              <p className="mt-3 text-sm"><strong>Objective.</strong> <MathText source={plan.objective} /></p>

              <div className="mt-5 flex items-baseline justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Timed agenda</h3>
                <span data-testid="text-plan-duration" className="inline-flex items-center gap-1 font-mono text-sm font-semibold"><Clock className="h-3.5 w-3.5" />{plan.totalMinutes} minutes exactly</span>
              </div>
              <ol className="mt-2">
                {plan.steps.map((s, i) => {
                  const start = clock; clock += s.minutes;
                  return (
                    <li key={i} data-testid={`row-plan-step-${i}`} className="grid grid-cols-[72px_1fr] gap-3 border-t border-dashed border-border py-3">
                      <div className="font-mono"><span className="text-lg font-semibold text-accent">{s.minutes}</span><span className="text-xs text-muted-foreground"> min</span><span className="block text-[11px] text-muted-foreground">{start}-{clock}</span></div>
                      <div>
                        <p className="font-semibold"><MathText source={s.title} /></p>
                        <div className="mt-0.5 text-sm text-foreground/85"><MathMarkdown source={normalizeDisplayMath(s.activity)} compact /></div>
                        <p className="mt-1 text-xs text-muted-foreground">Source: <SourceRef id={s.sourceId} /></p>
                      </div>
                    </li>
                  );
                })}
              </ol>
              {stepSum !== plan.totalMinutes && <p className="text-xs text-destructive">Agenda steps sum to {stepSum} minutes; review before use.</p>}

              <h3 className="mt-6 border-t border-border pt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Detailed materials</h3>
              <div data-testid="text-plan-content" className="mt-2"><MathMarkdown source={normalizeDisplayMath(plan.content)} /></div>

              <footer data-testid="text-plan-provenance" className="mt-6 space-y-1.5 border-t border-dashed border-border pt-3 text-xs text-muted-foreground">
                <p><strong className="text-foreground">Sources:</strong> {plan.sourceIds.length ? plan.sourceIds.map((id, j) => <span key={id}>{j > 0 && ', '}<SourceRef id={id} /></span>) : 'none listed'}</p>
                <p className="flex items-start gap-1.5"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />{plan.provenance}</p>
                {plan.snapshot && <p className="font-mono">{plan.snapshot.periodLabel} | snapshot {fmt(plan.snapshot.generatedAt)} | threshold {plan.snapshot.threshold} | {plan.snapshot.themes.filter((t) => t.count >= plan.snapshot!.threshold).length} visible themes</p>}
                <p>Generated {fmt(result.at)}. Draft for instructor review only.</p>
              </footer>
            </div>
          </motion.article>
        )}

        {!plan && !pending && !err && (
          <div data-testid="empty-plan" className="grid min-h-[200px] place-items-center rounded-xl border border-dashed border-border bg-card/50 p-8 text-center">
            <div><FileText className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <p className="mt-3 font-display text-xl">No recitation drafted yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Choose a topic and duration. Full materials, agenda and sources appear here.</p></div>
          </div>
        )}
      </section>
      <TeachingHistory kind="recitation" history={history} currentId={historyId} onOpen={open} />
    </div>
  );
}
