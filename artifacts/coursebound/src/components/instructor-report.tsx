import { useEffect, useRef, useState } from 'react';
import { useSendInstructorMessage, type InstructorReply, type InstructorScope, type InstructorPeriod } from '@workspace/api-client-react';
import { AlertTriangle, ChevronDown, ClipboardCopy, Download, FileBarChart, ShieldCheck } from 'lucide-react';
import { useAppState, errorText } from '@/lib/app-state';
import { instructorDemoReply } from '@/lib/instructor-demo';
import { MathMarkdown } from '@/components/math-markdown';
import { InstructorRecitations } from '@/components/instructor-recitations';
import { InstructorPdfButton } from '@/components/instructor-pdf-button';
import { instructorReplyPdf } from '@/lib/instructor-pdf-document';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const REQUEST = 'Generate a weekly report of the released question themes for this scope and period, with teaching priorities and the limits of the evidence.';
const SCOPES: { v: InstructorScope; label: string }[] = [{ v: 'demo', label: 'Simulated sample' }, { v: 'shared', label: 'Opt-in shared' }];
const PERIODS: { v: InstructorPeriod; label: string }[] = [{ v: 'this_week', label: 'This week (UTC)' }, { v: 'last_7_days', label: 'Last 7 days' }, { v: 'all_time', label: 'All available' }];
const fmt = (s: string) => { const d = new Date(s); return isNaN(d.getTime()) ? s : d.toLocaleString('en-US', { timeZone: 'UTC', timeZoneName: 'short' }); };

export function InstructorReport({ active = true }: { active?: boolean }) {
  const { local, simulated } = useAppState();
  const send = useSendInstructorMessage();
  const [scope, setScope] = useState<InstructorScope>('demo');
  const [period, setPeriod] = useState<InstructorPeriod>('this_week');
  const [report, setReport] = useState<InstructorReply | null>(null);
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const [recOpen, setRecOpen] = useState(false);
  const [recMounted, setRecMounted] = useState(false);
  const req = useRef(0);
  useEffect(() => {
    req.current++;
    setPending(false);
    setReport(null);
    setErr(null);
    setFb(null);
  }, [local, scope, period]);

  const generate = async () => {
    const id = ++req.current; setPending(true); setErr(null); setFb(null);
    try {
      const r = local ? instructorDemoReply(REQUEST, scope, period, simulated.enabled ? simulated.tags : [])
        : await send.mutateAsync({ data: { message: REQUEST, history: [], scope, period } });
      if (id === req.current) setReport(r);
    } catch (e) { if (id === req.current) setErr(errorText(e)); }
    finally { if (id === req.current) setPending(false); }
  };

  const s = report?.snapshot;
  const visible = s ? s.themes.filter((t) => t.count >= s.threshold).length : 0;
  const range = s ? (s.scope === 'demo' ? 'Undated sample, no observed date range' : s.start ? `${fmt(s.start)} to ${fmt(s.end)}` : `Up to ${fmt(s.end)}`) : '';
  const md = report && s ? `${report.content}\n\n---\nSource: ${s.scope === 'demo' ? 'Simulated sample (not actual weekly student data)' : 'Opt-in shared'} | ${s.periodLabel} | ${range} | snapshot ${fmt(s.generatedAt)} | threshold ${s.threshold} | ${visible} visible themes | ${report.mode === 'live' ? 'Live AI' : 'Rule-based summary'}\n${s.note}\n` : '';

  const copy = async () => { try { await navigator.clipboard.writeText(md); setFb({ ok: true, text: 'Copied as markdown.' }); } catch { setFb({ ok: false, text: 'Copy failed: the browser blocked clipboard access. Use Download instead.' }); } };
  const download = () => {
    try {
      const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
      const a = document.createElement('a'); a.href = url; a.download = `theme-report-${s?.scope}-${s?.period}.md`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); setFb({ ok: true, text: 'Download started.' });
    } catch (e) { setFb({ ok: false, text: `Download failed: ${errorText(e)}` }); }
  };

  const seg = (label: string, value: string, opts: { v: string; label: string }[], on: (v: string) => void, tid: string) => (
    <div role="radiogroup" aria-label={label} data-testid={tid} className="flex flex-wrap gap-1 rounded-lg border border-border bg-background/70 p-1">
      {opts.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={value === o.v} disabled={pending} data-testid={`${tid}-${o.v}`} onClick={() => on(o.v)}
          className={cn('rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-50', value === o.v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>{o.label}</button>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-card-border bg-card shadow-md">
        <header className="paper-grid flex flex-wrap items-end gap-3 border-b border-border p-4 md:p-5">
          <div className="mr-auto">
            <h2 className="font-display text-xl font-semibold text-primary md:text-2xl">Weekly theme report</h2>
            <p className="text-xs text-muted-foreground">Generated only when you press the button. Themes under the privacy threshold are never shown.</p>
          </div>
          {seg('Data source', scope, SCOPES, (v) => setScope(v as InstructorScope), 'select-report-source')}
          {seg('Time period', period, PERIODS, (v) => setPeriod(v as InstructorPeriod), 'select-report-period')}
          <button type="button" data-testid="button-generate-report" onClick={() => void generate()} disabled={pending} className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground active:scale-95 disabled:opacity-50">
            <FileBarChart className="h-4 w-4" />{pending ? 'Generating' : report ? 'Regenerate' : 'Generate report'}
          </button>
        </header>
        <div className="p-4 md:p-5">
          {scope === 'demo' && <p className="mb-3 text-xs text-muted-foreground">Simulated sample is undated demo data, not actual weekly student activity. Period is illustrative.</p>}
          {scope === 'shared' && <p className="mb-3 text-xs text-muted-foreground">Opt-in shared data may have no releasable themes for this period.{local && ' Unavailable in offline or fallback mode.'}</p>}
          {pending ? <div className="space-y-2"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-24" /></div>
            : err ? (
              <div role="alert" data-testid="error-report" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" />Report request failed</p>
                <p className="mt-1 text-muted-foreground">{err}</p>
                <button type="button" data-testid="button-retry-report" onClick={() => void generate()} className="mt-2 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Retry</button>
              </div>
            ) : report && s ? (
              <article data-testid="card-report" className="margin-rule max-h-[60dvh] overflow-y-auto rounded-lg border border-border bg-background/60 p-4 pl-5">
                <div className="mb-2 flex flex-wrap gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
                  <span className={cn('rounded-full px-2 py-0.5', report.mode === 'live' ? 'bg-primary/10 text-primary' : 'bg-accent/15 text-accent')}>{report.mode === 'live' ? 'Live AI' : 'Rule-based summary'}</span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">{s.scope === 'demo' ? 'Simulated sample' : 'Opt-in shared'}</span>
                  <span className="rounded-full bg-secondary px-2 py-0.5 normal-case tracking-normal text-muted-foreground">{s.periodLabel}</span>
                </div>
                <MathMarkdown source={report.content} compact />
                <footer data-testid="text-report-provenance" className="mt-3 border-t border-dashed border-border pt-2 text-xs text-muted-foreground">
                  <p className="flex items-start gap-1.5"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />{s.note}</p>
                  <p className="mt-1 font-mono">{range} | snapshot {fmt(s.generatedAt)} | threshold {s.threshold} | {visible} visible themes</p>
                  {s.scope === 'shared' && visible === 0 && <p className="mt-1">No theme reached the threshold: nothing is releasable for this period.</p>}
                </footer>
              </article>
            ) : <p data-testid="empty-report" className="py-6 text-center text-sm text-muted-foreground">No report yet. Choose a source and period, then generate.</p>}
          {report && !pending && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" data-testid="button-copy-report" onClick={() => void copy()} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold hover:border-primary"><ClipboardCopy className="h-4 w-4" />Copy</button>
              <InstructorPdfButton document={instructorReplyPdf(report, 'weekly report')} testId="button-download-report-pdf" />
              <button type="button" data-testid="button-download-report" onClick={download} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold hover:border-primary"><Download className="h-4 w-4" />Download .md</button>
              {fb && <span role="status" className={cn('text-xs', fb.ok ? 'text-muted-foreground' : 'text-destructive')}>{fb.text}</span>}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-card-border bg-card/70">
        <button type="button" aria-expanded={recOpen} aria-controls="recitation-panel" data-testid="button-toggle-recitations" onClick={() => { setRecOpen((o) => !o); setRecMounted(true); }}
          className="flex w-full items-center justify-between gap-3 p-4 text-left">
          <span><span className="block font-display text-lg font-semibold">Recitation drafts <span className="text-xs font-normal text-muted-foreground">optional</span></span>
            <span className="text-xs text-muted-foreground">Draft a 10-minute plan from a released theme. Nothing is published.</span></span>
          <ChevronDown className={cn('h-4 w-4 transition-transform', recOpen && 'rotate-180')} />
        </button>
        {recMounted && <div id="recitation-panel" hidden={!recOpen} className="border-t border-border p-4"><InstructorRecitations active={active && recOpen} /></div>}
      </section>
    </div>
  );
}
