import { useEffect, useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  useSaveCourseFilePage, useProposeCourseFilePageEdit,
  type CourseFilePage, type CourseFileVersion, type CourseFilePageEditResult, type CourseFilePageEditProposal,
} from '@workspace/api-client-react';
import { AlertTriangle, Check, Eye, Loader2, Lock, PencilLine, RotateCcw, Save, Sparkles, X } from 'lucide-react';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { MathMarkdown } from '@/components/math-markdown';
import { conflictText } from '@/lib/course-files';
import { statusOf } from '@/lib/tutor-topics';
import { cn } from '@/lib/utils';

const draftSchema = z.object({ markdown: z.string().min(1, 'The page cannot be empty.').max(60000, 'Keep the page under 60,000 characters.').refine(value => !!value.trim(), 'The page cannot be empty.') });
const askSchema = z.object({ instruction: z.string().trim().min(1, 'Describe the change you want.').max(3000, 'Keep the instruction under 3,000 characters.') });

export type PageEditorState = { dirty: boolean; busy: boolean; proposalPending: boolean };

type Proposal = CourseFilePageEditProposal & { instruction: string; input: string; revision: number };
type Ticket = { seq: number; actor: string; page: number; revision: number; input: string };

export function CourseFilePageEditor({ actor, version, page, onState, onChanged, onSaved, onReloadLatest }: {
  actor: string; version: CourseFileVersion; page: CourseFilePage;
  onState: (s: PageEditorState) => void;
  /** Content changed locally (edit, AI apply, save): human verification must be redone. */
  onChanged: () => void;
  onSaved: (r: CourseFilePageEditResult) => void;
  /** Asks the parent to reload the latest version/page, with its own discard confirmation. */
  onReloadLatest: () => void;
}) {
  const formId = useId();
  const locked = version.status === 'published' || version.status === 'archived' || version.status === 'indexing' || version.status === 'pending_upload';
  const [aiChecks, setAiChecks] = useState<string[]>([]);
  const [baseline, setBaseline] = useState(page.markdown);
  const baselineRevision = useRef(page.versionRevision ?? version.revision);
  const [view, setView] = useState<'split' | 'edit' | 'preview'>('split');
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<{ text: string; conflict: boolean } | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const form = useForm<z.infer<typeof draftSchema>>({ resolver: zodResolver(draftSchema), defaultValues: { markdown: page.markdown } });
  const ask = useForm<z.infer<typeof askSchema>>({ resolver: zodResolver(askSchema), defaultValues: { instruction: '' } });
  const draft = form.watch('markdown');
  const dirty = draft !== baseline || aiChecks.length > 0;

  const save = useSaveCourseFilePage();
  const propose = useProposeCourseFilePageEdit();
  const saveRef = useRef(save.mutateAsync); saveRef.current = save.mutateAsync;
  const proposeRef = useRef(propose.mutateAsync); proposeRef.current = propose.mutateAsync;
  const [aiRunning, setAiRunning] = useState(false);
  const seq = useRef(0);
  const ticketRef = useRef<Ticket | null>(null);
  useEffect(() => () => { seq.current += 1; ticketRef.current = null; }, []);

  // Routine refetches never touch an edited draft; only a clean editor follows the server.
  useEffect(() => {
    const incomingRevision = page.versionRevision ?? version.revision;
    if (!dirty && !proposal && !aiRunning && incomingRevision >= baselineRevision.current
      && (incomingRevision > baselineRevision.current || page.markdown !== baseline)) {
      setBaseline(page.markdown);
      baselineRevision.current = incomingRevision;
      form.reset({ markdown: page.markdown });
    }
  }, [page.markdown, page.versionRevision, version.revision, dirty, proposal, aiRunning, baseline, form]);

  const busy = save.isPending || aiRunning;
  const stateRef = useRef(onState); stateRef.current = onState;
  useEffect(() => { stateRef.current({ dirty, busy, proposalPending: !!proposal }); }, [dirty, busy, proposal]);
  const changedRef = useRef(onChanged); changedRef.current = onChanged;

  const onSave = form.handleSubmit(async ({ markdown }) => {
    if (locked || proposal || aiRunning || save.isPending) return;
    setSaveErr(null);
    try {
      const r = await saveRef.current({ id: version.id, page: page.page, data: { expectedAccountId: actor, expectedRevision: baselineRevision.current, markdown, ...(aiChecks.length ? { checks: aiChecks.slice(0, 30).map((c) => c.slice(0, 1000)) } : {}) } });
      setAiChecks([]);
      setBaseline(r.page.markdown);
      baselineRevision.current = r.version.revision;
      form.reset({ markdown: r.page.markdown });
      setSavedAt(Date.now());
      changedRef.current();
      onSaved(r);
    } catch (e) {
      setSaveErr({ text: conflictText(e), conflict: statusOf(e) === 409 });
    }
  });

  const onAsk = ask.handleSubmit(async ({ instruction }) => {
    if (locked || aiRunning || save.isPending) return;
    const input = form.getValues('markdown');
    const t: Ticket = { seq: ++seq.current, actor, page: page.page, revision: baselineRevision.current, input };
    ticketRef.current = t;
    setAiErr(null); setAiNote(null); setProposal(null); setAiRunning(true);
    try {
      const res = await proposeRef.current({ id: version.id, page: t.page, data: { expectedAccountId: t.actor, expectedRevision: t.revision, markdown: t.input, instruction: instruction.trim() } });
      const cur = ticketRef.current;
      if (!cur || cur.seq !== t.seq) return; // superseded or unmounted
      if (form.getValues('markdown') !== t.input) {
        setAiNote('You edited the page while the AI was working, so its suggestion was set aside. Your text is unchanged. Ask again to get a suggestion for the current draft.');
        return;
      }
      setProposal({ ...res, instruction: instruction.trim(), input: t.input, revision: t.revision });
    } catch (e) {
      if (ticketRef.current?.seq === t.seq) setAiErr(`${conflictText(e)} Your draft was not changed.`);
    } finally {
      if (ticketRef.current?.seq === t.seq) { ticketRef.current = null; setAiRunning(false); }
    }
  });

  const cancelAi = () => { seq.current += 1; ticketRef.current = null; setAiRunning(false); setAiNote('AI result dismissed. Your draft was not changed.'); };
  const apply = () => {
    if (!proposal) return;
    if (form.getValues('markdown') !== proposal.input || baselineRevision.current !== proposal.revision || version.revision !== proposal.revision) {
      setProposal(null);
      setAiNote('The page changed after this suggestion was requested. Your draft is unchanged; ask again for the latest text.');
      return;
    }
    form.setValue('markdown', proposal.markdown, { shouldDirty: true, shouldValidate: true });
    setAiChecks((c) => [...new Set([...c, ...proposal.checks])].slice(0, 30));
    setProposal(null); ask.reset({ instruction: '' });
    setAiNote('Suggestion applied to your draft. Check it, then Save page.');
    changedRef.current();
  };
  const discardProposal = () => { setProposal(null); setAiNote('Suggestion discarded. Your draft was not changed.'); };
  const revert = () => { form.reset({ markdown: baseline }); setAiChecks([]); setSaveErr(null); };

  if (locked) {
    return (
      <div className="space-y-2" data-testid="status-page-locked">
        <p className="flex items-start gap-1.5 rounded-md bg-secondary px-2 py-1.5 text-[11px] text-muted-foreground"><Lock className="mt-0.5 h-3 w-3 shrink-0" />{version.status === 'published' || version.status === 'archived' ? 'This saved version is kept unchanged for existing citations. Return to Files and choose Edit content on the live PDF to create or continue an editing draft. No re-upload is needed.' : 'Pages cannot be edited while this file is still being prepared.'}</p>
        <MathMarkdown source={page.markdown} compact />
      </div>
    );
  }

  const status = save.isPending ? 'Saving' : aiRunning ? 'AI working' : proposal ? 'Suggestion to review' : dirty ? 'Unsaved edits' : savedAt ? 'Saved' : 'No changes';

  return (
    <div className="space-y-3">
      <div data-testid="page-editor-toolbar" className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card py-2">
        <div className="flex flex-wrap items-center gap-2">
        <span data-testid="status-page-editor" role="status" aria-live="polite"
          className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
            dirty || proposal ? 'bg-accent/15 text-accent' : savedAt ? 'bg-[hsl(var(--sage))]/15 text-[hsl(var(--sage))]' : 'bg-secondary text-muted-foreground')}>
          {status}{!dirty && !busy && !proposal && ` · rev ${version.revision}`}
        </span>
        <button type="submit" form={formId} disabled={!dirty || busy || !!proposal} data-testid="button-save-page" aria-label={`Save page ${page.page}`}
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition active:scale-95 disabled:opacity-40">
          {save.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}Save page {page.page}
        </button>
        <button type="button" onClick={revert} disabled={!dirty || busy} data-testid="button-revert-page" className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold hover:border-primary disabled:opacity-40"><RotateCcw className="h-3 w-3" />Revert to saved</button>
        </div>
        <div role="radiogroup" aria-label="Editor layout" className="flex gap-0.5 rounded-md border border-border bg-background p-0.5">
          {([['edit', 'Edit', PencilLine], ['split', 'Both', null], ['preview', 'Preview', Eye]] as const).map(([k, label, Icon]) => (
            <button key={k} type="button" role="radio" aria-checked={view === k} data-testid={`radio-editor-view-${k}`} onClick={() => setView(k)}
              className={cn('inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold', view === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground', k === 'split' && 'hidden xl:inline-flex')}>
              {Icon && <Icon className="h-3 w-3" />}{label}
            </button>
          ))}
        </div>
      </div>

      <Form {...form}>
        <form id={formId} onSubmit={(e) => { e.preventDefault(); void onSave(); }} className={cn('grid gap-3', view === 'split' && 'xl:grid-cols-2')}>
          <div className={cn(view === 'preview' && 'hidden')}>
            <FormField control={form.control} name="markdown" render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Page {page.page} · Markdown and LaTeX</FormLabel>
                <FormControl>
                  <textarea {...field} spellCheck={false} rows={24} maxLength={60000} readOnly={save.isPending}
                    onChange={(e) => { field.onChange(e); setSaveErr(null); changedRef.current(); }}
                    data-testid="input-page-markdown" aria-label={`Typeset content for page ${page.page}`}
                    className="h-[clamp(24rem,58dvh,56rem)] min-h-[24rem] w-full resize-y rounded-lg border border-input bg-background px-4 py-3 font-mono text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />
          </div>
          <div className={cn(view === 'edit' && 'hidden')}>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Rendered preview</p>
            <div data-testid="preview-page-draft" className="mt-2 h-[clamp(24rem,58dvh,56rem)] min-h-[24rem] overflow-y-auto rounded-lg border border-dashed border-border bg-card p-4">
              {draft.trim() ? <MathMarkdown source={draft} compact /> : <p className="text-xs text-muted-foreground">Nothing to preview.</p>}
            </div>
          </div>
          {(proposal || savedAt) && <div className={cn('flex flex-wrap items-center gap-2', view === 'split' && 'xl:col-span-2')}>
            {proposal && <span className="text-[11px] text-accent">Apply or discard the AI suggestion before saving.</span>}
            {savedAt && !dirty && <span data-testid="status-page-saved" className="inline-flex items-center gap-1 text-[11px] text-[hsl(var(--sage))]"><Check className="h-3 w-3" />Saved as revision {version.revision}. Review must be confirmed again.</span>}
          </div>}
        </form>
      </Form>

      {aiChecks.length > 0 && dirty && (
        <ul data-testid="list-draft-ai-checks" aria-label="AI notes saved with this page" className="list-disc space-y-0.5 rounded-md bg-accent/5 py-1.5 pl-6 pr-2 text-[11px] text-accent">{aiChecks.map((c, i) => <li key={i}>{c}</li>)}</ul>
      )}
      {saveErr && (
        <div role="alert" data-testid="error-page-save" className="flex flex-wrap items-start gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 flex-1">{saveErr.conflict ? 'This version changed since you loaded it. Your draft is kept here and was not saved.' : `${saveErr.text} Your draft is kept.`}</span>
          {saveErr.conflict && <button type="button" onClick={onReloadLatest} data-testid="button-page-reload-latest" className="font-semibold underline">Reload latest (discards draft)</button>}
        </div>
      )}

      <section aria-labelledby={`ai-h-${page.page}`} className="rounded-lg border border-border bg-[hsl(var(--ink-soft))]/40 p-3">
        <p id={`ai-h-${page.page}`} className="flex items-center gap-1.5 text-xs font-semibold"><Sparkles className="h-3.5 w-3.5 text-accent" />Ask AI to edit this page</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">Changes page {page.page} text only. Directory, exercise statements and exclusions stay as you set them on the left.</p>
        <Form {...ask}>
          <form onSubmit={(e) => { e.preventDefault(); void onAsk(); }} className="mt-2 space-y-2">
            <FormField control={ask.control} name="instruction" render={({ field }) => (
              <FormItem>
                <FormLabel className="sr-only">AI editing instruction</FormLabel>
                <FormControl>
                  <textarea {...field} rows={2} maxLength={3000} disabled={aiRunning} data-testid="input-ai-instruction" aria-label="AI editing instruction"
                    placeholder="e.g. Fix the integral limits in Theorem 2.3 to match the PDF, and render the matrix with pmatrix."
                    className="w-full resize-y rounded-md border border-input bg-background px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" disabled={aiRunning || save.isPending} data-testid="button-ai-propose" className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground transition active:scale-95 disabled:opacity-50">
                {aiRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{aiRunning ? 'Drafting suggestion' : proposal ? 'Ask again' : 'Get suggestion'}
              </button>
              {aiRunning && <button type="button" onClick={cancelAi} data-testid="button-ai-cancel" className="text-xs font-semibold text-muted-foreground underline">Cancel</button>}
            </div>
          </form>
        </Form>
        {aiErr && <p role="alert" data-testid="error-ai-proposal" className="mt-2 flex items-start gap-1.5 rounded-md bg-destructive/10 p-2 text-xs text-destructive"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{aiErr}</p>}
        {aiNote && !proposal && <p role="status" data-testid="status-ai-note" className="mt-2 text-[11px] text-muted-foreground">{aiNote}</p>}
        {proposal && (
          <div data-testid="panel-ai-proposal" className="fade-up mt-3 space-y-2 rounded-lg border border-accent/40 bg-card p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">AI suggestion · not applied</p>
            <p data-testid="text-ai-summary" className="text-xs">{proposal.summary}</p>
            {proposal.checks.length > 0 && (
              <ul data-testid="list-ai-checks" className="list-disc space-y-0.5 pl-5 text-[11px] text-accent">{proposal.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>
            )}
            <div data-testid="preview-ai-proposal" className="max-h-72 overflow-y-auto rounded-md border border-dashed border-border bg-background/60 p-2"><MathMarkdown source={proposal.markdown} compact /></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={apply} data-testid="button-ai-apply" className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground active:scale-95"><Check className="h-3.5 w-3.5" />Apply suggestion to draft</button>
              <button type="button" onClick={discardProposal} data-testid="button-ai-discard" className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs font-semibold hover:border-destructive"><X className="h-3.5 w-3.5" />Discard</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
