import { useId, useMemo, useState, type ReactNode } from 'react';
import type { CourseFileResource } from '@workspace/api-client-react';
import { Archive, ChevronDown, Search, Triangle, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { filterCourseFiles, groupCourseFiles } from '@/lib/course-file-library';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/** Contextual help is portalled over the page, never inserted into the file list. */
export function HelpPopover({ label, children, testId }: { label: string; children: ReactNode; testId: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" data-testid={`button-toggle-${testId}`}
          className="inline-flex items-center gap-1 rounded-md py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {label}<ChevronDown aria-hidden className={cn('h-3 w-3 transition-transform', open && 'rotate-180')} />
        </button>
      </PopoverTrigger>
      <PopoverContent aria-labelledby={id} align="end" side="bottom" sideOffset={10} collisionPadding={16}
        data-testid={`panel-${testId}`}
        className="max-h-[var(--radix-popover-content-available-height)] w-[22rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border-border bg-card p-0 text-foreground shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <h3 id={id} className="font-display text-base font-semibold text-primary">{label}</h3>
          <button type="button" onClick={() => setOpen(false)} aria-label={`Close ${label.toLowerCase()}`}
            className="grid h-6 w-6 shrink-0 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X aria-hidden className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="space-y-3 px-4 py-3 text-xs leading-relaxed text-muted-foreground">{children}</div>
      </PopoverContent>
    </Popover>
  );
}

export function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-full sm:max-w-sm">
      <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && value) { e.preventDefault(); onChange(''); } }}
        aria-label="Search files by title, description, category, filename or version" placeholder="Search titles, categories, filenames, versions"
        data-testid="input-search-files" className="w-full rounded-md border border-input bg-background py-1.5 pl-8 pr-8 text-sm outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-ring/40" />
      {value && <button type="button" onClick={() => onChange('')} aria-label="Clear search" data-testid="button-clear-search-inline" className="absolute right-1.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:text-primary"><X className="h-3.5 w-3.5" /></button>}
    </div>
  );
}

/** Categories start folded. Search temporarily reveals matches without changing manual choices. */
export function GroupedList({ resources, query, renderRow }: { resources: CourseFileResource[]; query: string; renderRow: (r: CourseFileResource) => ReactNode }) {
  const groups = useMemo(() => groupCourseFiles(resources), [resources]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const prefix = useId();
  const searching = query.trim().length > 0;
  return (
    <div className="divide-y divide-border">
      {groups.map((g) => {
        const open = searching || expanded.has(g.key);
        const attention = g.resources.filter((r) => r.versions.some((v) => ['uploaded', 'indexing', 'needs_review', 'ready', 'failed', 'pending_upload'].includes(v.status))).length;
        const id = `${prefix}-group-${encodeURIComponent(g.key)}`;
        return (
          <section key={g.key} aria-label={g.label} data-testid={`group-files-${g.key}`}>
            <h3>
              <button type="button" aria-expanded={open} aria-controls={id} disabled={searching}
                onClick={() => setExpanded((s) => { const n = new Set(s); if (n.has(g.key)) n.delete(g.key); else n.add(g.key); return n; })}
                data-testid={`button-group-${g.key}`}
                className="flex w-full items-center gap-2 bg-secondary/50 px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-primary hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default md:px-5">
                <Triangle aria-hidden className={cn('h-2 w-2 fill-current transition-transform', open ? 'rotate-180' : 'rotate-90')} />
                <span className="min-w-0 truncate">{g.label}</span>
                <span className="font-mono font-normal normal-case tracking-normal text-muted-foreground">{g.resources.length}</span>
                {attention > 0 && <span className="ml-auto rounded-full bg-accent/15 px-2 py-0.5 text-[10px] text-accent">{attention} in progress</span>}
              </button>
            </h3>
            {open && <ul id={id} className="divide-y divide-dashed divide-border">{g.resources.map(renderRow)}</ul>}
          </section>
        );
      })}
    </div>
  );
}

export function RemovedFiles({ removed, query }: { removed: CourseFileResource[]; query: string }) {
  const hits = useMemo(() => filterCourseFiles(removed, query), [removed, query]);
  const [open, setOpen] = useState(false);
  const id = useId();
  if (removed.length === 0) return null;
  const searching = query.trim().length > 0;
  const show = open || (searching && hits.length > 0);
  return (
    <section aria-label="Removed from the class" className="rounded-xl border border-dashed border-border bg-card/60" data-testid="section-removed-files">
      <button type="button" aria-expanded={show} aria-controls={id} disabled={searching && hits.length > 0} onClick={() => setOpen((o) => !o)} data-testid="button-toggle-removed"
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default">
        <Triangle aria-hidden className={cn('h-2 w-2 fill-current transition-transform', show ? 'rotate-180' : 'rotate-90')} />
        <Archive aria-hidden className="h-3.5 w-3.5" />
        {searching ? `Removed from the class · ${hits.length} of ${removed.length} match` : `${removed.length} removed from the class`}
      </button>
      {show && (
        <ul id={id} className="space-y-1 px-4 pb-3">
          {(searching ? hits : removed).map((r) => (
            <li key={r.id} data-testid={`row-removed-${r.id}`} className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">{r.title}</span> · {r.versions.length} version{r.versions.length === 1 ? '' : 's'} retained
            </li>
          ))}
          {searching && hits.length === 0 && <li className="text-xs text-muted-foreground">No removed files match.</li>}
        </ul>
      )}
    </section>
  );
}
