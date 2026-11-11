import { useEffect, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, FileDown, History, HardDrive, RotateCcw, ShieldAlert } from 'lucide-react';
import { TEACHING_HISTORY_LIMIT, TEACHING_HISTORY_PAGE_SIZE, type TeachingFileFormat, type TeachingHistoryKind, type TeachingHistoryRecord } from '@/lib/teaching-history-types';
import { downloadSavedTeachingFile } from '@/lib/teaching-exports';
import { errorText } from '@/lib/app-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export type HistoryState = { records: TeachingHistoryRecord[]; loading: boolean; error: string | null; refresh: () => void };
export type SaveState = { status: 'saving' | 'saved' | 'failed'; error?: string } | null;

const NOUN: Record<TeachingHistoryKind, string> = { report: 'reports', recitation: 'recitation plans', quiz: 'quizzes' };
const FORMATS: { f: TeachingFileFormat; label: string }[] = [{ f: 'pdf', label: 'PDF' }, { f: 'docx', label: 'Word' }];
const when = (s: string) => { const d = new Date(s); return isNaN(d.getTime()) ? s : d.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'medium' }); };
const size = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`);

/** Inline status for the immediate browser save after each generation. Retry never calls the AI again. */
export function SaveNotice({ state, onRetry, tid }: { state: SaveState; onRetry: () => void; tid: string }) {
  if (!state) return null;
  if (state.status === 'failed') return (
    <div role="alert" data-testid={`error-save-${tid}`} className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" />
      <span className="text-destructive"><strong>Not saved to this browser's history.</strong> {state.error} The draft below is still usable.</span>
      <button type="button" data-testid={`button-retry-save-${tid}`} onClick={onRetry} className="ml-auto rounded-md bg-primary px-2.5 py-1 font-semibold text-primary-foreground">Retry save</button>
    </div>
  );
  return (
    <p role="status" data-testid={`status-save-${tid}`} className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <HardDrive className="h-3.5 w-3.5" />{state.status === 'saving' ? 'Saving to this browser...' : 'Saved to this browser\'s history.'}
    </p>
  );
}

export function TeachingHistory({ kind, history, currentId, onOpen, note }: { kind: TeachingHistoryKind; history: HistoryState; currentId: string | null; onOpen: (r: TeachingHistoryRecord) => void; note?: string }) {
  const { records, loading, error, refresh } = history;
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [fb, setFb] = useState<{ id: string; ok: boolean; text: string } | null>(null);
  const pages = Math.max(1, Math.ceil(records.length / TEACHING_HISTORY_PAGE_SIZE));
  const newestId = records[0]?.id;
  useEffect(() => { setPage(0); }, [newestId]);
  useEffect(() => { if (page > pages - 1) setPage(pages - 1); }, [page, pages]);
  const rows = records.slice(page * TEACHING_HISTORY_PAGE_SIZE, (page + 1) * TEACHING_HISTORY_PAGE_SIZE);

  const dl = async (r: TeachingHistoryRecord, f: TeachingFileFormat) => {
    const key = `${r.id}:${f}`; if (busy) return;
    setBusy(key); setFb(null);
    try { await downloadSavedTeachingFile(r.id, f); setFb({ id: r.id, ok: true, text: `Saved ${f === 'pdf' ? 'PDF' : 'Word'} file download started.` }); }
    catch (e) { setFb({ id: r.id, ok: false, text: `Could not retrieve the saved file: ${errorText(e)}` }); }
    finally { setBusy(null); }
  };

  return (
    <section aria-labelledby={`history-${kind}-title`} data-testid={`section-history-${kind}`} className="rounded-xl border border-card-border bg-card shadow-sm">
      <header className="flex flex-wrap items-baseline gap-2 border-b border-border px-4 py-3 md:px-5">
        <h3 id={`history-${kind}-title`} className="flex items-center gap-1.5 font-display text-lg font-semibold text-primary"><History className="h-4 w-4" />Saved in this browser</h3>
        <span data-testid={`text-history-count-${kind}`} className="font-mono text-xs text-muted-foreground">{records.length}/{TEACHING_HISTORY_LIMIT}</span>
      </header>
      <p data-testid={`text-history-notice-${kind}`} className="flex items-start gap-1.5 border-b border-dashed border-border bg-accent/[0.05] px-4 py-2 text-[11px] leading-relaxed text-muted-foreground md:px-5">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
        <span>Stored only for this site in this browser profile, not your account. Clearing site data, browser storage cleanup, private browsing, or switching browser or device can remove these records, so keep downloaded backups. Anyone using this browser profile can open them. Only the latest {TEACHING_HISTORY_LIMIT} {NOUN[kind]} are kept; older entries are removed automatically.{note ? ` ${note}` : ''}</span>
      </p>
      <div className="p-3 md:p-4">
        {loading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
          : error ? (
            <div role="alert" data-testid={`error-history-${kind}`} className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" />Could not read browser history</p>
              <p className="mt-1 text-xs text-muted-foreground">{error}</p>
              <button type="button" data-testid={`button-retry-history-${kind}`} onClick={refresh} className="mt-2 inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"><RotateCcw className="h-3 w-3" />Retry</button>
            </div>
          ) : records.length === 0 ? (
            <p data-testid={`empty-history-${kind}`} className="rounded-lg border border-dashed border-border bg-background/60 p-4 text-center text-sm text-muted-foreground">Nothing saved yet. Each successful generation is kept here automatically.</p>
          ) : (
            <>
              <ul className="space-y-2">
                {rows.map((r) => {
                  const cur = r.id === currentId;
                  return (
                    <li key={r.id} data-testid={`row-history-${r.id}`} className={cn('rounded-lg border bg-background/60 p-3', cur ? 'margin-rule border-primary/60' : 'border-border')}>
                      <div className="flex flex-wrap items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{r.title}</p>
                          <p className="font-mono text-[11px] text-muted-foreground"><time dateTime={r.createdAt}>{when(r.createdAt)}</time>{cur && <span className="ml-2 font-sans font-semibold text-primary">Open now</span>}</p>
                          <p className="mt-1 line-clamp-2 text-xs text-foreground/80">{r.summary}</p>
                        </div>
                        <button type="button" data-testid={`button-open-history-${r.id}`} onClick={() => onOpen(r)} aria-label={`Open original: ${r.title}`} className="rounded-md border border-border bg-card px-2.5 py-1 text-xs font-semibold hover:border-primary">Open original</button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {FORMATS.map(({ f, label }) => {
                          const file = r.files[f];
                          if (!file) return kind === 'quiz' || f === 'pdf' ? <span key={f} className="text-[11px] text-muted-foreground">{label}: open draft to export</span> : null;
                          return (
                            <button key={f} type="button" data-testid={`button-download-history-${f}-${r.id}`} disabled={!!busy} onClick={() => void dl(r, f)}
                              aria-label={`Download saved ${label} file ${file.filename}`} title={file.filename}
                              className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/15 disabled:opacity-60">
                              <FileDown className="h-3 w-3" />{busy === `${r.id}:${f}` ? 'Retrieving' : `Saved ${label}`}<span className="font-mono font-normal opacity-75">{size(file.size)}</span>
                            </button>
                          );
                        })}
                      </div>
                      {fb?.id === r.id && <p role="status" className={cn('mt-1 text-[11px]', fb.ok ? 'text-muted-foreground' : 'text-destructive')}>{fb.text}</p>}
                    </li>
                  );
                })}
              </ul>
              {pages > 1 && (
                <nav aria-label={`Saved ${NOUN[kind]} pages`} className="mt-3 flex items-center justify-between gap-2 text-xs">
                  <button type="button" data-testid={`button-history-prev-${kind}`} onClick={() => setPage((p) => p - 1)} disabled={page === 0} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 font-semibold disabled:opacity-40"><ChevronLeft className="h-3 w-3" />Newer</button>
                  <span aria-live="polite" className="font-mono text-muted-foreground">Page {page + 1} of {pages}</span>
                  <button type="button" data-testid={`button-history-next-${kind}`} onClick={() => setPage((p) => p + 1)} disabled={page >= pages - 1} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 font-semibold disabled:opacity-40">Older<ChevronRight className="h-3 w-3" /></button>
                </nav>
              )}
            </>
          )}
      </div>
    </section>
  );
}
