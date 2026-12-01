import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, PenLine, Send, Sparkles, X, Check, RotateCcw } from 'lucide-react';
import { normalizeDisplayMath } from '@workspace/course-content';
import {
  useCreateClassroomThread, useCreateClassroomReply, useRewriteClassroomQuestion,
  getGetClassroomThreadsQueryKey, getGetClassroomThreadQueryKey, getGetClassroomRepliesQueryKey,
  type ClassroomThread,
} from '@workspace/api-client-react';
import { MathMarkdown } from '@/components/math-markdown';
import { cn } from '@/lib/utils';

export const MAX_BODY = 8000;

/** RFC 4122 v4 UUID. Throws if no cryptographic randomness is available; callers surface it as a send error. */
function newId(): string {
  if (typeof crypto === 'undefined') throw new Error('no-crypto');
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  if (typeof crypto.getRandomValues !== 'function') throw new Error('no-crypto');
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Stable per-submission ID: same text keeps its ID for safe retry; changed text gets a fresh one. */
function useSubmissionId() {
  const ref = useRef<{ text: string; id: string } | null>(null);
  return {
    get: (text: string) => {
      if (!ref.current || ref.current.text !== text) ref.current = { text, id: newId() };
      return ref.current.id;
    },
    /** Call after a confirmed success so an intentional identical repeat gets a fresh ID. */
    reset: () => { ref.current = null; },
  };
}

function errMsg(e: unknown, fallback: string) {
  if (e instanceof Error && e.message === 'no-crypto') return 'This browser cannot create a secure request ID, so nothing was sent. Try a current browser.';
  const status = (e as { status?: number })?.status;
  if (status === 401) return 'Your session ended. Log in again; your text is still here.';
  if (status === 429) return 'Too many requests. Wait a moment, then try again.';
  if (status === 400) return 'The server rejected this text. Check its length and try again.';
  return fallback;
}

function Counter({ n, min }: { n: number; min: number }) {
  return <span className={cn('tabular-nums', n > MAX_BODY || (n > 0 && n < min) ? 'text-destructive' : 'text-muted-foreground')}>{n}/{MAX_BODY}</span>;
}

function PreviewToggle({ preview, setPreview, id }: { preview: boolean; setPreview: (v: boolean) => void; id: string }) {
  return (
    <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-xs font-semibold">
      <button type="button" data-testid={`button-${id}-write`} onClick={() => setPreview(false)} className={cn('inline-flex items-center gap-1 rounded px-2 py-1', !preview ? 'bg-secondary text-foreground' : 'text-muted-foreground')}><PenLine className="h-3 w-3" />Write</button>
      <button type="button" data-testid={`button-${id}-preview`} onClick={() => setPreview(true)} className={cn('inline-flex items-center gap-1 rounded px-2 py-1', preview ? 'bg-secondary text-foreground' : 'text-muted-foreground')}><Eye className="h-3 w-3" />Math preview</button>
    </div>
  );
}

type Rewrite = { status: 'idle' } | { status: 'pending'; forText: string } | { status: 'error'; message: string } | { status: 'ready'; forText: string; suggestion: string; notes: string[]; editing: boolean };

export function QuestionComposer({ onPosted, locked = false, startedOnRef }: { onPosted: (t: ClassroomThread, startedOn: string | null) => void; locked?: boolean; startedOnRef: { current: string | null } }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState(false);
  const [rw, setRw] = useState<Rewrite>({ status: 'idle' });
  const [sendError, setSendError] = useState<string | null>(null);
  const draftRef = useRef(draft); draftRef.current = draft;
  const rwToken = useRef(0);
  const subId = useSubmissionId();
  const rewrite = useRewriteClassroomQuestion();
  const create = useCreateClassroomThread();

  const trimmed = draft.trim();
  const tooShort = trimmed.length < 3;
  const tooLong = draft.length > MAX_BODY;
  const rewriting = rw.status === 'pending';
  const sending = create.isPending;

  const askRewrite = async () => {
    const forText = draft;
    const token = ++rwToken.current;
    setRw({ status: 'pending', forText });
    try {
      const res = await rewrite.mutateAsync({ data: { text: forText.trim() } });
      if (token !== rwToken.current || draftRef.current !== forText) return; // stale
      setRw({ status: 'ready', forText, suggestion: res.suggestion, notes: res.notes, editing: false });
    } catch (e) {
      if (token !== rwToken.current) return;
      setRw({ status: 'error', message: errMsg(e, 'The wording helper is unavailable right now. Your original draft is unchanged.') });
    }
  };
  const cancelRewrite = () => { rwToken.current++; setRw({ status: 'idle' }); };

  const send = async () => {
    if (tooShort || tooLong || sending || rewriting || locked) return;
    const body = draft;
    const startedOn = startedOnRef.current;
    setSendError(null);
    try {
      const clientRequestId = subId.get(body.trim());
      const thread = await create.mutateAsync({ data: { body: body.trim(), clientRequestId } });
      subId.reset();
      if (draftRef.current === body) { setDraft(''); setPreview(false); setRw({ status: 'idle' }); }
      onPosted(thread, startedOn);
      void qc.invalidateQueries({ queryKey: getGetClassroomThreadsQueryKey() }).catch(() => undefined);
    } catch (e) {
      if (draftRef.current === body) setSendError(errMsg(e, 'Could not confirm posting; your draft is kept. Retry safely: sending the same text again will not create a duplicate.'));
    }
  };

  return (
    <section data-testid="composer-question" className="rounded-xl border border-card-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-primary">Ask the class</h2>
        <PreviewToggle preview={preview} setPreview={setPreview} id="question" />
      </div>
      {preview ? (
        <div data-testid="preview-question" className="mt-3 min-h-[8rem] rounded-md border border-dashed border-border bg-background/60 p-3">
          {trimmed ? <MathMarkdown source={normalizeDisplayMath(draft)} compact /> : <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>}
        </div>
      ) : (
        <textarea data-testid="input-question" value={draft} disabled={sending || rewriting} maxLength={MAX_BODY + 200}
          onChange={(e) => { setDraft(e.target.value); setSendError(null); if (rw.status === 'ready' || rw.status === 'error') setRw({ status: 'idle' }); }}
          placeholder="State the claim and where you are stuck. Use $n+1$ for inline maths or $$...$$ for a display line."
          className="mt-3 block min-h-[8rem] w-full resize-y rounded-md border border-input bg-background/60 p-3 text-sm leading-relaxed outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 disabled:opacity-70" />
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <Counter n={draft.length} min={3} />
        <span className="text-muted-foreground">Questions need at least 3 characters.</span>
      </div>

      {rw.status === 'pending' && (
        <div data-testid="status-rewrite-pending" className="mt-3 flex items-center gap-2 rounded-md bg-secondary/60 p-3 text-xs">
          <span className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="dot-pulse h-1.5 w-1.5 rounded-full bg-primary" style={{ animationDelay: `${i * 0.15}s` }} />)}</span>
          Tidying wording and notation. Your draft stays as written.
          <button data-testid="button-cancel-rewrite" onClick={cancelRewrite} className="ml-auto font-semibold text-primary hover:underline">Cancel</button>
        </div>
      )}
      {rw.status === 'error' && (
        <div data-testid="status-rewrite-error" className="mt-3 flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          {rw.message}
          <button onClick={() => setRw({ status: 'idle' })} data-testid="button-dismiss-rewrite-error" className="ml-auto text-foreground"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}
      {rw.status === 'ready' && (
        <div data-testid="panel-rewrite" className="mt-3 rounded-md border border-accent/40 bg-accent/[0.05] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">AI wording suggestion, not posted</p>
          {rw.editing ? (
            <textarea data-testid="input-suggestion" value={rw.suggestion} maxLength={MAX_BODY}
              onChange={(e) => setRw({ ...rw, suggestion: e.target.value })}
              className="mt-2 block min-h-[7rem] w-full resize-y rounded-md border border-input bg-background p-2 text-sm outline-none focus:border-primary" />
          ) : (
            <div data-testid="text-suggestion" className="mt-2 rounded bg-background/70 p-2"><MathMarkdown source={normalizeDisplayMath(rw.suggestion)} compact /></div>
          )}
          {rw.notes.length > 0 && <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">{rw.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
            <button data-testid="button-accept-suggestion" disabled={!rw.suggestion.trim() || rw.suggestion.length > MAX_BODY} onClick={() => { setDraft(rw.suggestion); setRw({ status: 'idle' }); setPreview(true); }} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-primary-foreground disabled:opacity-50"><Check className="h-3.5 w-3.5" />Use in my draft</button>
            <button data-testid="button-edit-suggestion" onClick={() => setRw({ ...rw, editing: !rw.editing })} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5"><PenLine className="h-3.5 w-3.5" />{rw.editing ? 'Show rendered' : 'Edit suggestion'}</button>
            <button data-testid="button-reject-suggestion" onClick={() => setRw({ status: 'idle' })} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5"><X className="h-3.5 w-3.5" />Keep my original</button>
          </div>
        </div>
      )}

      {sendError && <p data-testid="status-send-error" className="mt-3 text-xs text-destructive">{sendError}</p>}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button data-testid="button-rewrite" onClick={askRewrite} disabled={tooShort || tooLong || rewriting || sending || locked}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground transition hover:border-primary disabled:opacity-50">
          <Sparkles className="h-3.5 w-3.5 text-accent" />Improve wording and LaTeX
        </button>
        <button data-testid="button-send-question" onClick={send} disabled={tooShort || tooLong || sending || rewriting || locked}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition active:scale-95 disabled:opacity-50">
          {sending ? <RotateCcw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{sending ? 'Posting...' : 'Send to class'}
        </button>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
        The helper only rewords and fixes notation; it does not solve anything or post for you. Nothing is saved until you press Send. Once sent, your display name and this text are stored and visible to everyone signed in to this course workspace. Your private tutor conversations are never shared.
      </p>
    </section>
  );
}

export function ReplyComposer({ threadId, locked = false, instructor = false }: { threadId: string; locked?: boolean; instructor?: boolean }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState('');
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const draftRef = useRef(draft); draftRef.current = draft;
  const subId = useSubmissionId();
  const create = useCreateClassroomReply();
  const trimmed = draft.trim();
  const invalid = trimmed.length < 1 || draft.length > MAX_BODY;

  const send = async () => {
    if (invalid || create.isPending || locked) return;
    const body = draft;
    setError(null);
    try {
      await create.mutateAsync({ threadId, data: { body: body.trim(), clientRequestId: subId.get(body.trim()) } });
      subId.reset();
      if (draftRef.current === body) { setDraft(''); setPreview(false); }
      void Promise.all([
        qc.invalidateQueries({ queryKey: getGetClassroomRepliesQueryKey(threadId) }),
        qc.invalidateQueries({ queryKey: getGetClassroomThreadQueryKey(threadId) }),
        qc.invalidateQueries({ queryKey: getGetClassroomThreadsQueryKey() }),
      ]).catch(() => undefined);
    } catch (e) {
      if (draftRef.current === body) setError(errMsg(e, 'Could not confirm posting; your draft is kept. Retry safely: sending the same text again will not create a duplicate.'));
    }
  };

  return (
    <div data-testid="composer-reply" className="rounded-lg border border-border bg-background/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">Your reply</span>
        <PreviewToggle preview={preview} setPreview={setPreview} id="reply" />
      </div>
      {preview ? (
        <div data-testid="preview-reply" className="mt-2 min-h-[5rem] rounded-md border border-dashed border-border p-2">
          {trimmed ? <MathMarkdown source={normalizeDisplayMath(draft)} compact /> : <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>}
        </div>
      ) : (
        <textarea data-testid="input-reply" value={draft} disabled={create.isPending} onChange={(e) => { setDraft(e.target.value); setError(null); }}
          placeholder="Reply to this question. LaTeX with $...$ works."
          className="mt-2 block min-h-[5rem] w-full resize-y rounded-md border border-input bg-card p-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30 disabled:opacity-70" />
      )}
      {error && <p data-testid="status-reply-error" className="mt-2 text-xs text-destructive">{error}</p>}
      {instructor && <p className="mt-3 text-sm text-muted-foreground">Your reply is posted as the professor and visible to everyone signed in to this workspace.</p>}
      <div className="mt-2 flex items-center gap-2 text-xs">
        <Counter n={draft.length} min={1} />
        {!instructor && <span className="hidden text-muted-foreground sm:inline">Visible to everyone signed in once sent.</span>}
        <button data-testid="button-send-reply" onClick={send} disabled={invalid || create.isPending || locked}
          className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition active:scale-95 disabled:opacity-50">
          <Send className="h-3.5 w-3.5" />{create.isPending ? 'Posting...' : 'Send reply'}
        </button>
      </div>
    </div>
  );
}
