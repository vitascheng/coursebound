import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { usePublishClassUpdate, getGetClassUpdateQueryKey, type ClassUpdate } from '@workspace/api-client-react';
import { AlertTriangle, CheckCircle2, ChevronDown, Eye, Link2, Megaphone, PenLine, RotateCcw, Trash2 } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ClassUpdateMarkdown } from '@/components/class-update-markdown';
import {
  CLASS_UPDATE_MAX, LINKABLE_MATERIALS, PREVIEW_ONLY_MATERIALS, classUpdateDraftKey, classUpdateQueryKey, httpStatus, safeLink, unsafeLinks, useClassUpdateQuery,
} from '@/lib/class-update';
import { errorText } from '@/lib/app-state';
import { cn } from '@/lib/utils';
import { rebaseUpdateDraft, type ClassUpdateDraft as Draft } from '@/lib/class-update-draft';

export function InstructorClassUpdate({ active }: { active: boolean }) {
  const qc = useQueryClient();
  const { q, gate, data, userId } = useClassUpdateQuery(active);
  const publish = usePublishClassUpdate();
  const userRef = useRef(userId);
  userRef.current = userId;

  const readDraft = () => (userId ? qc.getQueryData<Draft>(classUpdateDraftKey(userId)) ?? null : null);
  const [draft, setDraftState] = useState<Draft | null>(readDraft);
  const currentDraft = useRef(draft);
  currentDraft.current = draft;
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [confirm, setConfirm] = useState<'publish' | 'clear' | null>(null);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error' | 'conflict'; text: string } | null>(null);
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkErr, setLinkErr] = useState<string | null>(null);
  const [materialId, setMaterialId] = useState('');
  const [linksOpen, setLinksOpen] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Session memory only. A transient access-gate remount must not expire a
    // draft; the access provider removes this prefix on real account changes.
    qc.setQueryDefaults(['/api/classroom/update-draft'], { gcTime: Infinity });
  }, [qc]);

  const setDraft = (d: Draft | null) => {
    currentDraft.current = d;
    setDraftState(d);
    if (userId) { if (d) qc.setQueryData(classUpdateDraftKey(userId), d); else qc.removeQueries({ queryKey: classUpdateDraftKey(userId), exact: true }); }
  };
  const setDraftRef = useRef(setDraft);
  setDraftRef.current = setDraft;

  // Account switch: drop in-memory draft immediately.
  const draftOwner = useRef(userId);
  useEffect(() => {
    if (draftOwner.current !== userId) { draftOwner.current = userId; setDraftState(userId ? qc.getQueryData<Draft>(classUpdateDraftKey(userId)) ?? null : null); setStatus(null); }
  }, [userId, qc]);

  // Initialise or follow the server only while the draft is clean.
  useEffect(() => {
    if (!data) return;
    const d = draft;
    if (!d) { setDraftRef.current({ body: data.body, baseBody: data.body, baseVersion: data.version }); return; }
    if (d.body === d.baseBody && d.baseVersion !== data.version) setDraftRef.current({ body: data.body, baseBody: data.body, baseVersion: data.version });
  }, [data, draft]);

  if (!active) return null;
  if (gate !== 'ready') {
    return <Card><p className="text-sm text-muted-foreground">{gate === 'offline' ? 'Class updates need the online server.' : gate === 'unverified' ? 'Your instructor access could not be verified.' : 'Checking your access...'}</p></Card>;
  }
  if (q.isLoading || (!draft && data)) {
    return <Card><div className="space-y-3" data-testid="status-update-loading"><div className="h-4 w-40 animate-pulse rounded bg-muted" /><div className="h-40 animate-pulse rounded-lg bg-muted" /></div></Card>;
  }
  if (!draft) {
    return (
      <Card>
        <p role="alert" data-testid="text-update-load-error" className="text-sm text-destructive">Could not load the current class update{q.error ? `: ${errorText(q.error)}` : ''}.</p>
        <button type="button" data-testid="button-retry-update-load" onClick={() => void q.refetch()} className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold hover:border-primary"><RotateCcw className="h-3.5 w-3.5" />Retry</button>
      </Card>
    );
  }

  const dirty = draft.body !== draft.baseBody;
  const remoteNewer = !!data && data.version !== draft.baseVersion;
  const over = draft.body.length > CLASS_UPDATE_MAX;
  const bad = unsafeLinks(draft.body);
  const isClear = draft.body.trim() === '';
  const canSubmit = !!data && !q.isError && !publish.isPending && !over && bad.length === 0 && (dirty || remoteNewer) && !(isClear && !draft.baseBody.trim() && !remoteNewer);

  const edit = (body: string) => { if (publish.isPending) return; setStatus(null); setDraft({ ...draft, body }); };
  const insert = (snippet: string) => {
    if (publish.isPending) return;
    const el = areaRef.current;
    const start = el?.selectionStart ?? draft.body.length;
    const end = el?.selectionEnd ?? draft.body.length;
    const next = draft.body.slice(0, start) + snippet + draft.body.slice(end);
    edit(next);
    setTab('write');
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(start + snippet.length, start + snippet.length); } });
  };
  const esc = (s: string) => s.replace(/[[\]\\]/g, '\\$&');
  const addWebLink = () => {
    if (publish.isPending) return;
    const link = safeLink(linkUrl);
    if (!link || !link.external) { setLinkErr('Enter a full http:// or https:// address.'); return; }
    setLinkErr(null);
    insert(`[${esc(linkText.trim() || link.href)}](<${link.href}>)`);
    setLinkText(''); setLinkUrl('');
  };
  const addMaterial = () => {
    if (publish.isPending) return;
    const m = LINKABLE_MATERIALS.find((x) => x.id === materialId);
    if (!m) return;
    insert(`[${esc(m.title)}](${m.href})`);
    setMaterialId('');
  };

  const submit = (body: string) => {
    if (publish.isPending || q.isError || !data) return;
    const owner = userId;
    const retainedDraft = draft.body;
    setConfirm(null); setStatus(null);
    publish.mutate({ data: { body, expectedVersion: draft.baseVersion } }, {
      onSuccess: (saved: ClassUpdate) => {
        if (!owner || userRef.current !== owner) return;
        qc.setQueryData(classUpdateQueryKey(owner), saved);
        void qc.invalidateQueries({ queryKey: getGetClassUpdateQueryKey() });
        setDraft({ body: body === '' ? retainedDraft : saved.body, baseBody: saved.body, baseVersion: saved.version });
        setStatus({ tone: 'ok', text: saved.body.trim() ? 'Published. Students will see it within about 20 seconds.' : 'Published update cleared. Your draft is kept; students will see the change within about 20 seconds.' });
      },
      onError: (e) => {
        if (!owner || userRef.current !== owner) return;
        if (httpStatus(e) === 409) setStatus({ tone: 'conflict', text: 'Someone published a newer version while you were editing. Your draft is kept.' });
        else setStatus({ tone: 'error', text: `Could not publish: ${errorText(e)}. Your draft is kept.` });
      },
    });
  };
  const reloadLatest = async (replace: boolean) => {
    if (publish.isPending) return;
    const requested = draft;
    const r = await q.refetch();
    const latest = r.data;
    if (r.isError || !latest || userRef.current !== userId) { setStatus({ tone: 'error', text: 'Could not load the latest version. Try again.' }); return; }
    const current = currentDraft.current;
    if (!current) return;
    const rebased = rebaseUpdateDraft(current, requested, latest, replace);
    if (!rebased) { setStatus({ tone: 'error', text: 'You edited the draft while the latest version was loading. Those edits are kept; choose again when ready.' }); return; }
    setDraft(rebased);
    setStatus({ tone: 'ok', text: replace ? 'Loaded the latest published version.' : 'Your draft now builds on the latest version. Review the preview, then publish.' });
  };

  const tabBtn = (id: 'write' | 'preview', label: string, Icon: typeof Eye) => (
    <button type="button" role="tab" aria-selected={tab === id} data-testid={`button-update-${id}`} onClick={() => setTab(id)}
      className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', tab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
      <Icon className="h-3.5 w-3.5" />{label}
    </button>
  );

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <h2 className="font-display text-xl font-semibold text-primary">Post a class update</h2>
            <p className="mt-1 text-[15px] leading-relaxed text-muted-foreground">One short announcement shown to every signed-in student above their Reasoning workspace. Publishing replaces the current one. Markdown is supported; HTML and images are not.</p>
          </div>
          <p data-testid="status-update-published" className="text-sm text-muted-foreground">
            {q.isError ? 'Published status unavailable' : data?.body.trim() ? <>Students see version {data.version}{data.updatedAt ? `, posted ${new Date(data.updatedAt).toLocaleString()}` : ''}</> : 'Nothing published yet'}
            {dirty && <span className="ml-2 font-medium text-accent">Unpublished edits</span>}
          </p>
        </div>

        {q.isError && <p role="alert" className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">Could not refresh the published version. Your draft is kept; publishing is paused. <button type="button" onClick={() => void q.refetch()} className="font-semibold underline">Retry</button></p>}

        {remoteNewer && dirty && status?.tone !== 'conflict' && (
          <div data-testid="notice-update-newer" className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-accent/40 bg-accent/10 p-2 text-xs">
            <AlertTriangle className="h-3.5 w-3.5 text-accent" />A newer version was published elsewhere. Your edits are untouched.
            <button type="button" onClick={() => void reloadLatest(true)} className="ml-auto font-semibold text-primary hover:underline">Discard mine and load it</button>
          </div>
        )}

        <div role="tablist" aria-label="Editor view" className="mt-4 inline-flex gap-1 rounded-lg border border-border bg-background p-1">
          {tabBtn('write', 'Write', PenLine)}{tabBtn('preview', 'Preview', Eye)}
        </div>

        {tab === 'write' ? (
          <textarea ref={areaRef} data-testid="input-class-update" value={draft.body} onChange={(e) => edit(e.target.value)} rows={10} disabled={publish.isPending}
            aria-label="Class update text (Markdown)" aria-describedby="update-count"
            placeholder="e.g. Problem set 4 is due Friday. Review [Lecture slides](/materials?collection=slides) before recitation."
            className="mt-3 w-full resize-y rounded-xl border border-input bg-background p-3 font-mono text-[15px] leading-relaxed outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10" />
        ) : (
          <div data-testid="preview-class-update" className="margin-rule mt-3 flex min-h-[10rem] items-start gap-3 rounded-xl border border-card-border bg-card/80 px-4 py-3 text-sm">
            <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            <div className="min-w-0 flex-1"><span className="font-semibold text-accent">Update: </span>
              {draft.body.trim() ? <ClassUpdateMarkdown source={draft.body} /> : <span className="text-muted-foreground">No update from your instructor right now.</span>}
            </div>
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span id="update-count" data-testid="text-update-count" className={cn(over ? 'font-semibold text-destructive' : 'text-muted-foreground')}>{draft.body.length.toLocaleString()} / {CLASS_UPDATE_MAX.toLocaleString()} characters</span>
          {bad.length > 0 && <span role="alert" data-testid="text-update-bad-links" className="text-destructive">Unsupported link{bad.length > 1 ? 's' : ''}: {bad.slice(0, 3).join(', ')}. Use http(s) or a course path starting with /.</span>}
        </div>

        <div className="mt-3">
          <button type="button" data-testid="button-toggle-update-links" aria-expanded={linksOpen} aria-controls="update-link-tools" onClick={() => setLinksOpen((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-primary transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Link2 className="h-4 w-4" />Insert a link<ChevronDown className={cn('h-4 w-4 transition-transform duration-200', linksOpen && 'rotate-180')} />
          </button>
          <div id="update-link-tools" hidden={!linksOpen} className="mt-2 grid gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-border bg-background/60 p-4">
          <h3 className="text-sm font-semibold">Link a course resource</h3>
          <label className="mt-2 block text-xs text-muted-foreground" htmlFor="update-material">Inserts a link at the cursor</label>
          <select id="update-material" data-testid="select-update-material" value={materialId} onChange={(e) => setMaterialId(e.target.value)}
            className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm">
            <option value="">Choose a resource...</option>
            {LINKABLE_MATERIALS.map((m) => <option key={m.id} value={m.id}>{m.kind}: {m.title}</option>)}
            {PREVIEW_ONLY_MATERIALS.length > 0 && (
              <optgroup label="Preview-only videos (cannot be linked)">
                {PREVIEW_ONLY_MATERIALS.map((m) => <option key={m.id} value={m.id} disabled>{m.title} (preview only)</option>)}
              </optgroup>
            )}
          </select>
          <button type="button" data-testid="button-insert-material" disabled={!materialId} onClick={addMaterial}
            className="mt-2 w-full rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-50">Insert resource link</button>
        </div>
        <div className="rounded-lg border border-border bg-background/60 p-4">
          <h3 className="text-sm font-semibold">Link a web page</h3>
          <input data-testid="input-link-text" value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="Link text (optional)" aria-label="Link text"
            className="mt-2 w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm" />
          <input data-testid="input-link-url" value={linkUrl} onChange={(e) => { setLinkUrl(e.target.value); setLinkErr(null); }} placeholder="https://..." aria-label="Link address" inputMode="url"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addWebLink(); } }}
            className="mt-2 w-full rounded-md border border-input bg-background px-2 py-1.5 font-mono text-sm" />
          {linkErr && <p role="alert" className="mt-1 text-xs text-destructive">{linkErr}</p>}
          <button type="button" data-testid="button-insert-link" disabled={!linkUrl.trim()} onClick={addWebLink}
            className="mt-2 w-full rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-50">Insert web link</button>
          <p className="mt-3 text-xs text-muted-foreground">File upload is not available here. To share a new document, host it elsewhere and paste its address, or link one of the existing course resources above.</p>
        </div>
          </div>
        </div>
        <div aria-live="polite" className="mt-3 text-sm">
          {publish.isPending && <p className="text-muted-foreground">Publishing...</p>}
          {status?.tone === 'ok' && <p data-testid="text-update-status" className="flex items-center gap-1.5 text-[hsl(var(--sage))]"><CheckCircle2 className="h-4 w-4" />{status.text}</p>}
          {status?.tone === 'error' && <p role="alert" data-testid="text-update-error" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-destructive">{status.text}</p>}
          {status?.tone === 'conflict' && (
            <div role="alert" data-testid="text-update-conflict" className="rounded-md border border-accent/40 bg-accent/10 p-3">
              <p>{status.text}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" data-testid="button-update-keep-mine" onClick={() => void reloadLatest(false)} className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Keep my draft on top of latest</button>
                <button type="button" data-testid="button-update-load-latest" onClick={() => void reloadLatest(true)} className="rounded-md border border-border bg-card px-3 py-1 text-xs font-semibold">Discard mine and load latest</button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" data-testid="button-publish-update" disabled={!canSubmit || isClear} onClick={() => setConfirm('publish')}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95 disabled:opacity-50"><Megaphone className="h-4 w-4" />Publish update</button>
          <button type="button" data-testid="button-clear-update" disabled={q.isError || publish.isPending || (!data?.body.trim() && !draft.body)} onClick={() => { if (data?.body.trim()) setConfirm('clear'); else edit(''); }}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3.5 py-2 text-sm font-semibold transition hover:border-destructive hover:text-destructive disabled:opacity-50"><Trash2 className="h-4 w-4" />Clear for students</button>
          {dirty && <button type="button" data-testid="button-discard-update" disabled={publish.isPending} onClick={() => { setStatus(null); setDraft({ ...draft, body: draft.baseBody }); }} className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground disabled:opacity-50">Discard edits</button>}
        </div>
      </Card>


      <AlertDialog open={confirm !== null} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === 'clear' ? 'Clear the class update?' : 'Publish this update?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === 'clear' ? 'Students will see "No update" instead of the current announcement.' : 'Every signed-in student will see this above their Reasoning workspace. It replaces the current update.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-publish">Cancel</AlertDialogCancel>
            <AlertDialogAction data-testid="button-confirm-publish" onClick={() => submit(confirm === 'clear' ? '' : draft.body)}>{confirm === 'clear' ? 'Clear update' : 'Publish'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <section className="rounded-xl border border-card-border bg-card p-5 shadow-sm">{children}</section>;
}
