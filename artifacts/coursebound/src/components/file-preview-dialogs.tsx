import { useState, type ReactNode } from 'react';
import { FileText, Lock } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogClose } from '@/components/ui/dialog';
import { builtInMaterialCatalogue } from '@workspace/course-content';
import type { CourseFilePlacement as MaterialPlacement } from '@workspace/api-client-react';

export type PreviewKind = 'upload' | 'replace' | 'publish' | 'manage';

const STUDENT_MATERIALS = builtInMaterialCatalogue();
const byId = new Map(STUDENT_MATERIALS.map((m) => [m.id, m]));
const fmtSize = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`);
const field = 'mt-1 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring';
const lbl = 'block text-xs font-semibold text-foreground';

const TITLES: Record<PreviewKind, [string, string]> = {
  upload: ['Upload new course files', 'Preview of the upload form. Nothing is read, stored or sent.'],
  replace: ['Replace built-in textbook', 'Preview of the replacement form. Newstead stays the active textbook.'],
  publish: ['Publish layout to the class', 'Preview of what would be published from your current placement draft.'],
  manage: ['Manage an existing resource', 'Preview of resource management. Real resources are not changed.'],
};

export function FilePreviewDialog({ kind, onClose, onRestoreFocus, draft, reason }: { kind: PreviewKind | null; onClose: () => void; onRestoreFocus: () => void; draft: MaterialPlacement[]; reason: string }) {
  return (
    <Dialog open={kind !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      {kind && (
        <DialogContent data-testid={`dialog-preview-${kind}`} onCloseAutoFocus={(event) => { event.preventDefault(); onRestoreFocus(); }} className="max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md gap-3 overflow-y-auto rounded-xl border-card-border bg-card p-5">
          <DialogHeader className="text-left">
            <span className="w-fit rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">Preview only</span>
            <DialogTitle className="font-display text-xl text-primary">{TITLES[kind][0]}</DialogTitle>
            <DialogDescription className="text-xs">{TITLES[kind][1]}</DialogDescription>
          </DialogHeader>
          {kind === 'upload' && <UploadBody />}
          {kind === 'replace' && <ReplaceBody />}
          {kind === 'publish' && <PublishBody draft={draft} />}
          {kind === 'manage' && <ManageBody draft={draft} />}
          <DisabledAction kind={kind} reason={reason} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function FilePick({ id }: { id: string }) {
  const [info, setInfo] = useState<{ name: string; size: number } | null>(null);
  return (
    <div>
      <label htmlFor={id} className={lbl}>Choose file (name and size shown only)</label>
      <input id={id} data-testid={`input-${id}`} type="file" className={`${field} file:mr-2 file:rounded file:border-0 file:bg-secondary file:px-2 file:py-1 file:text-xs`}
        onChange={(e) => { const f = e.target.files?.[0]; setInfo(f ? { name: f.name, size: f.size } : null); }} />
      {info && (
        <p data-testid={`status-${id}`} className="mt-2 flex items-center gap-2 rounded-md border border-dashed border-border bg-background/70 p-2 text-xs">
          <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{info.name} <span className="text-muted-foreground">· {fmtSize(info.size)}</span></span>
          <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">Not uploaded</span>
        </p>
      )}
    </div>
  );
}

function UploadBody() {
  return (
    <div className="space-y-3">
      <FilePick id="preview-upload-file" />
      <div><label htmlFor="pu-title" className={lbl}>Title</label><input id="pu-title" data-testid="input-preview-upload-title" className={field} placeholder="e.g. Week 6 induction handout" /></div>
      <div><label htmlFor="pu-loc" className={lbl}>Student-side location</label>
        <select id="pu-loc" data-testid="select-preview-upload-location" className={field}><option>Handout library only</option><option>Home, upper right</option></select></div>
    </div>
  );
}

function ReplaceBody() {
  return (
    <div className="space-y-3">
      <p className="rounded-md bg-secondary p-2 text-xs"><strong>Current:</strong> Newstead, An Infinite Descent into Pure Mathematics</p>
      <FilePick id="preview-replace-file" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor="pr-src" className={lbl}>Source / author</label><input id="pr-src" data-testid="input-preview-replace-source" className={field} /></div>
        <div><label htmlFor="pr-ed" className={lbl}>Edition</label><input id="pr-ed" data-testid="input-preview-replace-edition" className={field} /></div>
      </div>
      <p className="text-xs text-muted-foreground">A real replacement would need reindexing before tutor answers can quote it; existing citations may stop matching.</p>
    </div>
  );
}

function PublishBody({ draft }: { draft: MaterialPlacement[] }) {
  const home = draft.filter((p) => p.location === 'home');
  const lib = draft.filter((p) => p.location === 'handout');
  const col = (t: string, rows: MaterialPlacement[]) => (
    <div className="min-w-0 rounded-md border border-border bg-background/70 p-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t} ({rows.length})</p>
      <ol className="mt-1 space-y-0.5 text-xs">{rows.length ? rows.map((p) => <li key={p.id} className="truncate">{byId.get(p.id)?.title ?? p.id}</li>) : <li className="text-muted-foreground">None</li>}</ol>
    </div>
  );
  return (
    <div className="space-y-2" data-testid="preview-publish-draft">
      <p className="text-xs text-muted-foreground">From the placement draft on this page, in student-side order. Every resource also remains in the Handout library.</p>
      <div className="grid gap-2 sm:grid-cols-2">{col('Home, upper right', home)}{col('Handout library only', lib)}</div>
      <p className="text-xs font-semibold text-accent">Not published. Opening this preview does not change student views.</p>
    </div>
  );
}

function ManageBody({ draft }: { draft: MaterialPlacement[] }) {
  const [id, setId] = useState(draft[0]?.id ?? '');
  const m = byId.get(id);
  const loc = draft.find((p) => p.id === id)?.location;
  return (
    <div className="space-y-3">
      <div><label htmlFor="pm-res" className={lbl}>Resource</label>
        <select id="pm-res" data-testid="select-preview-manage-resource" className={field} value={id} onChange={(e) => setId(e.target.value)}>
          {draft.map((p) => <option key={p.id} value={p.id}>{byId.get(p.id)?.title ?? p.id}</option>)}
        </select></div>
      {m && (
        <div key={id} className="space-y-3">
          <div><label htmlFor="pm-title" className={lbl}>Title</label><input id="pm-title" data-testid="input-preview-manage-title" className={field} defaultValue={m.title} /></div>
          <div><label htmlFor="pm-desc" className={lbl}>Details</label><textarea id="pm-desc" data-testid="input-preview-manage-details" rows={2} className={field} defaultValue={m.description} /></div>
          <p className="text-xs text-muted-foreground">Location in current draft: <strong className="text-foreground">{loc === 'home' ? 'Home, upper right' : 'Handout library only'}</strong>. Change it in the list on this page.</p>
          <button type="button" disabled aria-describedby="pm-del-why" data-testid="button-preview-delete" className="cursor-not-allowed rounded-md border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive opacity-50">Delete resource</button>
          <p id="pm-del-why" className="text-[11px] text-muted-foreground">Delete is disabled: resources are code-owned and no storage is connected.</p>
        </div>
      )}
    </div>
  );
}

const ACTION: Record<PreviewKind, string> = { upload: 'Upload to course', replace: 'Replace textbook', publish: 'Publish to class', manage: 'Save changes' };

function DisabledAction({ kind, reason }: { kind: PreviewKind; reason: string }): ReactNode {
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p id="preview-why" className="flex items-start gap-1.5 text-[11px] text-muted-foreground"><Lock className="mt-0.5 h-3 w-3 shrink-0" />{reason} Draft input is discarded when this preview closes.</p>
      <div className="flex flex-wrap justify-end gap-2">
        <DialogClose asChild><button type="button" data-testid="button-preview-close" className="rounded-md border border-border px-3 py-1.5 text-sm font-semibold hover:border-primary">Close preview</button></DialogClose>
        <button type="button" disabled aria-describedby="preview-why" data-testid={`button-preview-submit-${kind}`} className="cursor-not-allowed rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground opacity-40">{ACTION[kind]} (unavailable)</button>
      </div>
    </div>
  );
}
