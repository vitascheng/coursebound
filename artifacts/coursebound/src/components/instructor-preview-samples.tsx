import { type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { MathMarkdown } from '@/components/math-markdown';

/* Static, clearly fictional fixtures for /instructor-preview. No network, no storage, no live components. */

export function RestrictedAction({ id, label, reason }: { id: string; label: string; reason: string }) {
  const descId = `restricted-${id}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled aria-describedby={descId} data-testid={`button-restricted-${id}`}
        className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md border border-dashed border-border bg-muted/60 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
        <Lock className="h-3.5 w-3.5" />{label}
      </button>
      <span id={descId} className="text-xs text-muted-foreground">{reason}</span>
    </div>
  );
}

function SampleCard({ title, tag, children }: { title: string; tag?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-card-border bg-card p-5 shadow-sm margin-rule md:p-6">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold text-primary">{title}</h2>
        {tag && <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-foreground">{tag}</span>}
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
            <p className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">Sample instructor prompt</p>
            <MathMarkdown compact source={'Based on fictional question samples, why are students unsure about the assumption in a proof that $\\sqrt{2}\\notin\\mathbb{Q}$?'} />
          </div>
          <div className="max-w-[90%] rounded-lg border border-border bg-background/60 px-4 py-3">
            <p className="mb-1 text-[10px] uppercase tracking-wider text-accent">Sample assistant reply (prewritten)</p>
            <MathMarkdown compact source={'**Fictional theme summary.** These sample questions suggest confusion between a temporary assumption and the desired conclusion. A second difficulty is understanding where the condition $\\gcd(p,q)=1$ belongs.\n\n**Recitation priority.** Ask students to distinguish the negated claim, the conditions on the chosen integers, and what would count as a contradiction. This is an analysis of sample difficulties, not a proof or an observation from an actual class.'} />
          </div>
        </div>
        <div className="mt-4"><RestrictedAction id="send-chat" label="Send message" reason={RESTRICT} /></div>
      </SampleCard>
    </div>
  );
}

const FILES = [
  { name: 'Handout 3: Proof by contradiction', kind: 'Lecture notes', version: 'v2' },
  { name: 'Problem set 4: Induction', kind: 'Problem set', version: 'v1' },
  { name: 'Reading: Well-ordering principle', kind: 'Supplementary', version: 'v3' },
];

export function SampleFiles() {
  return (
    <SampleCard title="Course files" tag="Sample list">
      <ul className="divide-y divide-border">
        {FILES.map((f, i) => (
          <li key={f.name} data-testid={`row-sample-file-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <span className="font-medium text-foreground">{f.name}</span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {f.kind}<span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-foreground">{f.version}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Fictional titles and version badges illustrate the intended interface. No real course files or saved versions are loaded here.</p>
      <div className="mt-4 space-y-2">
        <RestrictedAction id="upload" label="Upload file" reason="Disabled here. Real uploads also need verified instructor access and configured file storage." />
        <RestrictedAction id="publish" label="Publish to class" reason="Disabled here. Class-wide file publishing is not enabled." />
      </div>
    </SampleCard>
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
