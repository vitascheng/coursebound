import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { motion } from 'framer-motion';
import { useCreateQuiz, type QuizDraft, type QuizInputQuestionCount } from '@workspace/api-client-react';
import { normalizeDisplayMath } from '@workspace/course-content';
import { AlertTriangle, FileDown, Lock, NotebookPen, Pencil, RotateCcw, WifiOff } from 'lucide-react';
import { useAppState, errorText } from '@/lib/app-state';
import { downloadElementPdf, downloadQuizDocx } from '@/lib/teaching-exports';
import { saveTeachingDraft, type TeachingHistoryDraft, type TeachingHistoryRecord } from '@/lib/teaching-history';
import { useTeachingHistory } from '@/lib/use-teaching-history';
import { TeachingHistory, SaveNotice, type SaveState } from '@/components/teaching-history';
import { MathMarkdown } from '@/components/math-markdown';
import { SourceRef } from '@/components/instructor-recitations';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const quizDraft = (q: QuizDraft): TeachingHistoryDraft => ({ kind: 'quiz', payload: q, title: q.title, summary: `${q.questions.length} question${q.questions.length === 2 ? 's' : ''} | ${q.totalPoints} points, ${q.durationMinutes} minutes | Topic: ${q.topic}` });

export function InstructorQuiz() {
  const { local, mode } = useAppState();
  const create = useCreateQuiz();
  const [topic, setTopic] = useState('');
  const [info, setInfo] = useState('');
  const [count, setCount] = useState<QuizInputQuestionCount>(1);
  const [original, setOriginal] = useState<QuizDraft | null>(null);
  const [quiz, setQuiz] = useState<QuizDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  const [exporting, setExporting] = useState<'docx' | 'pdf' | null>(null);
  const busy = exporting !== null;
  const paperRef = useRef<HTMLElement | null>(null);
  const req = useRef(0);
  const history = useTeachingHistory('quiz');
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [savedJson, setSavedJson] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>(null);
  const unsaved = !!quiz && JSON.stringify(quiz) !== savedJson;
  const persist = async (q: QuizDraft, id = req.current) => {
    if (busy) return;
    setSave({ status: 'saving' });
    try {
      const rec = await saveTeachingDraft(quizDraft(q), historyId ?? undefined);
      if (id === req.current) { setHistoryId(rec.id); setSavedJson(JSON.stringify(q)); setSave({ status: 'saved' }); }
      history.refresh();
    } catch (e) { if (id === req.current) setSave({ status: 'failed', error: errorText(e) }); }
  };
  const open = (rec: TeachingHistoryRecord) => {
    if (rec.kind !== 'quiz') return;
    if (unsaved && quiz && !window.confirm('Open the saved quiz and discard your unsaved edits?')) return;
    req.current++; setPending(false); setErr(null);
    setOriginal(rec.payload); setQuiz(rec.payload); setEditing(false);
    setHistoryId(rec.id); setSavedJson(JSON.stringify(rec.payload)); setSave(null);
    setFb({ ok: true, text: 'Opened saved quiz. No new request was made.' });
  };

  const t = topic.trim();
  const canGenerate = !local && !pending && t.length >= 3 && t.length <= 240 && info.length <= 4000;

  const generate = async () => {
    if (!canGenerate) return;
    if (quiz && unsaved && !window.confirm('Replace the current quiz and discard your edits?')) return;
    const id = ++req.current; setPending(true); setErr(null); setFb(null);
    try {
      const d = await create.mutateAsync({ data: { topic: t, questionCount: count, ...(info.trim() ? { information: info.trim() } : {}) } });
      if (id === req.current) { setOriginal(d); setQuiz(d); setEditing(false); setHistoryId(null); setSavedJson(null); void (async () => {
        setSave({ status: 'saving' });
        try { const rec = await saveTeachingDraft(quizDraft(d)); if (id === req.current) { setHistoryId(rec.id); setSavedJson(JSON.stringify(d)); setSave({ status: 'saved' }); } history.refresh(); }
        catch (e) { if (id === req.current) setSave({ status: 'failed', error: errorText(e) }); }
      })(); }
    } catch (e) { if (id === req.current) setErr(errorText(e)); }
    finally { if (id === req.current) setPending(false); }
  };

  const patch = (p: Partial<QuizDraft>) => setQuiz((q) => (q ? { ...q, ...p } : q));
  const patchQ = (i: number, prompt: string) => setQuiz((q) => (q ? { ...q, questions: q.questions.map((x, j) => (j === i ? { ...x, prompt } : x)) } : q));
  const dirty = !!quiz && !!original && JSON.stringify(quiz) !== JSON.stringify(original);
  const invalid = !!quiz && (!quiz.title.trim() || quiz.questions.some((x) => !x.prompt.trim()));

  const docx = async () => {
    if (!quiz || busy || invalid || save?.status === 'saving') return;
    const rid = req.current;
    setExporting('docx'); setFb({ ok: true, text: 'Building Word document...' });
    try {
      const snap = JSON.stringify(quiz);
      const rc = await downloadQuizDocx(quiz, historyId ?? undefined);
      history.refresh();
      if (rid !== req.current) return;
      if (rc.historyId) setHistoryId(rc.historyId);
      if (rc.saved) { setSavedJson(snap); setSave({ status: 'saved' }); }
      setFb(rc.saved ? { ok: true, text: 'DOCX download started and saved to this browser. Student paper only, no answer key.' } : { ok: false, text: `DOCX download started, but it was not saved to browser history. ${rc.warning ?? ''}` });
    }
    catch (e) { if (rid === req.current) setFb({ ok: false, text: `Word export failed: ${errorText(e)}` }); }
    finally { setExporting(null); }
  };

  const pdf = async () => {
    if (!quiz || busy || invalid || save?.status === 'saving') return;
    const rid = req.current;
    const snap = JSON.stringify(quiz);
    setExporting('pdf'); setFb({ ok: true, text: 'Preparing PDF...' });
    try {
      // Commit the typeset preview before the exporter freezes it, including
      // when the teacher downloads directly from the text editor.
      flushSync(() => setEditing(false));
      const el = paperRef.current;
      if (!el) throw new Error('The student answer sheet is not available.');
      const slug = quiz.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 65) || 'topic';
      const rc = await downloadElementPdf(el, `${slug}-10-minute-quiz.pdf`, { draft: quizDraft(quiz), historyId });
      history.refresh();
      if (rid !== req.current) return;
      if (rc.historyId) setHistoryId(rc.historyId);
      if (rc.saved) { setSavedJson(snap); setSave({ status: 'saved' }); }
      setFb(rc.saved ? { ok: true, text: 'PDF download started and saved to this browser. Student paper only, no answer key.' } : { ok: false, text: `PDF download started, but it was not saved to browser history. ${rc.warning ?? ''}` });
    }
    catch (e) { if (rid === req.current) setFb({ ok: false, text: `PDF export failed: ${errorText(e)}` }); }
    finally { setExporting(null); }
  };

  const field = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring';

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-card-border bg-card shadow-md">
        <header className="paper-grid border-b border-border p-4 md:p-5">
          <h2 className="font-display text-xl font-semibold text-primary md:text-2xl">Ten-minute quiz</h2>
          <p className="text-xs text-muted-foreground">Original problem-set-level questions, 10 points, fixed 10 minutes. Teacher review draft; nothing is published and no answer key is produced.</p>
        </header>
        {local && (
          <div role="status" data-testid="status-quiz-offline" className="flex items-start gap-2 border-b border-border bg-accent/[0.07] px-4 py-3 text-sm md:px-5">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{mode === 'offline' ? 'Offline Demo is on.' : 'The app is in fallback mode.'} Quiz drafting needs the server. Reconnect to generate; no canned quiz is substituted.
          </div>
        )}
        <form className="grid gap-4 p-4 md:grid-cols-[1.2fr_1fr] md:p-5" onSubmit={(e) => { e.preventDefault(); void generate(); }}>
          <div className="space-y-3">
            <div>
              <label htmlFor="quiz-topic" className="text-sm font-semibold">Topic</label>
              <input id="quiz-topic" data-testid="input-quiz-topic" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={240} disabled={pending} placeholder="e.g. Proof by induction of a summation identity" className={cn(field, 'mt-1.5')} />
            </div>
            <div>
              <label htmlFor="quiz-info" className="text-sm font-semibold">Information for the drafter <span className="font-normal text-muted-foreground">optional</span></label>
              <textarea id="quiz-info" data-testid="input-quiz-info" value={info} onChange={(e) => setInfo(e.target.value)} maxLength={4000} rows={3} disabled={pending} placeholder="Notation used in class, what to avoid, target skills..." className={cn(field, 'mt-1.5 resize-y')} />
              <p className="flex justify-between gap-2 text-[11px] text-muted-foreground"><span>Do not include student names or private transcripts.</span><span className="font-mono">{info.length}/4000</span></p>
            </div>
          </div>
          <div className="space-y-3">
            <fieldset>
              <legend className="text-sm font-semibold">Questions</legend>
              <div role="radiogroup" className="mt-1.5 inline-flex gap-1 rounded-lg border border-border bg-background/70 p-1">
                {([1, 2] as QuizInputQuestionCount[]).map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={count === n} data-testid={`button-quiz-count-${n}`} disabled={pending} onClick={() => setCount(n)}
                    className={cn('rounded-md px-3 py-1 text-xs font-semibold', count === n ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>{n} question{n === 2 ? 's' : ''}</button>
                ))}
              </div>
            </fieldset>
            <p className="font-mono text-xs text-muted-foreground">Duration: 10 minutes (fixed) | 10 points</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" data-testid="button-generate-quiz" disabled={!canGenerate} className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-sm font-semibold text-accent-foreground transition active:scale-95 disabled:opacity-50">
                <NotebookPen className="h-4 w-4" />{pending ? 'Drafting quiz' : quiz ? 'Generate new quiz' : 'Generate quiz'}
              </button>
              {pending && <button type="button" data-testid="button-cancel-quiz" onClick={() => { req.current++; setPending(false); }} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Stop waiting</button>}
            </div>
            {!local && t.length < 3 && <p className="text-xs text-muted-foreground">Enter a topic of at least 3 characters.</p>}
          </div>
        </form>
      </section>

      {pending && (
        <div data-testid="status-quiz-pending" className="space-y-3 rounded-xl border border-card-border bg-card p-6">
          <p className="text-sm text-muted-foreground">Drafting {count} original question{count === 2 ? 's' : ''} from course problem sets.</p>
          <Skeleton className="h-8 w-1/2" />{[0, 1].map((i) => <Skeleton key={i} className="h-28" />)}
        </div>
      )}
      {err && !pending && (
        <div role="alert" data-testid="error-quiz" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" />Quiz request failed</p>
          <p className="mt-1 text-muted-foreground">{err}{quiz && ' Your previous draft is kept below.'}</p>
          <button type="button" data-testid="button-retry-quiz" onClick={() => void generate()} disabled={!canGenerate} className="mt-2 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50">Retry</button>
        </div>
      )}

      {quiz && !pending && (
        <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
          <section>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">Student answer sheet</span>
              <span className="ml-auto" />
              <button type="button" data-testid="button-edit-quiz" aria-pressed={editing} disabled={busy} onClick={() => setEditing((e) => !e)} className={cn('inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-semibold', editing ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-card hover:border-primary')}><Pencil className="h-4 w-4" />{editing ? 'Done editing' : 'Edit text'}</button>
              {dirty && <button type="button" data-testid="button-reset-quiz" disabled={busy} onClick={() => { setQuiz(original); setFb({ ok: true, text: 'Edits reverted.' }); }} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold"><RotateCcw className="h-4 w-4" />Revert</button>}
              {unsaved && !invalid && <button type="button" data-testid="button-save-quiz" onClick={() => void persist(quiz)} disabled={busy || save?.status === 'saving'} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-semibold hover:border-primary disabled:opacity-60">Save edits</button>}
              <button type="button" data-testid="button-download-quiz-docx" onClick={() => void docx()} disabled={busy || invalid || save?.status === 'saving'} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"><FileDown className="h-4 w-4" />{exporting === 'docx' ? 'Building DOCX' : 'Download Word'}</button>
              <button type="button" data-testid="button-download-quiz-pdf" onClick={() => void pdf()} disabled={busy || invalid || save?.status === 'saving'} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-60"><FileDown className="h-4 w-4" />{exporting === 'pdf' ? 'Preparing PDF' : 'Download PDF'}</button>
            </div>
            <div className="mb-2"><SaveNotice state={save} onRetry={() => void persist(quiz)} tid="quiz" /></div>
            {unsaved && savedJson && <p data-testid="text-quiz-unsaved" className="mb-2 text-xs text-accent">Unsaved edits. Save edits or download Word/PDF to store them as a new history version; the earlier version and its files stay intact.</p>}
            {fb && <p role="status" className={cn('mb-2 text-xs', fb.ok ? 'text-muted-foreground' : 'text-destructive')}>{fb.text}</p>}
            {quiz.questions.length === 2 && <p data-testid="text-quiz-docx-pages" className="mb-2 text-xs text-muted-foreground">In the Word file, each question starts on its own page with room for working.</p>}
            {invalid && <p className="mb-2 text-xs text-destructive">Title and every question prompt need text before download.</p>}
            <motion.article ref={paperRef} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} data-testid="card-quiz-paper" className="rounded-sm border border-border bg-[hsl(42_50%_99%)] p-6 text-[hsl(216_38%_15%)] shadow-lg md:p-10">
              {editing ? <input aria-label="Quiz title" data-testid="input-quiz-title" disabled={busy} value={quiz.title} onChange={(e) => patch({ title: e.target.value })} className={cn(field, 'text-center font-display text-xl font-semibold')} />
                : <h2 data-testid="text-quiz-title" className="text-center font-display text-2xl font-semibold">{quiz.title}</h2>}
              <div className="mt-6 grid grid-cols-1 gap-4 text-sm sm:grid-cols-[2fr_1fr]">
                <p className="flex items-end gap-2">Name<span className="h-5 flex-1 border-b border-foreground/60" /></p>
                <p className="flex items-end gap-2">Date<span className="h-5 flex-1 border-b border-foreground/60" /></p>
              </div>
              <p className="mt-3 font-mono text-xs">Time: {quiz.durationMinutes} minutes | Total: {quiz.totalPoints} points</p>
              <div className="mt-3 border-y border-foreground/20 py-2 text-sm">
                <strong>Instructions.</strong>{' '}
                {editing ? <textarea aria-label="Student instructions" data-testid="input-quiz-instructions" disabled={busy} rows={3} value={quiz.studentInstructions} onChange={(e) => patch({ studentInstructions: e.target.value })} className={cn(field, 'mt-1')} />
                  : <div data-testid="text-quiz-instructions"><MathMarkdown source={normalizeDisplayMath(quiz.studentInstructions)} compact /></div>}
              </div>
              {quiz.questions.map((x, i) => (
                <div key={x.id} data-testid={`card-quiz-question-${i}`} data-pdf-page-break-before={i > 0 ? '' : undefined} className="mt-6">
                  <p className="font-semibold">Question {i + 1} <span className="font-mono text-xs font-normal">({x.points} points, about {x.minutes} min)</span></p>
                  {editing ? <textarea aria-label={`Question ${i + 1} prompt`} data-testid={`input-quiz-prompt-${i}`} disabled={busy} rows={6} value={x.prompt} onChange={(e) => patchQ(i, e.target.value)} className={cn(field, 'mt-1 font-mono text-xs')} />
                    : <MathMarkdown source={normalizeDisplayMath(x.prompt)} compact className="mt-1 text-[hsl(216_38%_15%)]" />}
                  <div aria-hidden className="mt-3">{Array.from({ length: x.answerLines }).map((_, k) => <div key={k} data-pdf-keep-height className="h-7 border-b border-foreground/15" />)}</div>
                </div>
              ))}
              <p data-testid="text-quiz-attribution" className="mt-8 border-t border-foreground/15 pt-2 text-[10px] leading-snug text-foreground/60">{quiz.attribution}</p>
            </motion.article>
          </section>

          <aside data-testid="card-quiz-teacher" className="space-y-3 self-start rounded-xl border border-dashed border-accent/50 bg-accent/[0.05] p-5 text-sm">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent"><Lock className="h-3.5 w-3.5" />Teacher only, not in the student file</p>
            <span className="inline-block rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-accent">{quiz.status} / teacher review draft, not published</span>
            {quiz.questions.map((x, i) => (
              <div key={x.id} className="border-t border-border pt-3">
                <p className="font-semibold">Question {i + 1}</p>
                <p className="mt-1 text-xs">Inspired by: {x.inspirationIds.map((id, j) => <span key={id}>{j > 0 && ', '}<SourceRef id={id} /></span>)}</p>
                <div className="mt-1 text-xs text-foreground/85"><MathMarkdown source={normalizeDisplayMath(x.adaptationNote)} compact /></div>
              </div>
            ))}
            <div className="border-t border-border pt-3"><p className="font-semibold">Difficulty rationale</p><div className="text-xs"><MathMarkdown source={normalizeDisplayMath(quiz.difficultyRationale)} compact /></div></div>
            <p className="border-t border-border pt-3 text-xs text-muted-foreground">Source credit is printed on the student sheet, PDF and Word footer.</p>
            <p className="text-xs text-muted-foreground">No answer key is generated. Solve each question yourself before use.</p>
          </aside>
        </div>
      )}

      <TeachingHistory kind="quiz" history={history} currentId={historyId} onOpen={open} note="Edited quizzes are saved as new versions when you export to Word/PDF or press Save edits." />

      {!quiz && !pending && !err && (
        <div data-testid="empty-quiz" className="grid min-h-[200px] place-items-center rounded-xl border border-dashed border-border bg-card/50 p-8 text-center">
          <div><NotebookPen className="mx-auto h-8 w-8 text-muted-foreground/60" />
            <p className="mt-3 font-display text-xl">No quiz drafted yet</p>
            <p className="mt-1 text-sm text-muted-foreground">The student paper appears here with Name and Date lines and room to write.</p></div>
        </div>
      )}
    </div>
  );
}
