import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import {
  useGetInstructorHandout, getGetInstructorHandoutQueryKey, getGetHandoutQueryKey, useSaveHandoutDraft, usePublishHandout,
  useGetInstructorFiles, getGetInstructorFilesQueryKey,
  type HandoutDocument, type HandoutEditor as EditorPayload, type HandoutNode, type HandoutNodeCollection, type CourseFileResource,
} from '@workspace/api-client-react';
import {
  AlertTriangle, ArrowDown, ArrowUp, BookOpen, CheckCircle2, ChevronDown, CircleDot, CloudUpload, FileText, FolderInput, GripVertical, Heading1,
  Heading2, Library, Loader2, MessageCircleQuestion, MoreHorizontal, Pencil, Plus, RotateCcw, Save, Send, Trash2, Type,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub,
  DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { UploadDialog } from '@/components/instructor-files';
import { HandoutFilePlacement } from '@/components/handout/handout-file-placement';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { activeVersion, conflictText, resourceCategory, POLL_MS } from '@/lib/course-files';
import { statusOf } from '@/lib/tutor-topics';
import {
  canParent, childrenOf, COLLECTION_LINKS, isContainer, moveNode, newId, placeHandoutFile, removeNode, sameDoc, shiftNode, subtreeIds, TYPE_LABEL, validateDoc,
  type NodeType,
} from '@/lib/handout-tree';

type Drop = { parentId: string | null; beforeId: string | null; key: string };
const ICON: Record<NodeType, typeof Type> = { section: Heading1, chapter: Heading2, text: Type, chatbot: MessageCircleQuestion, file: FileText, collection: Library };

export function HandoutEditor({ actor, onStudentView, addFileId, onFileConsumed }: {
  actor: string; onStudentView: () => void; addFileId?: string | null; onFileConsumed?: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const key = useMemo(() => [...getGetInstructorHandoutQueryKey(), actor] as const, [actor]);
  const q = useGetInstructorHandout({ query: { queryKey: key, refetchInterval: POLL_MS, refetchOnWindowFocus: 'always', staleTime: 5000 } });
  const filesKey = useMemo(() => [...getGetInstructorFilesQueryKey(), actor] as const, [actor]);
  const files = useGetInstructorFiles({ query: { queryKey: filesKey, refetchInterval: POLL_MS, staleTime: 5000 } });
  const save = useSaveHandoutDraft();
  const publish = usePublishHandout();

  // Loaded state: what the editor started from. Background refetches never overwrite dirty text.
  const [loaded, setLoaded] = useState<EditorPayload | null>(null);
  const [doc, setDoc] = useState<HandoutDocument | null>(null);
  const [err, setErr] = useState<{ text: string; conflict: boolean } | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const busyRef = useRef(false);
  const [toolbarTop, setToolbarTop] = useState(128);
  useEffect(() => {
    const header = document.querySelector('header');
    if (!header) return;
    const sync = () => setToolbarTop(header.getBoundingClientRect().height + 8);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const dirty = !!loaded && !!doc && !sameDoc(doc, loaded.draft);

  const adopt = useCallback((p: EditorPayload) => { setLoaded(p); setDoc(p.draft); qc.setQueryData(key, p); }, [qc, key]);
  useEffect(() => {
    const s = q.data;
    if (!s) return;
    if (!loaded) { setLoaded(s); setDoc(s.draft); return; }
    if (!dirty && !busyRef.current && s.revision > loaded.revision) { setLoaded(s); setDoc(s.draft); }
  }, [q.data, loaded, dirty]);
  const stale = dirty && !!q.data && !!loaded && q.data.revision > loaded.revision;

  useEffect(() => {
    if (!dirty && !busy) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const resources = useMemo(() => (files.data?.resources ?? []).filter((r) => !r.deleted), [files.data]);
  const resById = useMemo(() => new Map(resources.map((r) => [r.id, r])), [resources]);

  const edit = (fn: (d: HandoutDocument) => HandoutDocument) => setDoc((d) => (d ? fn(d) : d));
  const setNodes = (fn: (n: HandoutNode[]) => HandoutNode[] | null) => edit((d) => { const n = fn(d.nodes); return n ? { ...d, nodes: n } : d; });
  const patchNode = (id: string, p: Partial<HandoutNode>) => setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, ...p } : n)));

  const add = (type: NodeType, parentId: string | null, extra: Partial<HandoutNode> = {}) => {
    const id = newId();
    const title = extra.title ?? (type === 'section' ? 'New section' : type === 'chapter' ? 'New chapter' : type === 'chatbot' ? 'Learning assistant' : type === 'text' ? 'Note' : 'Untitled');
    setNodes((ns) => [...ns, { id, parentId, type, title, body: '', ...extra }]);
    setExpanded((s) => new Set(s).add(id));
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[data-title-input="${id}"]`)?.select());
  };

  const reloadLatest = async () => {
    setErr(null);
    const r = await q.refetch();
    if (r.data) { setLoaded(r.data); setDoc(r.data.draft); }
  };

  const doSave = async () => {
    if (!doc || !loaded || busyRef.current) return;
    const v = validateDoc(doc);
    if (v) { setErr({ text: v, conflict: false }); return; }
    busyRef.current = true; setBusy('save'); setErr(null);
    try {
      adopt(await save.mutateAsync({ data: { expectedAccountId: actor, expectedRevision: loaded.revision, document: doc } }));
      toast({ title: 'Draft saved', description: 'Students still see the last published Handout until you publish.' });
    } catch (e) { setErr({ text: conflictText(e), conflict: statusOf(e) === 409 }); }
    finally { busyRef.current = false; setBusy(null); }
  };

  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmLose, setConfirmLose] = useState<'discard' | 'reload' | null>(null);
  const doPublish = async () => {
    if (!loaded || busyRef.current || dirty) return;
    busyRef.current = true; setBusy('publish'); setErr(null);
    try {
      adopt(await publish.mutateAsync({ data: { expectedAccountId: actor, expectedRevision: loaded.revision } }));
      void qc.invalidateQueries({ predicate: (x) => x.queryKey[0] === getGetHandoutQueryKey()[0] });
      toast({ title: 'Handout published', description: 'Students see this version now. You can keep editing; new changes stay a draft until you publish again.' });
    } catch (e) { setErr({ text: statusOf(e) === 409 ? conflictText(e) : `${conflictText(e)} Files must have a published version before the Handout can go live.`, conflict: statusOf(e) === 409 }); }
    finally { busyRef.current = false; setBusy(null); setConfirmPublish(false); }
  };

  // Drag and drop
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const dragging = dragId && doc ? doc.nodes.find((n) => n.id === dragId) : undefined;
  const dragSub = useMemo(() => (dragId && doc ? subtreeIds(doc.nodes, dragId) : new Set<string>()), [dragId, doc]);
  const tryDrop = (e: DragEvent, parentId: string | null, beforeId: string | null, k: string) => {
    if (!dragging || !doc || busy) return;
    const parent = parentId ? doc.nodes.find((n) => n.id === parentId) : null;
    if (!canParent(dragging.type, parent ? parent.type : null) || (parentId && dragSub.has(parentId)) || (beforeId && dragSub.has(beforeId))) return;
    e.preventDefault(); e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (drop?.key !== k) setDrop({ parentId, beforeId, key: k });
  };
  const commitDrop = (e: DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (dragId && drop && !busyRef.current) setNodes((ns) => moveNode(ns, dragId, drop.parentId, drop.beforeId));
    const moved = dragId;
    setDragId(null); setDrop(null);
    if (moved) requestAnimationFrame(() => { const el = document.querySelector(`[data-node="${moved}"]`); el?.classList.add('section-flash'); setTimeout(() => el?.classList.remove('section-flash'), 2200); });
  };

  const [deleting, setDeleting] = useState<HandoutNode | null>(null);
  const [picking, setPicking] = useState<{ parentId: string; replace?: string } | null>(null);

  if (q.isLoading || (!doc && !q.isError)) return <EditorSkeleton />;
  if (q.isError || !doc || !loaded) return (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
      <p className="font-semibold">Could not load the Handout editor.</p><p className="mt-1">{conflictText(q.error)}</p>
      <button type="button" onClick={() => void q.refetch()} data-testid="button-retry-handout-editor" className="mt-2 inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3.5 w-3.5" />Retry</button>
    </div>
  );

  const status = dirty ? { label: 'Unsaved changes', cls: 'bg-accent/15 text-accent' }
    : loaded.hasUnpublishedChanges ? { label: 'Saved · not published', cls: 'bg-chart-4/20 text-foreground' }
    : loaded.publishedAt ? { label: 'Live for students', cls: 'bg-[hsl(var(--sage))]/15 text-[hsl(var(--sage))]' } : { label: 'Never published', cls: 'bg-secondary text-muted-foreground' };
  const sections = childrenOf(doc.nodes, null);

  const ctx: NodeCtx = {
    doc, expanded, resById, dragId, dragSub, drop,
    toggle: (id) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }),
    patch: patchNode, add, setPicking, setDeleting,
    shift: (id, d) => { setNodes((ns) => shiftNode(ns, id, d)); requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-shift="${id}:${d}"]`)?.focus()); },
    moveTo: (id, parentId) => setNodes((ns) => moveNode(ns, id, parentId, null)),
    startDrag: (e, id) => {
      if (busyRef.current) { e.preventDefault(); return; }
      setDragId(id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id);
      const row = document.querySelector<HTMLElement>(`[data-node="${id}"]`);
      if (row) e.dataTransfer.setDragImage(row, 24, 20);
    },
    endDrag: () => { setDragId(null); setDrop(null); },
    tryDrop, commitDrop,
  };

  return (
    <div data-testid="section-handout-editor" className="space-y-4">
      <div style={{ top: toolbarTop }} className="sticky z-20 flex flex-wrap items-center gap-2 rounded-xl border border-card-border bg-card/95 p-2.5 shadow-sm backdrop-blur [&_button]:min-h-10 [&_button]:text-sm">
        <span data-testid="status-handout" className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-medium transition-colors', status.cls)}>
          <CircleDot className="h-3 w-3" />{status.label}
        </span>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {dirty && <button type="button" onClick={() => setConfirmLose('discard')} disabled={!!busy} data-testid="button-discard-handout" className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold hover:border-destructive hover:text-destructive"><RotateCcw className="h-3.5 w-3.5" />Discard</button>}
          <button type="button" onClick={() => void doSave()} disabled={!dirty || !!busy} data-testid="button-save-handout" className="inline-flex items-center gap-1 rounded-md border border-primary px-2.5 py-1.5 text-xs font-semibold text-primary transition active:scale-95 disabled:opacity-40">
            {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}Save draft
          </button>
          <button type="button" onClick={() => setConfirmPublish(true)} disabled={dirty || !loaded.hasUnpublishedChanges || !!busy} title={dirty ? 'Save the draft first' : undefined} data-testid="button-publish-handout" className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground transition active:scale-95 disabled:opacity-40">
            {busy === 'publish' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}Publish page changes
          </button>
        </div>
      </div>

      <p data-testid="status-handout-editable" className="text-sm leading-relaxed text-muted-foreground">
        {loaded.publishedAt ? 'Students see the last published page.' : 'This page is not published yet.'} Edit here, save a draft, then publish page changes when ready.
      </p>
      {stale && (
        <p role="alert" data-testid="status-handout-stale" className="flex flex-wrap items-center gap-2 rounded-lg border border-accent/40 bg-accent/5 p-2.5 text-xs text-accent">
          <AlertTriangle className="h-3.5 w-3.5" />Someone saved a newer draft while you were editing. Your text is kept here; saving will be refused until you reload.
          <button type="button" onClick={() => setConfirmLose('reload')} disabled={!!busy} className="font-semibold underline">Reload latest…</button>
        </p>
      )}
      {err && (
        <p role="alert" data-testid="error-handout" className="flex flex-wrap items-start gap-2 rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="flex-1">{err.text}{err.conflict && ' Your edits are still on this page.'}</span>
          {err.conflict && <button type="button" onClick={() => setConfirmLose('reload')} disabled={!!busy} data-testid="button-reload-handout" className="font-semibold underline">Reload latest…</button>}
        </p>
      )}

      <fieldset disabled={!!busy} aria-busy={!!busy} className={cn('min-w-0 space-y-4 transition-opacity', busy && 'pointer-events-none opacity-70')}>
      <div className="rounded-2xl border border-card-border bg-card p-4 shadow-sm md:p-5">
        <input value={doc.title} maxLength={200} onChange={(e) => edit((d) => ({ ...d, title: e.target.value }))} aria-label="Handout title" data-testid="input-handout-title"
          className="w-full border-b border-dashed border-transparent bg-transparent font-display text-3xl font-semibold text-primary outline-none transition focus:border-primary/40" />
        <textarea value={doc.description} maxLength={2000} rows={2} onChange={(e) => edit((d) => ({ ...d, description: e.target.value }))} aria-label="Handout description" placeholder="A sentence for students about how to use this Handout"
          data-testid="input-handout-description" className="mt-1 w-full resize-none bg-transparent text-sm text-muted-foreground outline-none [field-sizing:content] placeholder:text-muted-foreground/60" />
      </div>

      {sections.length === 0 && !dragging && (
        <div className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-8 text-center">
          <p className="font-display text-xl font-semibold">An empty Handout</p>
          <p className="mt-1 text-sm text-muted-foreground">Start with a section, such as a week or a topic. Chapters, text, tutor widgets and files go inside.</p>
        </div>
      )}

      <ol className="space-y-4" aria-label="Handout sections">
        {sections.map((s) => <NodeItem key={s.id} node={s} ctx={ctx} />)}
        {dragging?.type === 'section' && <DropZone ctx={ctx} parentId={null} label="Move to the end" />}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => add('section', null)} data-testid="button-add-section" className="inline-flex items-center gap-1.5 rounded-lg border-2 border-dashed border-primary/40 px-4 py-2.5 text-sm font-semibold text-primary transition hover:border-primary hover:bg-primary/5"><Plus className="h-4 w-4" />Add section</button>
        <button type="button" onClick={onStudentView} data-testid="button-preview-handout" className="ml-auto text-xs font-semibold text-muted-foreground underline hover:text-primary">Preview the published Handout</button>
      </div>
      </fieldset>

      <Dialog open={!!confirmLose} onOpenChange={(o) => { if (!o) setConfirmLose(null); }}>
        <DialogContent className="max-w-md bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-primary">{confirmLose === 'reload' ? 'Reload the latest saved draft?' : 'Discard your unsaved changes?'}</DialogTitle>
            <DialogDescription>{confirmLose === 'reload' ? 'Your unsaved edits on this page are replaced by the newest draft saved on the server. This cannot be undone.' : 'The editor returns to the last saved draft. This cannot be undone.'}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" onClick={() => setConfirmLose(null)} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Keep my edits</button>
            <button type="button" data-testid="button-confirm-lose-edits" onClick={() => { const m = confirmLose; setConfirmLose(null); if (m === 'reload') void reloadLatest(); else setDoc(loaded.draft); }} className="rounded-md bg-destructive px-3 py-2 text-sm font-semibold text-destructive-foreground">{confirmLose === 'reload' ? 'Reload and discard mine' : 'Discard changes'}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }}>
        <DialogContent className="max-w-md bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-primary">Remove "{deleting?.title}" from the Handout?</DialogTitle>
            <DialogDescription>
              {deleting && subtreeIds(doc.nodes, deleting.id).size > 1 ? `This also removes the ${subtreeIds(doc.nodes, deleting.id).size - 1} element(s) inside it. ` : ''}
              Only the layout changes. Uploaded files stay in Files, and nothing changes for students until you save and publish.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" onClick={() => setDeleting(null)} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Cancel</button>
            <button type="button" data-testid="button-confirm-remove-node" onClick={() => { if (deleting) setNodes((ns) => removeNode(ns, deleting.id)); setDeleting(null); }} className="rounded-md bg-destructive px-3 py-2 text-sm font-semibold text-destructive-foreground">Remove from layout</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmPublish} onOpenChange={(o) => { if (!o && busy !== 'publish') setConfirmPublish(false); }}>
        <DialogContent className="max-w-md bg-card">
          <DialogHeader>
            <DialogTitle className="font-display text-xl text-primary">Publish these page changes?</DialogTitle>
            <DialogDescription>Signed-in students can see the saved page layout right away. This does not publish file drafts: every linked file must already have a published version.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button type="button" onClick={() => setConfirmPublish(false)} disabled={busy === 'publish'} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Cancel</button>
            <button type="button" onClick={() => void doPublish()} disabled={busy === 'publish'} data-testid="button-confirm-publish-handout" className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">{busy === 'publish' && <Loader2 className="h-4 w-4 animate-spin" />}Publish page changes</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {addFileId && onFileConsumed && <HandoutFilePlacement key={addFileId} resource={resById.get(addFileId)} doc={doc} loading={files.isLoading} error={files.isError}
        onClose={onFileConsumed} onPlace={(resource, parentId) => {
          const next = placeHandoutFile(doc, resource, parentId);
          if (!next) { setErr({ text: 'Could not add the link. Check that its section still exists, the file is published and the page has fewer than 300 elements.', conflict: false }); onFileConsumed(); return; }
          setDoc(next);
          const added = next.nodes.slice(doc.nodes.length);
          setExpanded((s) => new Set([...s, ...added.map((n) => n.id), ...(parentId ? [parentId] : [])]));
          onFileConsumed();
          toast({ title: 'File link added to draft', description: 'Save the draft, then publish page changes when ready. The student page is unchanged.' });
        }} />}
      {picking && (
        <FilePicker actor={actor} resources={resources} loading={files.isLoading} storage={files.data?.storageConfigured ?? false}
          refetchFiles={async () => (await files.refetch()).data?.resources ?? []} onClose={() => setPicking(null)}
          onPick={(r) => {
            if (picking.replace) patchNode(picking.replace, { resourceId: r.id });
            else add('file', picking.parentId, { resourceId: r.id, title: r.title.slice(0, 200) });
            setPicking(null);
          }} />
      )}
    </div>
  );
}

type NodeCtx = {
  doc: HandoutDocument; expanded: Set<string>; resById: Map<string, CourseFileResource>;
  dragId: string | null; dragSub: Set<string>; drop: Drop | null;
  toggle: (id: string) => void; patch: (id: string, p: Partial<HandoutNode>) => void;
  add: (type: NodeType, parentId: string | null, extra?: Partial<HandoutNode>) => void;
  setPicking: (p: { parentId: string; replace?: string }) => void; setDeleting: (n: HandoutNode) => void;
  shift: (id: string, d: -1 | 1) => void; moveTo: (id: string, parentId: string | null) => void;
  startDrag: (e: DragEvent, id: string) => void; endDrag: () => void;
  tryDrop: (e: DragEvent, parentId: string | null, beforeId: string | null, key: string) => void; commitDrop: (e: DragEvent) => void;
};

function DropLine({ active }: { active: boolean }) {
  return <div aria-hidden className={cn('pointer-events-none h-1 origin-left rounded-full bg-accent transition-all duration-150', active ? 'my-1 scale-x-100 opacity-100' : 'h-0 scale-x-0 opacity-0')} />;
}

function DropZone({ ctx, parentId, label }: { ctx: NodeCtx; parentId: string | null; label: string }) {
  const k = `end:${parentId}`;
  return (
    <li onDragOver={(e) => ctx.tryDrop(e, parentId, null, k)} onDrop={ctx.commitDrop}
      className={cn('list-none rounded-lg border-2 border-dashed px-3 py-2 text-center text-xs transition', ctx.drop?.key === k ? 'border-accent bg-accent/10 text-accent' : 'border-border text-muted-foreground')}>{label}</li>
  );
}

function NodeItem({ node, ctx }: { node: HandoutNode; ctx: NodeCtx }) {
  const sibs = childrenOf(ctx.doc.nodes, node.parentId);
  const i = sibs.findIndex((s) => s.id === node.id);
  const next = sibs[i + 1]?.id ?? null;
  const container = isContainer(node.type);
  const kids = container ? childrenOf(ctx.doc.nodes, node.id) : [];
  const open = ctx.expanded.has(node.id);
  const Icon = ICON[node.type];
  const isDragged = ctx.dragSub.has(node.id);
  const beforeKey = `before:${node.id}`;
  const afterKey = `before:${next}:${node.parentId}`;
  const onOver = (e: DragEvent<HTMLLIElement>) => {
    if (!ctx.dragId || isDragged) return;
    const box = e.currentTarget.getBoundingClientRect();
    // Containers: only the header strip decides before/after, so the body can accept drops inside.
    const y = e.clientY - box.top;
    const upper = container ? y < 28 : y < box.height / 2;
    if (container && y > 56 && y < box.height - 16) return;
    if (upper) ctx.tryDrop(e, node.parentId, node.id, beforeKey);
    else ctx.tryDrop(e, node.parentId, next, afterKey);
  };
  const destinations = moveTargets(ctx.doc, node);
  const file = node.type === 'file' && node.resourceId ? ctx.resById.get(node.resourceId) : undefined;
  const fileLive = file ? !!activeVersion(file) : false;

  return (
    <li data-node={node.id} data-testid={`node-${node.id}`} onDragOver={onOver} onDrop={ctx.commitDrop}
      className={cn('list-none transition-opacity', isDragged && 'opacity-40')}>
      <DropLine active={ctx.drop?.key === beforeKey} />
      <div className={cn('group/node rounded-xl border bg-card transition-shadow',
        node.type === 'section' ? 'border-card-border shadow-sm' : node.type === 'chapter' ? 'border-border bg-background/60' : 'border-border',
        open && 'ring-2 ring-primary/15')}>
        <div className={cn('flex items-center gap-1.5 px-2 py-2', node.type === 'section' && 'border-b border-border py-3')}>
          <button type="button" draggable onDragStart={(e) => ctx.startDrag(e, node.id)} onDragEnd={ctx.endDrag} aria-label={`Drag ${node.title}`} data-testid={`handle-${node.id}`}
            className="grid h-8 w-6 shrink-0 cursor-grab touch-none place-items-center rounded text-muted-foreground transition hover:bg-secondary hover:text-primary active:cursor-grabbing"><GripVertical className="h-4 w-4" /></button>
          <Icon className={cn('h-4 w-4 shrink-0', node.type === 'section' ? 'text-primary' : 'text-accent')} />
          <button type="button" onClick={() => ctx.toggle(node.id)} className="min-w-0 flex-1 text-left" data-testid={`button-toggle-${node.id}`}>
            <span className={cn('block truncate', node.type === 'section' ? 'font-display text-xl font-semibold text-primary' : node.type === 'chapter' ? 'font-display text-lg font-semibold' : 'text-sm font-semibold')}>{node.title || <em className="text-destructive">Untitled</em>}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {TYPE_LABEL[node.type]}{container ? ` · ${kids.length} inside` : ''}
              {node.type === 'file' && (file ? ` · ${resourceCategory(file)}` : ' · choose a file')}
            </span>
          </button>
          {node.type === 'file' && file && !fileLive && <Link href="/files" data-testid={`link-pending-${node.id}`} className="hidden rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent hover:underline sm:inline">Pending in Files</Link>}
          <div className="flex shrink-0 items-center">
            <button type="button" data-shift={`${node.id}:-1`} aria-label={`Move ${node.title} up`} disabled={i === 0} onClick={() => ctx.shift(node.id, -1)} className="grid h-8 w-7 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-primary disabled:opacity-25"><ArrowUp className="h-3.5 w-3.5" /></button>
            <button type="button" data-shift={`${node.id}:1`} aria-label={`Move ${node.title} down`} disabled={i === sibs.length - 1} onClick={() => ctx.shift(node.id, 1)} className="grid h-8 w-7 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-primary disabled:opacity-25"><ArrowDown className="h-3.5 w-3.5" /></button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><button type="button" aria-label={`More actions for ${node.title}`} data-testid={`button-menu-${node.id}`} className="grid h-8 w-7 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-primary"><MoreHorizontal className="h-4 w-4" /></button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={() => ctx.toggle(node.id)}><Pencil className="mr-2 h-3.5 w-3.5" />{open ? 'Close editor' : 'Edit'}</DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger disabled={!destinations.length}><FolderInput className="mr-2 h-3.5 w-3.5" />Move to</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                    {destinations.map((d) => <DropdownMenuItem key={d.id ?? 'top'} onSelect={() => ctx.moveTo(node.id, d.id)}>{d.label}</DropdownMenuItem>)}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => ctx.setDeleting(node)} className="text-destructive focus:text-destructive"><Trash2 className="mr-2 h-3.5 w-3.5" />Remove from Handout</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {open && <NodeForm node={node} ctx={ctx} file={file} fileLive={fileLive} />}

        {container && (
          <div className={cn('space-y-2 px-3 pb-3', node.type === 'section' ? 'pt-3' : 'pt-1')}>
            <ol className="space-y-2">
              {kids.map((k) => <NodeItem key={k.id} node={k} ctx={ctx} />)}
              {ctx.dragId && !isDragged && canDropInto(ctx, node) && <DropZone ctx={ctx} parentId={node.id} label={`Drop at the end of ${node.title}`} />}
            </ol>
            <AddMenu node={node} ctx={ctx} />
          </div>
        )}
      </div>
      {!next && <DropLine active={ctx.drop?.key === afterKey} />}
    </li>
  );
}

function canDropInto(ctx: NodeCtx, parent: HandoutNode) {
  const d = ctx.dragId ? ctx.doc.nodes.find((n) => n.id === ctx.dragId) : undefined;
  return !!d && canParent(d.type, parent.type);
}

function moveTargets(doc: HandoutDocument, node: HandoutNode): { id: string | null; label: string }[] {
  const sub = subtreeIds(doc.nodes, node.id);
  if (node.type === 'section') return [{ id: null, label: 'End of the Handout' }];
  const out: { id: string | null; label: string }[] = [];
  for (const s of childrenOf(doc.nodes, null)) {
    if (canParent(node.type, 'section') && s.id !== node.parentId) out.push({ id: s.id, label: s.title });
    if (node.type !== 'chapter') for (const c of childrenOf(doc.nodes, s.id)) if (c.type === 'chapter' && !sub.has(c.id) && c.id !== node.parentId) out.push({ id: c.id, label: `${s.title} › ${c.title}` });
  }
  return out;
}

function AddMenu({ node, ctx }: { node: HandoutNode; ctx: NodeCtx }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" data-testid={`button-add-in-${node.id}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground transition hover:bg-primary/5 hover:text-primary"><Plus className="h-3.5 w-3.5" />Add to {node.type}<ChevronDown className="h-3 w-3" /></button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">Add to {node.title}</DropdownMenuLabel>
        {node.type === 'section' && <DropdownMenuItem onSelect={() => ctx.add('chapter', node.id)}><Heading2 className="mr-2 h-3.5 w-3.5" />Chapter</DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => ctx.add('text', node.id)}><Type className="mr-2 h-3.5 w-3.5" />Text</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => ctx.add('chatbot', node.id)}><MessageCircleQuestion className="mr-2 h-3.5 w-3.5" />AI chatbot</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => ctx.setPicking({ parentId: node.id })}><FileText className="mr-2 h-3.5 w-3.5" />File</DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger><BookOpen className="mr-2 h-3.5 w-3.5" />Course collection</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {(Object.keys(COLLECTION_LINKS) as HandoutNodeCollection[]).map((c) => (
              <DropdownMenuItem key={c} onSelect={() => ctx.add('collection', node.id, { collection: c, title: COLLECTION_LINKS[c].label })}>{COLLECTION_LINKS[c].label}</DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NodeForm({ node, ctx, file, fileLive }: { node: HandoutNode; ctx: NodeCtx; file?: CourseFileResource; fileLive: boolean }) {
  const bodyLabel = node.type === 'chatbot' ? 'Purpose and instructions' : node.type === 'text' ? 'Text (Markdown and LaTeX)' : node.type === 'file' || node.type === 'collection' ? 'Short note shown under the link' : 'Introduction (optional)';
  return (
    <div className="animate-in fade-in slide-in-from-top-1 space-y-3 border-t border-dashed border-border px-4 py-3 duration-200">
      <label className="block">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Title</span>
        <input data-title-input={node.id} value={node.title} maxLength={200} onChange={(e) => ctx.patch(node.id, { title: e.target.value })} data-testid={`input-node-title-${node.id}`}
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
      </label>
      <label className="block">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{bodyLabel}</span>
        <textarea value={node.body} maxLength={10000} rows={node.type === 'text' ? 6 : 3} onChange={(e) => ctx.patch(node.id, { body: e.target.value })} data-testid={`input-node-body-${node.id}`}
          placeholder={node.type === 'chatbot' ? 'e.g. Run a definitions self-check, guide a proof outline, or give feedback on reasoning. Set the activity, response format and language here.' : undefined}
          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-[13px] outline-none [field-sizing:content] focus:border-primary" />
      </label>
      {node.type === 'chatbot' && (
        <p className="rounded-lg bg-primary/5 p-2.5 text-xs text-muted-foreground">Define this assistant's teaching purpose and how it should respond. These instructions are visible to students and take effect after publishing. Course-source and academic-integrity rules still apply; each student's chat stays private.</p>
      )}
      {node.type === 'file' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {file ? (
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold', fileLive ? 'bg-[hsl(var(--sage))]/15 text-[hsl(var(--sage))]' : 'bg-accent/15 text-accent')}>
              {fileLive ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}{file.title} · {fileLive ? 'published version' : 'no published version yet'}
            </span>
          ) : <span className="text-destructive">No file selected, or it was removed from Files.</span>}
          <button type="button" onClick={() => ctx.setPicking({ parentId: node.parentId ?? '', replace: node.id })} className="font-semibold text-primary underline">Change file</button>
          {file && !fileLive && <Link href="/files" className="font-semibold text-accent underline">Prepare and publish in Files</Link>}
        </div>
      )}
      {node.type === 'collection' && (
        <select value={node.collection} onChange={(e) => ctx.patch(node.id, { collection: e.target.value as HandoutNodeCollection })} data-testid={`select-collection-${node.id}`}
          className="rounded-md border border-input bg-background px-2 py-1.5 text-sm">
          {(Object.keys(COLLECTION_LINKS) as HandoutNodeCollection[]).map((c) => <option key={c} value={c}>{COLLECTION_LINKS[c].label}</option>)}
        </select>
      )}
    </div>
  );
}

function FilePicker({ actor, resources, loading, storage, onPick, onClose, refetchFiles }: {
  actor: string; resources: CourseFileResource[]; loading: boolean; storage: boolean;
  onPick: (r: CourseFileResource) => void; onClose: () => void; refetchFiles: () => Promise<CourseFileResource[]>;
}) {
  const [filter, setFilter] = useState('');
  const [uploading, setUploading] = useState(false);
  const aborters = useRef(new Set<AbortController>());
  useEffect(() => { const s = aborters.current; return () => { s.forEach((a) => a.abort()); }; }, []);
  const list = resources.filter((r) => `${r.title} ${r.description} ${resourceCategory(r)}`.toLowerCase().includes(filter.toLowerCase()));
  if (uploading) return (
    <UploadDialog actor={actor} target={null} resources={resources} aborters={aborters.current} onActive={() => undefined}
      doneNote="Added to this Handout as a draft link. PDFs still need indexing, your review and publishing in Files before students can open them."
      onClose={() => setUploading(false)}
      onDone={async (v, category) => {
        const fresh = await refetchFiles().catch(() => [] as CourseFileResource[]);
        const real = fresh.find((r) => r.id === v.resourceId && !r.deleted);
        if (real) { onPick(real); return; }
        onPick({ id: v.resourceId, title: v.title, description: v.description, kind: 'attachment', category, builtin: false, revision: 1, viewHref: v.viewHref, deleted: false, activeVersionId: null, versions: [v] });
      }} />
  );
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-lg bg-card">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl text-primary">Add a file</DialogTitle>
          <DialogDescription>Pick a course file or upload a new one. Students only see files with a published version.</DialogDescription>
        </DialogHeader>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter files" data-testid="input-file-filter" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
        <ul className="max-h-[50dvh] divide-y divide-dashed divide-border overflow-y-auto rounded-lg border border-border">
          {loading && [0, 1, 2].map((i) => <li key={i} className="h-12 animate-pulse bg-muted/40" />)}
          {!loading && list.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">No files match.</li>}
          {list.map((r) => {
            const live = !!activeVersion(r);
            return (
              <li key={r.id}>
                <button type="button" onClick={() => onPick(r)} data-testid={`button-pick-${r.id}`} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-secondary/60">
                  <FileText className="h-4 w-4 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{r.title}</span><span className="block truncate text-xs text-muted-foreground">{resourceCategory(r)}</span></span>
                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider', live ? 'bg-[hsl(var(--sage))]/15 text-[hsl(var(--sage))]' : 'bg-accent/15 text-accent')}>{live ? 'Live' : 'Pending'}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <DialogFooter className="gap-2 sm:justify-between">
          <button type="button" onClick={() => setUploading(true)} disabled={!storage} data-testid="button-upload-from-handout" className="inline-flex items-center gap-1.5 rounded-md border border-primary px-3 py-2 text-sm font-semibold text-primary disabled:opacity-40"><CloudUpload className="h-4 w-4" />Upload new file</button>
          <button type="button" onClick={onClose} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Cancel</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditorSkeleton(): ReactNode {
  return <div className="space-y-3" data-testid="status-handout-editor-loading">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl border border-card-border bg-card/70" />)}</div>;
}
