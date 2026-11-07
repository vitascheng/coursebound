import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, ChevronRight, Eye, EyeOff, FileText, Lightbulb, ShieldAlert, Sparkles } from 'lucide-react';
import { MathMarkdown, MathText } from '@/components/math-markdown';
import { ProblemChat } from '@/components/problem-chat';
import { cn } from '@/lib/utils';
import { TEXTBOOK, textbookPages, textbookUnits, textbookProblems, textbookProblemUnits, textbookReadingForSource, problemDependenciesFor, problemReadingReferencesFor, type TextbookUnit, type TextbookSection, type TextbookProblem } from '@workspace/course-content';

/* ---------- routes ---------- */
export const textbookHref = (unitId?: string, sectionId?: string) =>
  `/materials?collection=textbook${unitId ? `&unit=${encodeURIComponent(unitId)}` : ''}${sectionId ? `&section=${encodeURIComponent(sectionId)}` : ''}`;
export const textbookPageHref = (id: string) => `/materials?s=${encodeURIComponent(id)}`;
export const problemsHref = (unitId?: string, sectionId?: string, problemId?: string) =>
  `/materials?collection=problems${unitId ? `&unit=${encodeURIComponent(unitId)}` : ''}${sectionId ? `&section=${encodeURIComponent(sectionId)}` : ''}${problemId ? `&problem=${encodeURIComponent(problemId)}` : ''}`;

const pageMap = new Map(textbookPages.map(p => [p.id, p]));
export const bookPageLabel = (id: string) => {
  const p = pageMap.get(id);
  const m = p ? / · book p\.\s*(\S+)/.exec(p.section) : null;
  const pdf = /^tb-p(\d+)$/.exec(id)?.[1];
  return m ? `Book p. ${m[1]}` : pdf ? `PDF p. ${pdf}` : id;
};
export const sectionLabel = (s: { id: string }) => (s.id.endsWith('.intro') ? s.id.replace('.intro', '') : s.id);
const plain = (md: string) => md.replace(/\$\$?[^$]*\$\$?/g, ' [formula] ').replace(/[#*_>`|]/g, '').replace(/\s+/g, ' ').trim();
const clip = (s: string, n = 150) => (s.length > n ? `${s.slice(0, n)}…` : s);

/* ---------- problem grouping ---------- */
export function problemSectionsFor(unitId: string) {
  const unit = textbookUnits.find(u => u.id === unitId);
  const groups = new Map<string, TextbookProblem[]>();
  for (const p of textbookProblems) if (p.unitId === unitId) groups.set(p.sectionId, [...(groups.get(p.sectionId) ?? []), p]);
  return [...groups.entries()].map(([id, problems]) => ({ id, title: unit?.sections.find(s => s.id === id)?.title ?? (/\.(intro|E)$/.test(id) ? 'Chapter exercises' : `Section ${id}`), problems }));
}

export const KIND_META = {
  published: { label: 'Book answer', tone: 'text-[hsl(var(--sage))] border-[hsl(var(--sage)/0.35)] bg-[hsl(var(--sage)/0.08)]' },
  ai: { label: 'AI reference solution', tone: 'text-accent border-accent/40 bg-accent/10' },
  unavailable: { label: 'Unresolved or limited', tone: 'text-muted-foreground border-border bg-secondary/60' },
} as const;
export function SolutionTag({ kind }: { kind: TextbookProblem['solutionKind'] }) {
  const m = KIND_META[kind];
  return <span data-testid={`tag-solution-${kind}`} className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider', m.tone)}>{kind === 'ai' && <Sparkles className="h-3 w-3" />}{m.label}</span>;
}

/* ---------- shared bits ---------- */
export function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="h-3 w-3 opacity-50" />}
          {it.href ? <Link href={it.href} data-testid={`link-crumb-${i}`} className="hover:text-primary hover:underline"><MathText source={it.label} /></Link> : <span className="font-semibold text-foreground"><MathText source={it.label} /></span>}
        </span>
      ))}
    </nav>
  );
}

function Missing({ what, href, back }: { what: string; href: string; back: string }) {
  return (
    <div data-testid="text-collection-not-found" className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
      <p className="font-display text-2xl font-semibold text-primary">{what} was not found</p>
      <p className="mt-2 text-sm text-muted-foreground">The link may be out of date. Choose from the table of contents instead.</p>
      <Link href={href} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary underline"><ArrowLeft className="h-4 w-4" />{back}</Link>
    </div>
  );
}

function UnitRow({ number, title, meta, href, testid, chips }: { number: string; title: string; meta: string; href: string; testid: string; chips?: string[] }) {
  return (
    <Link href={href} data-testid={testid}
      className="group grid grid-cols-[3rem_1fr_auto] items-start gap-5 rounded-xl border border-card-border bg-card px-5 py-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
      <span className="font-display text-4xl font-semibold leading-none tabular-nums text-accent">{number}</span>
      <span className="min-w-0">
        <span className="block text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{meta}</span>
        <span className="mt-1 block font-display text-xl font-semibold leading-snug group-hover:text-primary"><MathText source={title} /></span>
        {chips && chips.length > 0 && <span className="mt-3 hidden flex-wrap gap-1.5 md:flex">{chips.map(c => <span key={c} className="rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">{c}</span>)}</span>}
      </span>
      <ArrowRight className="mt-2 h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
    </Link>
  );
}

function Licence() {
  return <p className="mt-3 text-xs text-muted-foreground">Adapted from <span className="font-semibold">{TEXTBOOK.title}</span> by {TEXTBOOK.author}, v{TEXTBOOK.version}, under <a href={TEXTBOOK.licenseUrl} target="_blank" rel="noreferrer" className="underline hover:text-primary">{TEXTBOOK.license}</a>. Adaptations are not endorsed by the author or by course faculty.</p>;
}

/* ================= Textbook ================= */

export function TextbookContents() {
  return (
    <div className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Materials', href: '/materials' }, { label: 'Textbook' }]} />
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">Textbook</p>
      <h1 data-testid="text-textbook-title" className="mt-1 font-display text-4xl font-semibold leading-tight text-primary md:text-5xl">{TEXTBOOK.title}</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">Read by chapter, then by section. Each section opens as a short run of typeset pages you can step through.</p>
      <Licence />
      <ol className="mt-8 space-y-3">
        {textbookUnits.map(u => (
          <li key={u.id}><UnitRow number={u.number} title={u.title} href={textbookHref(u.id)} testid={`link-textbook-${u.id}`}
            meta={`${/^\d+$/.test(u.number) ? 'Chapter' : 'Appendix'} ${u.number} · ${u.sections.length} sections`} chips={u.sections.map(sectionLabel)} /></li>
        ))}
      </ol>
    </div>
  );
}

export function TextbookUnitView({ unitId }: { unitId: string }) {
  const unit = textbookUnits.find(u => u.id === unitId);
  if (!unit) return <Missing what="That chapter" href={textbookHref()} back="Textbook contents" />;
  const i = textbookUnits.indexOf(unit);
  const prev = textbookUnits[i - 1];
  const next = textbookUnits[i + 1];
  const hasProblems = textbookProblems.some(p => p.unitId === unit.id);
  return (
    <div key={unit.id} className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Textbook', href: textbookHref() }, { label: `${unit.number} ${unit.title}` }]} />
      <div className="flex items-start gap-5">
        <span className="font-display text-6xl font-semibold leading-none tabular-nums text-accent md:text-7xl">{unit.number}</span>
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{/^\d+$/.test(unit.number) ? 'Chapter' : 'Appendix'} {unit.number}</p>
          <h1 data-testid="text-unit-title" className="mt-1 font-display text-3xl font-semibold leading-tight text-primary md:text-4xl"><MathText source={unit.title} /></h1>
        </div>
      </div>
      <ol className="mt-8 divide-y divide-border overflow-hidden rounded-xl border border-card-border bg-card">
        {unit.sections.map(s => (
          <li key={s.id}>
            <Link href={textbookHref(unit.id, s.id)} data-testid={`link-section-${s.id}`} className="group flex items-baseline gap-4 px-5 py-4 transition hover:bg-secondary/60">
              <span className="w-12 shrink-0 font-mono text-sm text-accent">{sectionLabel(s)}</span>
              <span className="min-w-0 flex-1 font-display text-lg font-semibold group-hover:text-primary"><MathText source={s.title} /></span>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">{s.sourceIds.length} {s.sourceIds.length === 1 ? 'page' : 'pages'}</span>
            </Link>
          </li>
        ))}
      </ol>
      {hasProblems && (
        <Link href={problemsHref(unit.id)} data-testid="link-unit-problems" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">Practise this chapter in the Additional Problem Set<ArrowRight className="h-4 w-4" /></Link>
      )}
      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-4 text-sm">
        {prev ? <Link href={textbookHref(prev.id)} data-testid="link-prev-unit" className="inline-flex items-center gap-1 text-primary hover:underline"><ChevronLeft className="h-4 w-4" />{prev.number} {prev.title}</Link> : <span />}
        {next ? <Link href={textbookHref(next.id)} data-testid="link-next-unit" className="inline-flex items-center gap-1 text-right text-primary hover:underline">{next.number} {next.title}<ChevronRight className="h-4 w-4" /></Link> : <span />}
      </div>
    </div>
  );
}

export function TextbookSectionView({ unitId, sectionId }: { unitId: string; sectionId: string }) {
  const unit = textbookUnits.find(u => u.id === unitId);
  const section = unit?.sections.find(s => s.id === sectionId);
  if (!unit || !section) return <Missing what="That section" href={unit ? textbookHref(unit.id) : textbookHref()} back={unit ? `Chapter ${unit.number}` : 'Textbook contents'} />;
  const flat = textbookUnits.flatMap(u => u.sections.map(s => ({ u, s })));
  const k = flat.findIndex(x => x.s.id === section.id);
  const prev = flat[k - 1];
  const next = flat[k + 1];
  return (
    <div key={section.id} className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Textbook', href: textbookHref() }, { label: `${unit.number} ${unit.title}`, href: textbookHref(unit.id) }, { label: `${sectionLabel(section)} ${section.title}` }]} />
      <p className="font-mono text-sm text-accent">§ {sectionLabel(section)}</p>
      <h1 data-testid="text-section-title" className="mt-1 font-display text-3xl font-semibold leading-tight text-primary md:text-4xl"><MathText source={section.title} /></h1>
      <p className="mt-2 text-sm text-muted-foreground">{section.sourceIds.length} readings · definitions, theorems and examples within § {sectionLabel(section)}. Original book numbering is retained.</p>
      <ol className="mt-6 space-y-2">
        {section.sourceIds.map((id, i) => {
          const reading = textbookReadingForSource(id);
          return (
          <li key={id}>
            <Link href={textbookPageHref(id)} data-testid={`link-page-${id}`} className="group flex items-start gap-4 rounded-xl border border-card-border bg-card px-5 py-4 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
              <span className="mt-0.5 font-display text-2xl font-semibold leading-none tabular-nums text-accent/80">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] uppercase tracking-wider text-muted-foreground">{bookPageLabel(id)} · <span className="font-mono normal-case">{id}</span></span>
                <span data-testid={`title-page-${id}`} className="mt-1 block font-display text-lg font-semibold leading-snug group-hover:text-primary"><MathText source={reading?.title ?? bookPageLabel(id)} /></span>
                {reading && <span className="mt-1 line-clamp-2 text-sm text-foreground/75"><MathText source={reading.preview} /></span>}
              </span>
              <ArrowRight className="mt-2 h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
            </Link>
          </li>
          );
        })}
      </ol>
      {section.sourceIds[0] && (
        <Link href={textbookPageHref(section.sourceIds[0])} data-testid="button-start-section" className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-md transition hover:-translate-y-0.5"><BookOpen className="h-4 w-4" />Start reading</Link>
      )}
      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-4 text-sm">
        {prev ? <Link href={textbookHref(prev.u.id, prev.s.id)} data-testid="link-prev-section" className="inline-flex items-center gap-1 text-primary hover:underline"><ChevronLeft className="h-4 w-4" />{sectionLabel(prev.s)} {prev.s.title}</Link> : <span />}
        {next ? <Link href={textbookHref(next.u.id, next.s.id)} data-testid="link-next-section" className="inline-flex items-center gap-1 text-right text-primary hover:underline">{sectionLabel(next.s)} {next.s.title}<ChevronRight className="h-4 w-4" /></Link> : <span />}
      </div>
    </div>
  );
}

/* ================= Additional Problem Set ================= */

export function ProblemContents() {
  return (
    <div className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Materials', href: '/materials' }, { label: 'Additional Problem Set' }]} />
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">Exercises from the textbook</p>
      <h1 data-testid="text-problems-title" className="mt-1 font-display text-4xl font-semibold leading-tight text-primary md:text-5xl">Additional Problem Set</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">One exercise at a time, by chapter and section. Solutions stay hidden until you ask for them. Answers printed in the book are marked as such; where the book has none, an AI reference solution is clearly labelled.</p>
      <Licence />
      {textbookProblemUnits.length === 0 ? (
        <div data-testid="empty-problems" className="mt-8 space-y-3">
          {[0, 1, 2].map(i => <div key={i} className="h-20 animate-pulse rounded-xl border border-card-border bg-card/70" />)}
          <p className="text-sm text-muted-foreground">The exercises are still being prepared. Please check back shortly.</p>
        </div>
      ) : (
        <ol className="mt-8 space-y-3">
          {textbookProblemUnits.map(u => {
            const secs = problemSectionsFor(u.id);
            const n = secs.reduce((a, s) => a + s.problems.length, 0);
            return <li key={u.id}><UnitRow number={u.number} title={u.title} href={problemsHref(u.id)} testid={`link-problems-${u.id}`} meta={`${secs.length} sections · ${n} problems`} /></li>;
          })}
        </ol>
      )}
    </div>
  );
}

function ProblemRow({ p, href }: { p: TextbookProblem; href: string }) {
  return (
    <Link href={href} data-testid={`link-problem-${p.id}`} className="group flex items-start gap-4 px-5 py-3.5 transition hover:bg-secondary/60">
      <span className="w-14 shrink-0 font-mono text-sm text-accent">{p.number}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug group-hover:text-primary"><MathText source={p.title} /></span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{clip(plain(p.body), 120)}</span>
        <span className="mt-2 block"><SolutionTag kind={p.solutionKind} /></span>
      </span>
    </Link>
  );
}

export function ProblemUnitView({ unitId }: { unitId: string }) {
  const unit = textbookProblemUnits.find(u => u.id === unitId);
  if (!unit) return <Missing what="That chapter" href={problemsHref()} back="Additional Problem Set" />;
  const secs = problemSectionsFor(unit.id);
  return (
    <div key={unit.id} className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Additional Problem Set', href: problemsHref() }, { label: `${unit.number} ${unit.title}` }]} />
      <div className="flex items-start gap-5">
        <span className="font-display text-6xl font-semibold leading-none tabular-nums text-accent md:text-7xl">{unit.number}</span>
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Problems · Chapter {unit.number}</p>
          <h1 data-testid="text-problem-unit-title" className="mt-1 font-display text-3xl font-semibold leading-tight text-primary md:text-4xl"><MathText source={unit.title} /></h1>
        </div>
      </div>
      <ol className="mt-8 space-y-4">
        {secs.map(s => (
          <li key={s.id} className="overflow-hidden rounded-xl border border-card-border bg-card shadow-sm">
            <Link href={problemsHref(unit.id, s.id)} data-testid={`link-problem-section-${s.id}`} className="group flex items-baseline gap-3 border-b border-border bg-secondary/30 px-5 py-3 hover:bg-secondary/60">
              <span className="font-mono text-xs text-accent">{sectionLabel(s)}</span>
              <span className="flex-1 font-display text-lg font-semibold group-hover:text-primary"><MathText source={s.title} /></span>
              <span className="font-mono text-xs text-muted-foreground">{s.problems.length}</span>
            </Link>
            <ol className="divide-y divide-border">
              {s.problems.slice(0, 4).map(p => <li key={p.id}><ProblemRow p={p} href={problemsHref(unit.id, s.id, p.id)} /></li>)}
            </ol>
            {s.problems.length > 4 && <Link href={problemsHref(unit.id, s.id)} className="block px-5 py-2 text-xs font-semibold text-primary hover:underline">All {s.problems.length} problems in {sectionLabel(s)}</Link>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ProblemSectionView({ unitId, sectionId }: { unitId: string; sectionId: string }) {
  const unit = textbookProblemUnits.find(u => u.id === unitId);
  const sec = unit ? problemSectionsFor(unit.id).find(s => s.id === sectionId) : undefined;
  if (!unit || !sec) return <Missing what="That problem section" href={unit ? problemsHref(unit.id) : problemsHref()} back="Back to problems" />;
  return (
    <div key={sec.id} className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Additional Problem Set', href: problemsHref() }, { label: `${unit.number} ${unit.title}`, href: problemsHref(unit.id) }, { label: `${sectionLabel(sec)} ${sec.title}` }]} />
      <p className="font-mono text-sm text-accent">§ {sectionLabel(sec)} · problems</p>
      <h1 data-testid="text-problem-section-title" className="mt-1 font-display text-3xl font-semibold leading-tight text-primary md:text-4xl"><MathText source={sec.title} /></h1>
      <ol className="mt-6 divide-y divide-border overflow-hidden rounded-xl border border-card-border bg-card">
        {sec.problems.map(p => <li key={p.id}><ProblemRow p={p} href={problemsHref(unit.id, sec.id, p.id)} /></li>)}
      </ol>
    </div>
  );
}

export function ProblemPage({ problem, navigate }: { problem: TextbookProblem; navigate: (to: string) => void }) {
  const unit = textbookProblemUnits.find(u => u.id === problem.unitId);
  const secs = useMemo(() => problemSectionsFor(problem.unitId), [problem.unitId]);
  const sec = secs.find(s => s.id === problem.sectionId);
  const flat = useMemo(() => secs.flatMap(s => s.problems), [secs]);
  const pos = flat.findIndex(p => p.id === problem.id);
  const prev = flat[pos - 1];
  const next = flat[pos + 1];
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const go = (p?: TextbookProblem) => p && navigate(problemsHref(p.unitId, p.sectionId, p.id));

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [problem.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
      if (e.key === 'ArrowLeft' && prev) go(prev);
      if (e.key === 'ArrowRight' && next) go(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem.id, prev?.id, next?.id]);

  const meta = KIND_META[problem.solutionKind];
  const dependencies = problemDependenciesFor(problem);
  const readingReferences = problemReadingReferencesFor(problem);
  const solutionText = problem.solution ?? (problem.solutionKind === 'unavailable'
    ? 'A complete reference solution cannot be supplied for this exercise. See the limitation notes below; an open question or missing information must not be treated as a solved result.'
    : null);
  return (
    <div>
      <Crumbs items={[
        { label: 'Additional Problem Set', href: problemsHref() },
        { label: unit ? `${unit.number} ${unit.title}` : problem.unitId, href: problemsHref(problem.unitId) },
        { label: `${sectionLabel({ id: problem.sectionId })} ${sec?.title ?? ''}`, href: problemsHref(problem.unitId, problem.sectionId) },
        { label: `Problem ${problem.number}` },
      ]} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={problemsHref(problem.unitId, problem.sectionId)} data-testid="link-back-problem-section" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />Section {sectionLabel({ id: problem.sectionId })}</Link>
        <div className="flex items-center gap-2">
          <button onClick={() => go(prev)} disabled={!prev} data-testid="button-problem-previous" className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30"><ChevronLeft className="h-4 w-4" />Prev</button>
          <span data-testid="text-problem-position" className="font-mono text-xs text-muted-foreground">{pos + 1} / {flat.length}</span>
          <button onClick={() => go(next)} disabled={!next} data-testid="button-problem-next" className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30">Next<ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="mb-4 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full origin-left rounded-full bg-accent transition-transform duration-500" style={{ transform: `scaleX(${(pos + 1) / Math.max(1, flat.length)})` }} /></div>

      <article key={`question-${problem.id}`} data-testid={`card-problem-${problem.id}`} className="animate-in fade-in slide-in-from-right-2 rounded-2xl border border-card-border bg-card p-6 shadow-lg duration-300 md:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-accent">Problem {problem.number}</span>
          <SolutionTag kind={problem.solutionKind} />
        </div>
        <h1 data-testid="text-problem-title" className="mt-3 font-display text-2xl font-semibold leading-tight text-primary md:text-3xl"><MathText source={problem.title} className="block max-w-full overflow-x-auto" /></h1>
        <MathMarkdown source={problem.body} className="mt-5 font-display" />
        {readingReferences.length > 0 && (
          <p className="mt-4 flex flex-wrap gap-x-3 gap-y-2 text-xs text-muted-foreground">Referenced in the question:
            {readingReferences.map(r => <Link key={r.label} href={textbookPageHref(r.sourceId)} className="font-semibold text-primary underline">{r.label}</Link>)}
          </p>
        )}
        {dependencies.length > 0 && (
          <details className="mt-4 rounded-lg border border-border bg-background/50 p-4 text-sm">
            <summary className="cursor-pointer font-semibold text-primary">Referenced exercise statements</summary>
            <div className="mt-3 space-y-4">{dependencies.map(p => (
              <div key={p.id}>
                <p className="mb-2 text-xs font-semibold text-accent">Exercise {p.number}</p>
                <MathMarkdown source={p.body} compact />
              </div>
            ))}</div>
          </details>
        )}

        {problem.hint && (
          <div className="mt-6">
            <button onClick={() => setShowHint(v => !v)} aria-expanded={showHint} data-testid="button-show-problem-hint" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary underline-offset-2 hover:underline"><Lightbulb className="h-4 w-4" />{showHint ? 'Hide hint' : 'Show hint'}</button>
            {showHint && <div data-testid="text-problem-hint" className="mt-2 animate-in fade-in slide-in-from-top-1 rounded-lg border border-primary/20 bg-primary/[0.04] p-4 duration-300"><p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">Hint from the book</p><MathMarkdown source={problem.hint} compact /></div>}
          </div>
        )}

        {!solutionText ? (
          <p data-testid="text-solution-unavailable" className="mt-8 rounded-lg border border-dashed border-border bg-secondary/40 p-4 text-sm text-muted-foreground">No solution is available for this problem. The book does not print one, and no reference solution has been prepared. Work it through, then use the tutor below to check your reasoning.</p>
        ) : (
          <div className="mt-8">
            <button onClick={() => setShowSolution(v => !v)} aria-expanded={showSolution} aria-controls="problem-solution" data-testid="button-show-problem-solution"
              className={cn('inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition active:scale-[0.98]', showSolution ? 'border border-border bg-background text-foreground hover:border-primary' : 'bg-primary text-primary-foreground shadow-md hover:-translate-y-0.5')}>
              {showSolution ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{showSolution ? 'Hide solution' : problem.solutionKind === 'unavailable' ? 'Show solution status' : 'Show solution'}
            </button>
            {!showSolution && <p className="mt-2 text-xs text-muted-foreground">Try it on paper first. {problem.solutionKind === 'ai' ? 'This one is an AI reference solution, not a published answer.' : problem.solutionKind === 'published' ? 'This answer is printed in the book.' : 'This exercise has an unresolved question or a stated limitation.'}</p>}
            {showSolution && (
              <div id="problem-solution" data-testid="text-problem-solution" className={cn('mt-4 animate-in fade-in slide-in-from-top-1 rounded-xl border p-5 duration-300 margin-rule', problem.solutionKind === 'ai' ? 'border-accent/40 bg-accent/[0.05]' : 'border-[hsl(var(--sage)/0.35)] bg-[hsl(var(--sage)/0.06)]')}>
                <div className="mb-3 flex flex-wrap items-center gap-2"><SolutionTag kind={problem.solutionKind} /></div>
                {problem.solutionKind === 'ai' && <p className="mb-3 text-xs text-foreground/75">Written by AI in the style of the book and lectures, because the book prints no answer for this exercise. It is not a published answer; check each step.</p>}
                <MathMarkdown source={solutionText} compact />
                {problem.checks.length > 0 && (
                  <div className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
                    <p className="font-semibold">Editorial notes · verify against the original</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4">{problem.checks.map((c, i) => <li key={i}><MathText source={c} /></li>)}</ul>
                  </div>
                )}
                {problem.answerPages.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{problem.solutionKind === 'published' ? meta.label : 'Published hint'}: PDF {problem.answerPages.map(n => `p. ${n}`).join(', ')}{problem.solutionKind === 'ai' && '. The AI reference solution was prepared separately.'}</p>}
              </div>
            )}
          </div>
        )}

        <details data-testid="details-problem-audit" className="mt-8 rounded-lg border border-border bg-background/50 p-4 text-sm">
          <summary className="cursor-pointer text-muted-foreground"><ShieldAlert className="mr-1 inline h-4 w-4" />Original extraction · PDF {problem.sourcePages.map(n => `p. ${n}`).join(', ') || 'page unknown'}</summary>
          <p className="mt-3 whitespace-pre-wrap font-mono text-xs leading-relaxed text-foreground/80">{problem.rawText}</p>
        </details>

        <p className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground"><FileText className="h-3.5 w-3.5" />Exercise from {TEXTBOOK.title}, {TEXTBOOK.author} · {TEXTBOOK.license}. Not endorsed by the author or course faculty.</p>
      </article>

      <ProblemChat key={`conversation-${problem.id}`} problemId={problem.id} solutionRevealed={showSolution} />

      <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
        {prev ? <Link href={problemsHref(prev.unitId, prev.sectionId, prev.id)} data-testid="link-problem-prev" className="group rounded-xl border border-border bg-card/60 p-3 transition hover:border-primary/50"><span className="flex items-center gap-1 text-xs text-muted-foreground"><ArrowLeft className="h-3 w-3" />Problem {prev.number}</span><span className="mt-0.5 block truncate font-semibold group-hover:text-primary"><MathText source={prev.title} /></span></Link> : <span />}
        {next ? <Link href={problemsHref(next.unitId, next.sectionId, next.id)} data-testid="link-problem-next" className="group rounded-xl border border-border bg-card/60 p-3 text-right transition hover:border-primary/50"><span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">Problem {next.number}<ArrowRight className="h-3 w-3" /></span><span className="mt-0.5 block truncate font-semibold group-hover:text-primary"><MathText source={next.title} /></span></Link> : <span />}
      </div>
    </div>
  );
}

export type { TextbookUnit, TextbookSection };
