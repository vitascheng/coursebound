import { useState } from 'react';
import { Link } from 'wouter';
import type { CourseFileResource, CourseFileVersion } from '@workspace/api-client-react';
import { AlertTriangle, Download, ExternalLink, FileUp, History, Loader2, Pencil, RefreshCw, Send, Trash2, Triangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { activeVersion, formatBytes, isPdf, versionHref } from '@/lib/course-files';

export type IndexProgress = { running: boolean; formatted: number; total: number; error?: string };

export const STATUS: Record<string, { label: string; cls: string }> = {
  pending_upload: { label: 'Upload not finished', cls: 'bg-secondary text-muted-foreground' },
  uploaded: { label: 'Uploaded · needs indexing', cls: 'bg-chart-4/20 text-foreground' },
  indexing: { label: 'Indexing', cls: 'bg-chart-4/20 text-foreground' },
  needs_review: { label: 'Needs your review', cls: 'bg-accent/15 text-accent' },
  ready: { label: 'Ready to publish', cls: 'bg-[hsl(var(--sage))]/15 text-[hsl(var(--sage))]' },
  published: { label: 'Live for students', cls: 'bg-primary text-primary-foreground' },
  archived: { label: 'Archived', cls: 'bg-secondary text-muted-foreground' },
  failed: { label: 'Failed', cls: 'bg-destructive/10 text-destructive' },
};

const btn = 'inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-semibold hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40';

/** Versions that need the instructor or show current state stay visible; archived history folds away. */
const pinned = (v: CourseFileVersion, r: CourseFileResource) => v.id === r.activeVersionId || v.status !== 'archived';

export function ResourceRow({ r, storage, progress, error, forceHistory, editingId, onEdit, onUpload, onRename, onDelete, onIndex, onReview, onPublish }: {
  r: CourseFileResource; storage: boolean; progress: Record<string, IndexProgress>; error?: string; forceHistory?: boolean;
  onUpload: () => void; onRename: () => void; onDelete: () => void;
  onIndex: (v: CourseFileVersion) => void; onReview: (v: CourseFileVersion) => void; onPublish: (v: CourseFileVersion) => void;
  editingId?: string | null; onEdit: (v: CourseFileVersion) => void;
}) {
  const active = activeVersion(r);
  const draft = active && r.versions.find(v => v.editSourceVersionId === active.id && !v.publishedAt && ['needs_review', 'ready'].includes(v.status));
  const versions = [...r.versions].sort((a, b) => b.number - a.number);
  const shown = versions.filter((v) => pinned(v, r) || !!progress[v.id]?.error || !!progress[v.id]?.running);
  const history = versions.filter((v) => !shown.includes(v));
  const [open, setOpen] = useState(false);
  const historyOpen = open || !!forceHistory;
  const histId = `history-${r.id}`;
  return (
    <li data-testid={`row-resource-${r.id}`} className="px-4 py-3 md:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold [overflow-wrap:anywhere]">
            {r.title}
            {r.builtin && <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Built-in</span>}
            {active
              ? <span className="font-mono text-[10px] font-normal text-primary">v{active.number} live</span>
              : <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Not published</span>}
          </p>
          {r.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{r.description}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {active && <Link href={r.viewHref || active.viewHref} data-testid={`link-view-${r.id}`} className={btn}><ExternalLink className="h-3 w-3" />View</Link>}
          {active && !active.builtin && isPdf(active.contentType) && <button type="button" onClick={() => onEdit(active)} disabled={!!editingId} data-testid={`button-edit-content-${r.id}`} title="Edit the formatted pages in a draft; students keep the current version until you publish." className={cn(btn, 'border-primary/30 text-primary')}>
            {editingId === active.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Pencil className="h-3 w-3" />}{editingId === active.id ? 'Opening draft…' : draft ? 'Continue editing' : 'Edit content'}
          </button>}
          <button type="button" onClick={onUpload} disabled={!storage} data-testid={`button-replace-${r.id}`} className={btn}><FileUp className="h-3 w-3" />{r.kind === 'textbook' ? 'Replace textbook' : 'New version'}</button>
          <button type="button" onClick={onRename} data-testid={`button-rename-${r.id}`} className={btn}><Pencil className="h-3 w-3" />Edit details</button>
          <button type="button" onClick={onDelete} data-testid={`button-delete-${r.id}`} className={cn(btn, 'text-destructive hover:border-destructive')}><Trash2 className="h-3 w-3" />{r.builtin ? 'Hide' : 'Remove'}</button>
        </div>
      </div>
      {error && <p role="alert" className="mt-2 flex items-start gap-1.5 rounded-md bg-destructive/10 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{error}</p>}
      {shown.length > 0 && <ol className="mt-2 space-y-1">{shown.map((v) => <VersionRow key={v.id} v={v} pr={progress[v.id]} onIndex={onIndex} onReview={onReview} onPublish={onPublish} />)}</ol>}
      {history.length > 0 && (
        <div className="mt-1.5">
          <button type="button" aria-expanded={historyOpen} aria-controls={histId} disabled={!!forceHistory} onClick={() => setOpen((o) => !o)} data-testid={`button-history-${r.id}`}
            className="inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-[11px] font-semibold text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default">
            <Triangle aria-hidden className={cn('h-2 w-2 fill-current transition-transform', historyOpen ? 'rotate-180' : 'rotate-90')} />
            {history.length} archived version{history.length === 1 ? '' : 's'}{forceHistory ? ' · shown for search' : ''}
          </button>
          {historyOpen && <ol id={histId} className="mt-1 space-y-1">{history.map((v) => <VersionRow key={v.id} v={v} pr={progress[v.id]} onIndex={onIndex} onReview={onReview} onPublish={onPublish} />)}</ol>}
        </div>
      )}
    </li>
  );
}

function VersionRow({ v, pr, onIndex, onReview, onPublish }: {
  v: CourseFileVersion; pr?: IndexProgress;
  onIndex: (v: CourseFileVersion) => void; onReview: (v: CourseFileVersion) => void; onPublish: (v: CourseFileVersion) => void;
}) {
  const st = STATUS[v.status] ?? STATUS.failed;
  const pdf = isPdf(v.contentType);
  const pct = pr && pr.total ? Math.round((pr.formatted / pr.total) * 100) : v.pageCount ? Math.round((v.formattedPages / v.pageCount) * 100) : 0;
  return (
    <li data-testid={`row-version-${v.id}`} className={cn('rounded-lg border px-3 py-1.5 text-xs', v.status === 'published' ? 'border-primary/40 bg-primary/[0.04]' : 'border-border bg-background/60')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-mono font-semibold">v{v.number}</span>
          <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider', st.cls)} data-testid={`status-version-${v.id}`}>{st.label}</span>
          {!v.builtin && <span className="min-w-0 truncate text-muted-foreground">{v.name} · {formatBytes(v.size)}{pdf && v.pageCount ? ` · ${v.pageCount} pages` : ''}</span>}
          {v.builtin && <span className="text-muted-foreground">Original bundled source</span>}
          {v.editSourceVersionId && !v.publishedAt && <span className="text-[10px] font-semibold text-accent">Editing draft · not live</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {pdf && (v.status === 'uploaded' || v.status === 'indexing' || (v.status === 'failed' && !!v.contentUrl && v.pageCount > 0)) && (
            <button type="button" disabled={pr?.running} onClick={() => onIndex(v)} data-testid={`button-index-${v.id}`} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 font-semibold text-primary-foreground disabled:opacity-60">
              {pr?.running ? <><Loader2 className="h-3 w-3 animate-spin" />Indexing {pct}%</> : <><RefreshCw className="h-3 w-3" />{v.formattedPages > 0 || v.status === 'failed' ? 'Resume indexing' : 'Start indexing'}</>}
            </button>
          )}
          {v.status === 'needs_review' && <button type="button" onClick={() => onReview(v)} data-testid={`button-review-${v.id}`} className="inline-flex items-center gap-1 rounded-md bg-accent px-2 py-1 font-semibold text-accent-foreground">{v.editSourceVersionId ? 'Edit draft & review' : 'Review index'}</button>}
          {v.status === 'ready' && pdf && <button type="button" onClick={() => onReview(v)} data-testid={`button-rereview-${v.id}`} className="rounded-md border border-border px-2 py-1 font-semibold hover:border-primary">Edit review</button>}
          {v.status === 'ready' && <button type="button" onClick={() => onPublish(v)} data-testid={`button-publish-${v.id}`} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 font-semibold text-primary-foreground active:scale-95"><Send className="h-3 w-3" />Publish</button>}
          {v.status === 'archived' && <button type="button" onClick={() => onPublish(v)} data-testid={`button-rollback-${v.id}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 font-semibold hover:border-primary"><History className="h-3 w-3" />Roll back to this</button>}
          {!v.builtin && (v.status === 'published' || v.status === 'ready' || v.status === 'archived' || v.status === 'needs_review') && <Link href={v.viewHref || versionHref(v.id)} data-testid={`link-preview-${v.id}`} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-primary hover:underline"><ExternalLink className="h-3 w-3" />Preview</Link>}
          {v.downloadUrl && <a href={v.downloadUrl} download={v.name} data-testid={`link-download-${v.id}`} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-muted-foreground hover:text-primary"><Download className="h-3 w-3" />Original</a>}
        </div>
      </div>
      {pdf && (v.status === 'indexing' || v.status === 'uploaded' || pr?.running) && (
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full origin-left rounded-full bg-accent transition-transform duration-500" style={{ transform: `scaleX(${pct / 100})` }} /></div>
      )}
      {v.status === 'pending_upload' && <p className="mt-1 text-muted-foreground">The bytes never arrived. Upload the file again to continue.</p>}
      {(pr?.error || v.error) && <p role="alert" className="mt-1 text-destructive">{pr?.error || v.error}</p>}
      {v.failedPages > 0 && <p className="mt-1 text-accent">{v.failedPages} page{v.failedPages === 1 ? '' : 's'} could not be typeset. Check them against the original during review.</p>}
    </li>
  );
}
