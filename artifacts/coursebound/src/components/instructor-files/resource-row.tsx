import { useState } from 'react';
import { Link } from 'wouter';
import type { CourseFileResource, CourseFileVersion } from '@workspace/api-client-react';
import { AlertTriangle, Download, ExternalLink, FileUp, History, Loader2, MoreHorizontal, Pencil, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { activeVersion, formatBytes, isPdf, versionHref } from '@/lib/course-files';

export type IndexProgress = { running: boolean; formatted: number; total: number; error?: string };

export const STATUS: Record<string, { label: string; cls: string }> = {
  pending_upload: { label: 'Upload not finished', cls: 'bg-secondary text-muted-foreground' },
  uploaded: { label: 'Ready to prepare', cls: 'bg-chart-4/20 text-foreground' },
  indexing: { label: 'Preparing reading view', cls: 'bg-chart-4/20 text-foreground' },
  needs_review: { label: 'Needs your review', cls: 'bg-accent/15 text-accent' },
  ready: { label: 'Ready to publish', cls: 'bg-[hsl(var(--sage))]/15 text-[hsl(var(--sage))]' },
  published: { label: 'Live for students', cls: 'bg-primary text-primary-foreground' },
  archived: { label: 'Archived', cls: 'bg-secondary text-muted-foreground' },
  failed: { label: 'Failed', cls: 'bg-destructive/10 text-destructive' },
};

const btn = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40';

/** Surface the latest unfinished version, never a misleading action on an old live version. */
export function workingVersion(r: CourseFileResource) {
  return [...r.versions].sort((a, b) => b.number - a.number)
    .find((v) => v.id !== r.activeVersionId && v.status !== 'archived' && v.status !== 'published');
}

export function ResourceRow({ r, storage, progress, error, forceHistory, editingId, onEdit, onUpload, onRename, onDelete, onIndex, onReview, onPublish }: {
  r: CourseFileResource; storage: boolean; progress: Record<string, IndexProgress>; error?: string; forceHistory?: boolean;
  onUpload: () => void; onRename: () => void; onDelete: () => void;
  onIndex: (v: CourseFileVersion) => void; onReview: (v: CourseFileVersion) => void; onPublish: (v: CourseFileVersion) => void;
  editingId?: string | null; onEdit: (v: CourseFileVersion) => void;
}) {
  const active = activeVersion(r);
  const draft = active && r.versions.find(v => v.editSourceVersionId === active.id && !v.publishedAt && ['needs_review', 'ready'].includes(v.status));
  const versions = [...r.versions].sort((a, b) => b.number - a.number);
  const work = workingVersion(r);
  const shown = work ? [work] : active ? [active] : versions.slice(0, 1);
  const history = versions.filter((v) => !shown.includes(v));
  const [open, setOpen] = useState(false);
  const historyForced = !!forceHistory || history.some((v) => progress[v.id]?.running || progress[v.id]?.error);
  const historyOpen = open || historyForced;
  const editable = active && !active.builtin && isPdf(active.contentType);
  const histId = `history-${r.id}`;
  return (
    <li data-testid={`row-resource-${r.id}`} className="px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold [overflow-wrap:anywhere]">
            {r.title}
            {r.builtin && <span className="text-xs font-normal text-muted-foreground">Built-in source</span>}
            {active
              ? <span className="text-xs font-normal text-primary">v{active.number} live</span>
              : <span className="text-xs font-normal text-muted-foreground">Not published</span>}
          </p>
          {r.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{r.description}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {active && !editable && <Link href={r.viewHref || active.viewHref} data-testid={`link-view-${r.id}`} className={btn}><ExternalLink className="h-3.5 w-3.5" />View file</Link>}
          {editable && <button type="button" onClick={() => onEdit(active)} disabled={!!editingId} data-testid={`button-edit-content-${r.id}`} title="Edit the formatted pages in a draft; students keep the current version until you publish." className={cn(btn, 'border-primary/30 text-primary')}>
            {editingId === active.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Pencil className="h-3 w-3" />}{editingId === active.id ? 'Opening draft…' : draft ? 'Continue editing' : 'Edit content'}
          </button>}
          {work && (work.status === 'pending_upload' || (work.status === 'failed' && !(isPdf(work.contentType) && work.contentUrl && work.pageCount > 0))) && <button type="button" disabled={!storage} onClick={onUpload} className={cn(btn, 'bg-primary text-primary-foreground')}>Upload again</button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><button type="button" aria-label={`More actions for ${r.title}`} data-testid={`button-more-${r.id}`} className={btn}><MoreHorizontal className="h-4 w-4" />More</button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {active && <DropdownMenuItem asChild><Link href={r.viewHref || active.viewHref}><ExternalLink className="mr-2 h-4 w-4" />View published file</Link></DropdownMenuItem>}
              {active && <DropdownMenuItem asChild><Link href={`/materials?edit=1&addFile=${encodeURIComponent(r.id)}`} data-testid={`link-add-handout-${r.id}`}><Plus className="mr-2 h-4 w-4" />Add to Handout draft</Link></DropdownMenuItem>}
              <DropdownMenuItem onSelect={onRename} data-testid={`button-rename-${r.id}`}><Pencil className="mr-2 h-4 w-4" />Edit details</DropdownMenuItem>
              <DropdownMenuItem disabled={!storage} onSelect={onUpload} data-testid={`button-replace-${r.id}`}><FileUp className="mr-2 h-4 w-4" />{r.kind === 'textbook' ? 'Replace textbook' : 'Upload new version'}</DropdownMenuItem>
              {history.length > 0 && <DropdownMenuItem disabled={historyForced} onSelect={() => setOpen(!historyOpen)} data-testid={`button-history-${r.id}`}><History className="mr-2 h-4 w-4" />{historyForced ? 'Showing' : historyOpen ? 'Hide' : 'Show'} versions &amp; activity ({history.length})</DropdownMenuItem>}
              {active?.downloadUrl && <DropdownMenuItem asChild><a href={active.downloadUrl} download={active.name}><Download className="mr-2 h-4 w-4" />Download original</a></DropdownMenuItem>}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={onDelete} data-testid={`button-delete-${r.id}`} className="text-destructive focus:text-destructive"><Trash2 className="mr-2 h-4 w-4" />{r.builtin ? 'Hide source' : 'Remove file'}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {error && <p role="alert" className="mt-2 flex items-start gap-1.5 rounded-md bg-destructive/10 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{error}</p>}
      {shown.length > 0 && <ol className="mt-3 space-y-2">{shown.map((v) => <VersionRow key={v.id} v={v} compact={v.id === active?.id} skipReview={!!editable && v.id === draft?.id} pr={progress[v.id]} onIndex={onIndex} onReview={onReview} onPublish={onPublish} />)}</ol>}
      {history.length > 0 && historyOpen && <div className="mt-4" data-testid={histId}>
        <p className="mb-2 text-sm font-medium text-muted-foreground">Versions &amp; activity{forceHistory ? ' · shown for search' : ''}</p>
        <ol className="space-y-2">{history.map((v) => <VersionRow key={v.id} v={v} pr={progress[v.id]} onIndex={onIndex} onReview={onReview} onPublish={onPublish} />)}</ol>
      </div>}
    </li>
  );
}

function VersionRow({ v, pr, compact = false, skipReview = false, onIndex, onReview, onPublish }: {
  v: CourseFileVersion; pr?: IndexProgress; compact?: boolean; skipReview?: boolean;
  onIndex: (v: CourseFileVersion) => void; onReview: (v: CourseFileVersion) => void; onPublish: (v: CourseFileVersion) => void;
}) {
  const st = STATUS[v.status] ?? STATUS.failed;
  const pdf = isPdf(v.contentType);
  const pct = pr && pr.total ? Math.round((pr.formatted / pr.total) * 100) : v.pageCount ? Math.round((v.formattedPages / v.pageCount) * 100) : 0;
  return (
    <li data-testid={`row-version-${v.id}`} className={cn('rounded-lg text-sm', compact ? 'text-muted-foreground' : 'border border-border bg-background/60 p-3')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-mono font-semibold">v{v.number}</span>
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', st.cls)} data-testid={`status-version-${v.id}`}>{st.label}</span>
          {!v.builtin && <span className="min-w-0 truncate text-muted-foreground">{v.name} · {formatBytes(v.size)}{pdf && v.pageCount ? ` · ${v.pageCount} pages` : ''}</span>}
          {v.builtin && <span className="text-muted-foreground">Original bundled source</span>}
          {v.editSourceVersionId && !v.publishedAt && <span className="text-xs text-accent">Editing draft · not live</span>}
        </div>
        {!compact && <div className="flex flex-wrap items-center gap-1.5 [&_button]:min-h-9 [&_button]:px-3">
          {pdf && (v.status === 'uploaded' || v.status === 'indexing' || (v.status === 'failed' && !!v.contentUrl && v.pageCount > 0)) && (
            <button type="button" disabled={pr?.running} onClick={() => onIndex(v)} data-testid={`button-index-${v.id}`} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 font-semibold text-primary-foreground disabled:opacity-60">
              {pr?.running ? <><Loader2 className="h-3 w-3 animate-spin" />Preparing {pct}%</> : <><RefreshCw className="h-3 w-3" />{v.formattedPages > 0 || v.status === 'failed' ? 'Resume preparation' : 'Prepare reading view'}</>}
            </button>
          )}
          {v.status === 'needs_review' && !skipReview && <button type="button" onClick={() => onReview(v)} data-testid={`button-review-${v.id}`} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 font-semibold text-primary-foreground">{v.editSourceVersionId ? 'Continue editing' : 'Review index'}</button>}
          {v.status === 'ready' && pdf && <button type="button" onClick={() => onReview(v)} data-testid={`button-rereview-${v.id}`} className="rounded-md border border-border px-2 py-1 font-semibold hover:border-primary">Edit review</button>}
          {v.status === 'ready' && <button type="button" onClick={() => onPublish(v)} data-testid={`button-publish-${v.id}`} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 font-semibold text-primary-foreground active:scale-95"><Send className="h-3 w-3" />Publish file</button>}
          {v.status === 'archived' && <button type="button" onClick={() => onPublish(v)} data-testid={`button-rollback-${v.id}`} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 font-semibold hover:border-primary"><History className="h-3 w-3" />Roll back to this</button>}
          {!v.builtin && (v.status === 'published' || v.status === 'ready' || v.status === 'archived' || v.status === 'needs_review') && <Link href={v.viewHref || versionHref(v.id)} data-testid={`link-preview-${v.id}`} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-primary hover:underline"><ExternalLink className="h-3 w-3" />Preview</Link>}
          {v.downloadUrl && <a href={v.downloadUrl} download={v.name} data-testid={`link-download-${v.id}`} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-muted-foreground hover:text-primary"><Download className="h-3 w-3" />Original</a>}
        </div>}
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
