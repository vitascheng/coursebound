import { type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { MathMarkdown } from '@/components/math-markdown';

/* Static, clearly fictional fixtures for /instructor-preview. No network, no storage, no live components. */

export function RestrictedAction({ id, label, reason }: { id: string; label: string; reason: string }) {
  const descId = `restricted-${id}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled aria-describedby={descId} data-testid={`button-restricted-${id}`}
        className="inline-flex min-h-9 cursor-not-allowed items-center gap-1.5 rounded-md border border-dashed border-border bg-muted/60 px-3 py-1.5 text-sm font-medium text-muted-foreground">
        <Lock className="h-3.5 w-3.5" />{label}
      </button>
      <span id={descId} className="text-sm text-muted-foreground">{reason}</span>
    </div>
  );
}

function SampleCard({ title, tag, children }: { title: string; tag?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-card-border bg-card p-5 shadow-sm md:p-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold text-primary">{title}</h2>
        {tag && <span className="text-sm text-muted-foreground">{tag}</span>}
      </div>
      {children}
    </section>
  );
}

const RESTRICT = 'Disabled in this preview. Real teaching tools require an activated instructor account.';

export function SampleChat() {
  return (
    <div className="space-y-4">
      <SampleCard title="Understanding proof-writing difficulties" tag="Sample conversation">
        <div className="space-y-3">
          <div className="ml-auto max-w-[85%] rounded-lg bg-secondary px-4 py-3 text-sm">
            <p className="mb-1 text-xs font-medium text-muted-foreground">Sample instructor prompt</p>
            <MathMarkdown compact source={'Based on fictional question samples, why are students unsure about the assumption in a proof that $\\sqrt{2}\\notin\\mathbb{Q}$?'} />
          </div>
          <div className="max-w-[90%] rounded-lg border border-border bg-background/60 px-4 py-3">
            <p className="mb-1 text-xs font-medium text-accent">Sample assistant reply (prewritten, fictional)</p>
            <MathMarkdown compact source={'**Fictional theme summary.** These sample questions suggest confusion between a temporary assumption and the desired conclusion. A second difficulty is understanding where the condition $\\gcd(p,q)=1$ belongs.\n\n**Recitation priority.** Ask students to distinguish the negated claim, the conditions on the chosen integers, and what would count as a contradiction. This is an analysis of sample difficulties, not a proof or an observation from an actual class.'} />
          </div>
        </div>
        <div className="mt-4"><RestrictedAction id="send-chat" label="Send message" reason={RESTRICT} /></div>
      </SampleCard>
    </div>
  );
}

const FILES = [
  { name: 'Handout 3: Proof by contradiction', category: 'Lecture notes', status: 'Published', action: 'Edit content', note: 'Students can open this file now.' },
  { name: 'Problem set 4: Induction', category: 'Problem sets', status: 'Needs review', action: 'Review & edit', note: 'A person checks the prepared reading view before anything is published.' },
  { name: 'Reading: Well-ordering principle', category: 'Supplementary', status: 'Ready to publish', action: 'Publish file', note: 'Review is done. Publishing makes it available through course resources.' },
  { name: 'Recitation 5 worksheet', category: 'Recitation', status: 'Published, draft changes', action: 'Continue editing', note: 'Students still see the earlier version until you publish again.' },
];

export function SampleFiles() {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-primary">Course files</h2>
          <p className="mt-1 max-w-2xl text-[15px] text-muted-foreground">Upload, then prepare and review, then publish. Each row says where a file stands and the one next step. All titles below are fictional.</p>
        </div>
        <RestrictedAction id="upload" label="Upload file" reason="Disabled in this tour." />
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-card-border bg-card">
        {FILES.map((f, i) => (
          <details key={f.name} className="group">
          <summary className="cursor-pointer bg-secondary/40 px-5 py-3 text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">{f.category} <span className="ml-2 font-normal text-muted-foreground">1</span></summary>
          <div data-testid={`row-sample-file-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 md:px-5">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-medium text-foreground">{f.name}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{f.category} · <span className={f.status === 'Needs review' ? 'font-medium text-accent' : 'text-foreground/80'}>{f.status}</span> · {f.note}</p>
            </div>
            <button type="button" disabled data-testid={`button-restricted-file-${i}`} title="Disabled in this tour"
              className="inline-flex min-h-9 cursor-not-allowed items-center rounded-md border border-dashed border-border bg-muted/60 px-3 py-1.5 text-sm font-medium text-muted-foreground">{f.action}</button>
          </div>
          </details>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">Open a category to explore the fictional next steps. No real course files, versions or storage are loaded. Editing and publishing are disabled.</p>
    </section>
  );
}

export function SampleReport() {
  return (
    <SampleCard title="Week 6 themes" tag="Fictional demo report">
      <MathMarkdown compact source={'**Recurring difficulty (demo).** Several *Demo Student* questions confuse the induction hypothesis with the claim $P(n+1)$.\n\n**Suggested emphasis.** Contrast\n\n$$P(k) \\Rightarrow P(k+1) \\quad\\text{vs.}\\quad \\forall n\\, P(n)$$\n\n**Privacy.** Real reports show only privacy-filtered themes, never names or transcripts.'} />
      <div className="mt-4 space-y-2">
        <RestrictedAction id="generate-report" label="Generate report" reason={RESTRICT} />
        <RestrictedAction id="report-pdf" label="Download PDF" reason={RESTRICT} />
      </div>
    </SampleCard>
  );
}

export function SampleRecitation() {
  return (
    <SampleCard title="50-minute recitation: Strong induction" tag="Sample plan">
      <MathMarkdown compact source={'1. **Warm-up (5 min).** Why does every integer $n \\ge 2$ have a prime factor?\n2. **Worked example (15 min).** Show $a_n \\le 2^n$ for $a_1 = 1,\\ a_2 = 2,\\ a_n = a_{n-1} + a_{n-2}$ for $n\\ge3$.\n3. **Pairs (20 min).** Compare an induction hypothesis using two previous terms with a strengthened ordinary-induction claim. Which base cases does each approach need?\n4. **Exit discussion (10 min).** State the base cases and the exact induction hypothesis you used. Explain why both methods can prove the claim.'} />
      <div className="mt-4 space-y-2">
        <RestrictedAction id="save-recitation" label="Save plan" reason={RESTRICT} />
        <RestrictedAction id="recitation-pdf" label="Download PDF" reason={RESTRICT} />
      </div>
    </SampleCard>
  );
}

export function SampleQuiz() {
  return (
    <SampleCard title="10-minute quiz: Contradiction" tag="2 sample questions">
      <MathMarkdown compact source={'**Q1.** Let $a,b\\in\\mathbb{Z}$. Prove that if $a^2+b^2$ is divisible by $3$, then both $a$ and $b$ are divisible by $3$. State the assumption you negate in your contradiction argument.\n\n**Q2.** Prove that $\\log_2 3$ is irrational. State precisely what you assume about a rational representation, and identify the contradictory integer-divisibility conditions.\n\n*Fictional sample paper only; no answer key or actual assignment is loaded.*'} />
      <div className="mt-4 space-y-2">
        <RestrictedAction id="export-quiz" label="Download Word" reason={RESTRICT} />
        <RestrictedAction id="quiz-pdf" label="Download PDF" reason={RESTRICT} />
        <RestrictedAction id="generate-quiz" label="Generate quiz" reason={RESTRICT} />
      </div>
    </SampleCard>
  );
}

export function SampleQuestions() {
  return <SampleCard title="Student questions" tag="Fictional discussion">
    <div className="grid gap-5 md:grid-cols-[1fr_2fr]">
      <div className="rounded-lg border border-border bg-secondary/40 p-4"><p className="font-medium">Choosing an induction hypothesis</p><p className="mt-2 text-sm text-muted-foreground">Sample public question · 1 sample reply</p></div>
      <div><p className="text-sm leading-relaxed">How do I decide whether ordinary induction or strong induction is a better starting point?</p><p className="mt-4 text-sm leading-relaxed"><strong>Professor · fictional reply:</strong> Start by listing which earlier cases your proposed induction step needs. What changes if you assume only the immediately previous case?</p><p className="my-4 text-sm text-muted-foreground">In the real workspace, posted questions and replies are visible to signed-in participants. Private tutor chats do not appear here.</p><RestrictedAction id="public-reply" label="Post reply" reason="Fictional thread; no message can be sent." /></div>
    </div>
  </SampleCard>;
}

export function SampleHandout() {
  return <SampleCard title="Handout" tag="Fictional page draft">
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <span className="rounded-full bg-secondary px-3 py-1 text-sm text-primary">Saved · not published</span>
      <RestrictedAction id="save-handout" label="Save draft" reason="Does not update the student page." />
      <RestrictedAction id="publish-handout" label="Publish page changes" reason="Disabled in this tour." />
    </div>
    <div className="space-y-4 rounded-xl border border-border p-5">
      <h3 className="font-display text-xl font-semibold text-primary">Week 6 · Induction</h3>
      <p className="text-sm leading-relaxed">Read the definitions, compare the two induction principles, then bring one question to recitation.</p>
      <p className="rounded-lg bg-secondary/40 p-3 text-sm">File link · Reading: Well-ordering principle · Published file</p>
      <RestrictedAction id="add-content" label="Add content" reason="In the real editor, add content inside a section." />
    </div>
    <p className="my-4 text-sm text-muted-foreground">Handout editing stays inside the course page. Files use a separate full-screen reading-view editor. Posting a class update is separate from publishing page changes.</p>
    <RestrictedAction id="post-update" label="Post update" reason="No real announcement is loaded or published." />
  </SampleCard>;
}
