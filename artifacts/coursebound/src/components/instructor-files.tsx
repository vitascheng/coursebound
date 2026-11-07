import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { AlertTriangle, ArrowDown, ArrowUp, BookOpen, ExternalLink, Lock, MonitorSmartphone, RotateCcw, Settings2, Upload } from 'lucide-react';
import { FilePreviewDialog, type PreviewKind } from '@/components/file-preview-dialogs';
import {
  STUDENT_MATERIALS, DEFAULT_MATERIAL_LAYOUT, useStudentMaterialLayout, applyMaterialLayoutPreview, resetMaterialLayoutPreview,
  type MaterialPlacement, type MaterialLocation,
} from '@/lib/student-material-layout';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const byId = new Map(STUDENT_MATERIALS.map((m) => [m.id, m]));
const same = (a: MaterialPlacement[], b: MaterialPlacement[]) => JSON.stringify(a) === JSON.stringify(b);
const LOCKED_REASON = 'File storage was not provisioned and instructor sign-in is not connected. The role switch is a demo, not authorization, so no file can be uploaded, replaced or published to the class.';

export function InstructorFiles() {
  const { layout, preview, error } = useStudentMaterialLayout();
  const { toast } = useToast();
  const [draft, setDraft] = useState<MaterialPlacement[]>(layout);
  const [dirty, setDirty] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [open, setOpen] = useState<PreviewKind | null>(null);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);
  const openPreview = (kind: PreviewKind, trigger: HTMLButtonElement) => {
    previewTrigger.current = trigger;
    setOpen(kind);
  };

  useEffect(() => { if (!dirty) setDraft(layout); }, [layout, dirty]);

  const edit = (next: MaterialPlacement[]) => { setDraft(next); setDirty(!same(next, layout)); setSaveErr(null); };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= draft.length) return;
    const next = draft.slice(); [next[i], next[j]] = [next[j], next[i]]; edit(next);
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-move="${next[j].id}-${d}"]`)?.focus());
  };
  const setLoc = (i: number, location: MaterialLocation) => edit(draft.map((p, k) => (k === i ? { ...p, location } : p)));

  const apply = () => {
    try { applyMaterialLayoutPreview(draft); setDirty(false); setSaveErr(null); toast({ title: 'Preview applied in this browser', description: 'Students elsewhere still see the original layout.' }); }
    catch (e) { setSaveErr(e instanceof Error && e.message ? `${e.message} Browser storage may be full or blocked.` : 'Browser storage refused the preview.'); }
  };
  const reset = () => {
    try { resetMaterialLayoutPreview(); setDraft(DEFAULT_MATERIAL_LAYOUT); setDirty(false); setSaveErr(null); toast({ title: 'Original layout restored in this browser' }); }
    catch { setSaveErr('Browser storage could not be cleared. The preview may still be active.'); }
  };

  const homeCount = useMemo(() => draft.filter((p) => p.location === 'home').length, [draft]);

  return (
    <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
      <section aria-labelledby="layout-h" className="rounded-xl border border-card-border bg-card shadow-md">
        <header className="paper-grid border-b border-border p-4 md:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="layout-h" className="font-display text-xl font-semibold text-primary md:text-2xl">Student-side locations</h2>
            <span data-testid="status-layout-preview" className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider', preview ? 'bg-accent/15 text-accent' : 'bg-secondary text-muted-foreground')}>
              {preview ? 'Preview active' : 'Original layout'}
            </span>
          </div>
          <p className="mt-1 flex items-start gap-1.5 text-xs font-semibold text-accent"><MonitorSmartphone className="mt-0.5 h-3.5 w-3.5 shrink-0" />THIS BROWSER ONLY. Not published to the class.</p>
          <p className="mt-1 text-xs text-muted-foreground">These move shortcuts to existing resources, not sections or source files. Home shows {homeCount} shortcut{homeCount === 1 ? '' : 's'} in the upper right; everything stays in the Handout library.</p>
        </header>
        {(error || saveErr) && (
          <p role="alert" data-testid="error-layout" className="m-4 mb-0 flex items-start gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{saveErr ?? error}</p>
        )}
        <ol aria-label="Resource order" className="max-h-[28rem] overflow-y-auto divide-y divide-dashed divide-border">
          {draft.map((p, i) => {
            const m = byId.get(p.id); if (!m) return null;
            return (
              <li key={p.id} data-testid={`row-material-${p.id}`} className="grid gap-2 px-4 py-3 sm:grid-cols-[auto_1fr_auto] sm:items-center">
                <div className="flex gap-1">
                  <button type="button" data-move={`${p.id}--1`} data-testid={`button-up-${p.id}`} aria-label={`Move ${m.title} up`} disabled={i === 0} onClick={() => move(i, -1)} className="grid h-7 w-7 place-items-center rounded border border-border bg-background disabled:opacity-30 hover:border-primary"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" data-move={`${p.id}-1`} data-testid={`button-down-${p.id}`} aria-label={`Move ${m.title} down`} disabled={i === draft.length - 1} onClick={() => move(i, 1)} className="grid h-7 w-7 place-items-center rounded border border-border bg-background disabled:opacity-30 hover:border-primary"><ArrowDown className="h-3.5 w-3.5" /></button>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{m.title} <span className="font-mono text-[10px] font-normal uppercase text-muted-foreground">{m.kind}</span></p>
                  <p className="truncate text-xs text-muted-foreground">{m.description}</p>
                </div>
                <div role="radiogroup" aria-label={`Location for ${m.title}`} className="flex gap-1 rounded-lg border border-border bg-background/70 p-1">
                  {(['home', 'handout'] as const).map((loc) => (
                    <button key={loc} type="button" role="radio" aria-checked={p.location === loc} data-testid={`radio-${p.id}-${loc}`} onClick={() => setLoc(i, loc)}
                      className={cn('rounded-md px-2 py-1 text-xs font-semibold transition', p.location === loc ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
                      {loc === 'home' ? 'Home, upper right' : 'Handout library only'}
                    </button>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
        <footer className="flex flex-wrap items-center gap-2 border-t border-border p-4">
          <button type="button" data-testid="button-apply-layout" onClick={apply} disabled={!dirty && preview} className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground active:scale-95 disabled:opacity-40">Apply preview in this browser</button>
          <button type="button" data-testid="button-reset-layout" onClick={reset} disabled={!preview && !dirty} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold hover:border-primary disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" />Reset to original</button>
          <Link href="/" data-testid="link-student-view" className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-semibold text-accent hover:underline"><ExternalLink className="h-3.5 w-3.5" />Open student view</Link>
          {dirty && <span data-testid="status-layout-dirty" className="text-xs text-muted-foreground">Unapplied draft (kept while switching tabs)</span>}
        </footer>
      </section>

      <aside className="space-y-3">
        <LockedCard icon={<Upload className="h-4 w-4" />} title="Upload new course files" testid="locked-upload" onOpen={(trigger) => openPreview('upload', trigger)}>
          New handouts would be indexed as course sources for students.
        </LockedCard>
        <LockedCard icon={<BookOpen className="h-4 w-4" />} title="Replace built-in textbook" testid="locked-replace-textbook" onOpen={(trigger) => openPreview('replace', trigger)}>
          Replacing Newstead changes every source link students cite. A replacement must record source and edition, then be reindexed before tutor answers can quote it; old citations may stop matching.
        </LockedCard>
        <LockedCard icon={<Lock className="h-4 w-4" />} title="Publish layout to the class" testid="locked-publish" onOpen={(trigger) => openPreview('publish', trigger)}>
          The preview on the left only affects this browser.
        </LockedCard>
        <LockedCard icon={<Settings2 className="h-4 w-4" />} title="Manage an existing resource" testid="locked-manage" onOpen={(trigger) => openPreview('manage', trigger)}>
          Edit title, details and location, or delete a resource.
        </LockedCard>
        <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground"><strong>Why locked:</strong> {LOCKED_REASON}</p>
      </aside>
      <FilePreviewDialog kind={open} onClose={() => setOpen(null)} onRestoreFocus={() => previewTrigger.current?.focus()} draft={draft} reason={LOCKED_REASON} />
    </div>
  );
}

function LockedCard({ icon, title, testid, children, onOpen }: { icon: ReactNode; title: string; testid: string; children: ReactNode; onOpen: (trigger: HTMLButtonElement) => void }) {
  return (
    <div data-testid={testid} className="rounded-xl border border-card-border bg-card/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">{icon}{title}</p>
        <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"><Lock className="h-3 w-3" />Preview only</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{children}</p>
      <button type="button" onClick={(event) => onOpen(event.currentTarget)} data-testid={`button-open-${testid}`} aria-label={`Preview ${title.toLowerCase()}`} aria-haspopup="dialog" className="mt-2 rounded-md border border-primary/40 bg-background px-3 py-1.5 text-xs font-semibold text-primary hover:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">Open preview</button>
    </div>
  );
}
