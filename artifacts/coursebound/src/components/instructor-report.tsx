import { useEffect, useRef, useState } from 'react';
import { saveTeachingDraft, saveTeachingFile, type TeachingHistoryDraft, type TeachingHistoryRecord } from '@/lib/teaching-history';
import { useTeachingHistory } from '@/lib/use-teaching-history';
import { TeachingHistory, SaveNotice, type SaveState } from '@/components/teaching-history';
import { useSendInstructorMessage, type InstructorReply, type InstructorScope, type InstructorPeriod } from '@workspace/api-client-react';
import { AlertTriangle, ChevronDown, ClipboardCopy, Download, FileBarChart, FileDown, SlidersHorizontal } from 'lucide-react';
import { SnapshotProvenance, provenanceText, sourceLabel } from '@/components/chat-evidence';
import { useAppState, errorText } from '@/lib/app-state';
import { instructorDemoReply } from '@/lib/instructor-demo';
import { MathMarkdown } from '@/components/math-markdown';
import { instructorReplyPdf } from '@/lib/instructor-pdf-document';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const DEMO_REQUEST = 'Generate a weekly report of the released question themes for this scope and period, with teaching priorities and the limits of the evidence.';
const SHARED_REQUEST = 'Write a comprehensive weekly report from the opted-in student conversations for this period. Group learning difficulties by underlying reasoning problem rather than fixed tags. Paraphrase the mathematical sticking points without quoting, reproducing or reconstructing any original message or personal detail. Explain potential misunderstandings cautiously, note where the AI guidance helped or fell short, and suggest teaching responses for class or recitation. State coverage honestly: counts are exchanges, not unique students, and missing data does not mean no confusion.';
const requestFor = (scope: InstructorScope, focus: string) => {
  const base = scope === 'shared' ? SHARED_REQUEST : DEMO_REQUEST;
  const f = focus.trim();
  return (f ? `${base} Focus especially on: ${f}` : base).slice(0, 3000);
};
const SCOPES: { v: InstructorScope; label: string }[] = [{ v: 'shared', label: 'Shared student conversations' }, { v: 'demo', label: 'Simulated sample' }];
const PERIODS: { v: InstructorPeriod; label: string }[] = [{ v: 'last_24_hours', label: 'Last 24 hours' }, { v: 'this_week', label: 'This week (UTC)' }, { v: 'last_7_days', label: 'Last 7 days' }, { v: 'all_time', label: 'All available' }];
const reportDraft = (r: InstructorReply): TeachingHistoryDraft => {
  const s = r.snapshot; const n = s.themes.filter((t) => t.count >= s.threshold).length; const e = s.chatEvidence;
  const detail = e ? `${e.exchangeCount} exchange${e.exchangeCount === 1 ? '' : 's'}, ${e.groups.length} group${e.groups.length === 1 ? '' : 's'}` : `${n} visible theme${n === 1 ? '' : 's'}`;
  return { kind: 'report', payload: r, title: `${e ? 'Shared-chat report' : 'Weekly theme report'}: ${s.periodLabel}`, summary: `${sourceLabel(s)} | ${detail} | ${r.mode === 'live' ? 'Live AI' : 'Rule-based summary'}` };
};

export function InstructorReport() {
  const { local, simulated } = useAppState();
  const send = useSendInstructorMessage();
  const [scope, setScope] = useState<InstructorScope>(() => (local ? 'demo' : 'shared'));
  const [focus, setFocus] = useState('');
  const [period, setPeriod] = useState<InstructorPeriod>('this_week');
  const [report, setReport] = useState<InstructorReply | null>(null);
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [showScope, setShowScope] = useState(false);
  const articleRef = useRef<HTMLElement | null>(null);
  const req = useRef(0);
  const history = useTeachingHistory('report');
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>(null);
  const restoreKey = useRef<string | null>(null);
  useEffect(() => { if (local) setScope('demo'); }, [local]);
  useEffect(() => {
    // A history restore that changed scope/period must not be wiped by this reset.
    const key = `${scope}|${period}`;
    if (restoreKey.current === key) { restoreKey.current = null; return; }
    restoreKey.current = null;
    req.current++;
    setHistoryId(null); setSave(null);
    setPending(false);
    setReport(null);
    setErr(null);
    setFb(null);
  }, [local, scope, period]);

  const generate = async () => {
    const id = ++req.current; setPending(true); setErr(null); setFb(null);
    try {
      const r = local ? instructorDemoReply(requestFor(scope, focus), scope, period, simulated.enabled ? simulated.tags : [])
        : await send.mutateAsync({ data: { message: requestFor(scope, focus), history: [], scope, period, ...(scope === 'shared' ? { useSharedChats: true } : {}) } });
      if (id === req.current) { setReport(r); setHistoryId(null); void persist(r, id); }
    } catch (e) { if (id === req.current) setErr(errorText(e)); }
    finally { if (id === req.current) setPending(false); }
  };

  const persist = async (r: InstructorReply, id = req.current) => {
    setSave({ status: 'saving' });
    try { const rec = await saveTeachingDraft(reportDraft(r)); if (id === req.current) { setHistoryId(rec.id); setSave({ status: 'saved' }); } history.refresh(); }
    catch (e) { if (id === req.current) setSave({ status: 'failed', error: errorText(e) }); }
  };
  const open = (rec: TeachingHistoryRecord) => {
    if (rec.kind !== 'report') return;
    const snap = rec.payload.snapshot;
    req.current++;
    if (snap.scope !== scope || snap.period !== period) restoreKey.current = `${snap.scope}|${snap.period}`;
    setScope(snap.scope); setPeriod(snap.period);
    setPending(false); setErr(null); setReport(rec.payload); setHistoryId(rec.id); setSave(null);
    setFb({ ok: true, text: `Opened saved report from ${new Date(rec.createdAt).toLocaleString('en-US')}. No new request was made.` });
  };

  const s = report?.snapshot;
  const md = report && s ? `${report.content}\n\n---\nSource: ${provenanceText(s)} | ${report.mode === 'live' ? 'Live AI' : 'Rule-based summary'}\n${s.note}\n` : '';

  const copy = async () => { try { await navigator.clipboard.writeText(md); setFb({ ok: true, text: 'Copied as markdown.' }); } catch { setFb({ ok: false, text: 'Copy failed: the browser blocked clipboard access. Use Download instead.' }); } };
  const download = () => {
    try {
      const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
      const a = document.createElement('a'); a.href = url; a.download = `theme-report-${s?.scope}-${s?.period}.md`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setFb({ ok: true, text: 'Download started.' });
    } catch (e) { setFb({ ok: false, text: `Download failed: ${errorText(e)}` }); }
  };

  const pdf = async () => {
    if (!report || pdfBusy) return;
    if (save?.status === 'saving') return;
    const rid = req.current;
    setPdfBusy(true); setFb({ ok: true, text: 'Preparing PDF...' });
    try {
      const document = instructorReplyPdf(report, 'weekly report');
      const { downloadInstructorPdf } = await import('@/lib/download-instructor-pdf');
      const blob = await downloadInstructorPdf(document);
      try {
        const record = await saveTeachingFile({ draft: reportDraft(report), historyId, format: 'pdf', filename: document.filename, blob });
        history.refresh();
        if (rid !== req.current) return;
        setHistoryId(record.id); setSave({ status: 'saved' });
        setFb({ ok: true, text: 'PDF downloaded and saved to this browser.' });
      } catch (e) {
        if (rid !== req.current) return;
        setSave({ status: 'failed', error: errorText(e) });
        setFb({ ok: false, text: 'PDF downloaded, but browser history could not be saved. Keep your downloaded copy.' });
      }
    }
    catch (e) { if (rid === req.current) setFb({ ok: false, text: `PDF export failed: ${errorText(e)}` }); }
    finally { setPdfBusy(false); }
  };

  const seg = (label: string, value: string, opts: { v: string; label: string }[], on: (v: string) => void, tid: string) => (
    <div role="radiogroup" aria-label={label} data-testid={tid} className="flex flex-wrap gap-1 rounded-lg border border-border bg-background/70 p-1">
      {opts.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={value === o.v} disabled={pending} data-testid={`${tid}-${o.v}`} onClick={() => on(o.v)}
          className={cn('min-h-9 rounded-md px-3 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50', value === o.v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>{o.label}</button>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-card-border bg-card shadow-sm">
        <header className="space-y-3 border-b border-border p-4 md:p-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <p data-testid="text-report-scope-summary" className="min-w-0 flex-1 text-muted-foreground">
              Report on <span className="font-medium text-foreground">{SCOPES.find((o) => o.v === scope)!.label}</span> from <span className="font-medium text-foreground">{PERIODS.find((o) => o.v === period)!.label}</span>
            </p>
            <button type="button" data-testid="button-toggle-report-scope" aria-expanded={showScope} aria-controls="report-scope-controls" onClick={() => setShowScope((v) => !v)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium text-primary transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <SlidersHorizontal className="h-4 w-4" />Change<ChevronDown className={cn('h-4 w-4 transition-transform duration-200', showScope && 'rotate-180')} />
            </button>
          </div>
          <div id="report-scope-controls" hidden={!showScope} className="space-y-3 rounded-lg bg-secondary/50 p-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div><p className="mb-1.5 text-sm font-medium">Data source</p>{seg('Data source', scope, SCOPES, (v) => setScope(v as InstructorScope), 'select-report-source')}</div>
              <div><p className="mb-1.5 text-sm font-medium">Time period</p>{seg('Time period', period, PERIODS, (v) => setPeriod(v as InstructorPeriod), 'select-report-period')}</div>
            </div>
            {scope === 'demo' && <p className="text-sm text-muted-foreground">Simulated sample is undated demo data, not actual weekly student activity. Period is illustrative.</p>}
            {scope === 'shared' && <p className="text-sm text-muted-foreground">Only conversations students explicitly shared are read. Counts are exchanges, not unique students; no shared data does not mean no confusion.</p>}
            <p className="text-sm text-muted-foreground">Changing either setting clears the report on screen. Saved reports stay in history below.</p>
          </div>
          {local && <p role="status" data-testid="text-report-local-mode" className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-sm font-medium text-accent">Offline or fallback mode: reports come from a bundled rule-based summary. Shared conversations are unavailable.</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <label className="block flex-1">
              <span className="mb-1.5 block text-sm font-medium">Focus <span className="font-normal text-muted-foreground">(optional)</span></span>
              <input data-testid="input-report-focus" value={focus} maxLength={300} disabled={pending} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. strong induction, or choosing the inductive hypothesis"
                className="min-h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-[15px] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-60" />
            </label>
            <button type="button" data-testid="button-generate-report" onClick={() => void generate()} disabled={pending} className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95 disabled:opacity-50">
              <FileBarChart className="h-4 w-4" />{pending ? 'Generating' : report ? 'Regenerate' : 'Generate report'}
            </button>
          </div>
        </header>
        <div className="p-4 md:p-5">
          {pending ? <div className="space-y-2"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-24" /></div>
            : err ? (
              <div role="alert" data-testid="error-report" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" />Report request failed</p>
                <p className="mt-1 text-muted-foreground">{err}</p>
                <button type="button" data-testid="button-retry-report" onClick={() => void generate()} className="mt-2 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Retry</button>
              </div>
            ) : report && s ? (
              <article ref={articleRef} data-testid="card-report" className="max-h-[60dvh] overflow-y-auto rounded-lg border border-border bg-background/60 p-4 md:p-5">
                <p className="mb-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                  <span className={cn('font-medium', report.mode === 'live' ? 'text-primary' : 'text-accent')}>{report.mode === 'live' ? 'Live AI' : 'Rule-based summary'}</span>
                  <span aria-hidden>·</span><span>{sourceLabel(s)}</span><span aria-hidden>·</span><span>{s.periodLabel}</span>
                </p>
                <MathMarkdown source={report.content} compact className="cb-body-copy" />
                <SnapshotProvenance snapshot={s} testId="text-report-provenance" />
              </article>
            ) : <p data-testid="empty-report" className="py-6 text-center text-sm text-muted-foreground">No report yet. Choose a source and period, then generate.</p>}
          {report && !pending && <div className="mt-3"><SaveNotice state={save} onRetry={() => void persist(report)} tid="report" /></div>}
          {report && !pending && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" data-testid="button-copy-report" onClick={() => void copy()} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold hover:border-primary"><ClipboardCopy className="h-4 w-4" />Copy</button>
              <button type="button" data-testid="button-download-report" onClick={download} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold hover:border-primary"><Download className="h-4 w-4" />Download .md</button>
              <button type="button" data-testid="button-download-report-pdf" onClick={() => void pdf()} disabled={pdfBusy || save?.status === 'saving'} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"><FileDown className="h-4 w-4" />{pdfBusy ? 'Preparing PDF' : 'Download PDF'}</button>
              {fb && <span role="status" className={cn('text-xs', fb.ok ? 'text-muted-foreground' : 'text-destructive')}>{fb.text}</span>}
            </div>
          )}
        </div>
      </section>
      <TeachingHistory kind="report" history={history} currentId={historyId} onOpen={open} />
    </div>
  );
}
