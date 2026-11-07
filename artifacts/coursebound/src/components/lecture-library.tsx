import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, BookMarked, ChevronLeft, ChevronRight, Eye, EyeOff, FileSearch, GraduationCap, Lightbulb, ListChecks, PenLine, Search, ShieldAlert } from 'lucide-react';
import { MathMarkdown, MathText } from '@/components/math-markdown';
import { cn } from '@/lib/utils';
import { lectureGuides, lectureExams, SLIDES, type LectureGuide, type LectureStudyCard, type LectureStudySection } from '@workspace/course-content';

export const sortedGuides = (): LectureGuide[] => [...lectureGuides].sort((a, b) => a.number - b.number);

export const libraryHref = () => '/materials?collection=slides';
export const lectureHref = (l: LectureGuide) => `/materials?collection=slides&lecture=${l.number}`;
export const cardHref = (l: LectureGuide, s: LectureStudySection, c: LectureStudyCard) =>
  `/materials?collection=slides&lecture=${l.number}&section=${encodeURIComponent(s.id)}&card=${encodeURIComponent(c.id)}`;
const originalHref = (id: string, fromCardId: string) =>
  `/materials?s=${encodeURIComponent(id)}&original=1&from=${encodeURIComponent(fromCardId)}`;

/** s22-p11 -> "Class 22, slide 11" */
export function sourceLabel(id: string) {
  const m = /^s(\d+)-p(\d+)$/.exec(id);
  if (m) return `Class ${m[1]}, slide ${m[2]}`;
  const t = /^tb-p(\d+)$/.exec(id);
  if (t) return `Textbook p. ${t[1]}`;
  return id;
}

const KIND_META = {
  concept: { label: 'Concept', icon: Lightbulb, tone: 'text-primary bg-primary/10 border-primary/25' },
  example: { label: 'Worked example', icon: ListChecks, tone: 'text-[hsl(var(--sage))] bg-[hsl(var(--sage)/0.1)] border-[hsl(var(--sage)/0.3)]' },
  practice: { label: 'Practice', icon: PenLine, tone: 'text-accent bg-accent/10 border-accent/30' },
} as const;

function KindTag({ kind }: { kind: LectureStudyCard['kind'] }) {
  const meta = KIND_META[kind];
  const Icon = meta.icon;
  return <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider', meta.tone)}><Icon className="h-3 w-3" />{meta.label}</span>;
}

const plain = (md: string) => md.replace(/\$\$?[^$]*\$\$?/g, ' [formula] ').replace(/[#*_>`|]/g, '').replace(/\s+/g, ' ').trim();
const clip = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n)}…` : s);

function Crumbs({ items }: { items: { label: string; href?: string }[] }) {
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

/* ---------------- Library ---------------- */

function ExamNotice({ exam, standalone = false }: { exam: typeof lectureExams[number]; standalone?: boolean }) {
  const Heading = standalone ? 'h1' : 'h2';
  return (
    <div data-testid={`notice-midterm-${exam.number}`} className="grid grid-cols-[3rem_1fr] items-start gap-5 rounded-xl border border-primary/20 border-l-4 border-l-accent bg-primary/[0.035] px-5 py-6">
      <span className="font-display text-4xl font-semibold leading-none tabular-nums text-accent">{exam.number}</span>
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-muted-foreground"><GraduationCap aria-hidden="true" className="h-3.5 w-3.5" />Lecture {exam.number} · Exam day</p>
        <Heading className="mt-1 font-display text-2xl font-semibold text-primary">{exam.title}</Heading>
        <p className="mt-2 font-display text-lg font-semibold text-accent">{exam.message}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Read carefully, keep your reasoning clear, and take it one step at a time.</p>
      </div>
    </div>
  );
}

export function LectureLibrary() {
  const guides = useMemo(sortedGuides, []);
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);

  const hits = useMemo(() => {
    if (!words.length) return [];
    const out: { href: string; where: string; title: string; text: string; kind?: LectureStudyCard['kind'] }[] = [];
    const match = (s: string) => words.every(w => s.toLowerCase().includes(w));
    for (const exam of lectureExams) {
      if (match(`lecture ${exam.number} ${exam.title} exam day ${exam.message}`)) {
        out.push({ href: `${libraryHref()}&lecture=${exam.number}`, where: `Lecture ${exam.number} · Exam day`, title: exam.title, text: exam.message });
      }
    }
    for (const l of guides) {
      if (match(`lecture ${l.number} ${l.title} ${l.summary} ${l.objectives.join(' ')}`)) out.push({ href: lectureHref(l), where: `Lecture ${l.number}`, title: l.title, text: l.summary });
      for (const s of l.sections) {
        if (match(`${s.title} ${s.summary}`)) out.push({ href: lectureHref(l) + `#${s.id}`, where: `Lecture ${l.number} · Section`, title: s.title, text: s.summary });
        for (const c of s.cards) {
          // Searches title + body only; solutions are never indexed or shown.
          if (match(`${c.title} ${c.body}`)) out.push({ href: cardHref(l, s, c), where: `Lecture ${l.number} · ${s.title}`, title: c.title, text: plain(c.body), kind: c.kind });
        }
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guides, query]);

  const rows = useMemo(() => {
    const all: ({ kind: 'guide'; g: LectureGuide } | { kind: 'exam'; exam: typeof lectureExams[number] })[] = [
      ...guides.map(g => ({ kind: 'guide' as const, g })),
      ...lectureExams.map(exam => ({ kind: 'exam' as const, exam })),
    ];
    return all.sort((a, b) => (a.kind === 'guide' ? a.g.number : a.exam.number) - (b.kind === 'guide' ? b.g.number : b.exam.number));
  }, [guides]);

  return (
    <div className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Handout', href: '/materials' }, { label: 'Lecture revision library' }]} />
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-accent">{SLIDES.title}</p>
      <h1 data-testid="text-lecture-library-title" className="mt-1 font-display text-4xl font-semibold leading-tight text-primary md:text-5xl">Lecture revision library</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">Each lecture is broken into a few focused sections, and each section into single study pages: one concept, one worked example, or one practice prompt at a time. Rehearse the reasoning; open the original slide only to check.</p>
      <p className="mt-3 text-xs text-muted-foreground">Rights to the lecture material remain with {SLIDES.instructors}. Study pages are adapted for this demo and are not endorsed by the instructors.</p>

      <div className="relative mt-6">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} data-testid="input-lecture-search"
          aria-label="Search lectures, sections, concepts and problems"
          placeholder="Search lectures, sections, concepts, problems…"
          className="w-full rounded-lg border border-input bg-card py-3 pl-10 pr-4 outline-none transition focus:border-primary" />
      </div>

      {words.length > 0 ? (
        <div className="mt-5">
          <p aria-live="polite" className="text-sm text-muted-foreground" data-testid="text-lecture-search-count">{hits.length} {hits.length === 1 ? 'match' : 'matches'} · solutions are never searched</p>
          {hits.length === 0 ? (
            <div data-testid="empty-lecture-search" className="mt-4 rounded-xl border border-dashed border-border bg-card/60 p-8 text-center">
              <FileSearch className="mx-auto h-6 w-6 text-muted-foreground" />
              <p className="mt-2 font-display text-lg font-semibold">Nothing matches “{query.trim()}”</p>
              <p className="mt-1 text-sm text-muted-foreground">Try a single concept word, like “pigeonhole” or “bijection”, or a lecture number.</p>
              <button onClick={() => setQuery('')} data-testid="button-clear-lecture-search" className="mt-3 text-sm font-semibold text-primary underline">Clear search</button>
            </div>
          ) : (
            <ol className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-card-border bg-card">
              {hits.slice(0, 60).map((h, i) => (
                <li key={i}>
                  <Link href={h.href} data-testid={`link-lecture-hit-${i}`} className="group flex items-start gap-3 px-5 py-4 transition hover:bg-secondary/60">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">{h.where}{h.kind && <KindTag kind={h.kind} />}</span>
                      <span className="mt-0.5 block font-display text-lg font-semibold group-hover:text-primary"><MathText source={h.title} /></span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{clip(plain(h.text))}</span>
                    </span>
                    <ArrowRight className="mt-6 h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      ) : guides.length === 0 ? (
        <div data-testid="empty-lecture-library" className="mt-6 space-y-3">
          {[0, 1, 2].map(i => <div key={i} className="h-24 animate-pulse rounded-xl border border-card-border bg-card/70" />)}
          <p className="text-sm text-muted-foreground">Curated lecture guides are still being prepared. Original slides remain available from citations.</p>
        </div>
      ) : (
        <ol className="mt-8 space-y-3">
          {rows.map(r => r.kind === 'exam' ? (
            <li key={`exam-${r.exam.number}`} id={`exam-${r.exam.number}`} className="scroll-mt-40">
              <ExamNotice exam={r.exam} />
            </li>
          ) : (
            <li key={r.g.id}>
              <Link href={lectureHref(r.g)} data-testid={`link-lecture-${r.g.number}`}
                className="group grid grid-cols-[3rem_1fr_auto] items-start gap-5 rounded-xl border border-card-border bg-card px-5 py-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md">
                <span className="font-display text-4xl font-semibold leading-none tabular-nums text-accent">{r.g.number}</span>
                <span className="min-w-0">
                  <span className="block text-[11px] uppercase tracking-[0.18em] text-muted-foreground">Lecture {r.g.number} · {r.g.sections.length} sections · {r.g.sections.reduce((n, s) => n + s.cards.length, 0)} pages</span>
                  <span className="mt-1 block font-display text-xl font-semibold leading-snug group-hover:text-primary"><MathText source={r.g.title} /></span>
                  <span className="mt-1 block text-sm text-muted-foreground"><MathText source={r.g.summary} /></span>
                  <span className="mt-3 hidden flex-wrap gap-1.5 md:flex">
                    {r.g.sections.map(s => <span key={s.id} className="rounded-md bg-secondary px-2 py-0.5 text-xs text-secondary-foreground"><MathText source={s.title} /></span>)}
                  </span>
                </span>
                <ArrowRight className="mt-2 h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* ---------------- Lecture overview ---------------- */

export function LectureOverview({ lecture }: { lecture: LectureGuide }) {
  const guides = useMemo(sortedGuides, []);
  const i = guides.findIndex(g => g.id === lecture.id);
  const prev = guides[i - 1];
  const next = guides[i + 1];
  useEffect(() => {
    const h = window.location.hash.slice(1);
    if (h) document.getElementById(h)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [lecture.id]);
  const excludedCount = lecture.excluded.reduce((n, e) => n + e.sourceIds.length, 0);

  return (
    <div key={lecture.id} className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Lecture library', href: libraryHref() }, { label: `Lecture ${lecture.number}` }]} />
      <div className="flex items-start gap-5">
        <span className="font-display text-6xl font-semibold leading-none tabular-nums text-accent md:text-7xl">{lecture.number}</span>
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Lecture {lecture.number}</p>
          <h1 data-testid="text-lecture-title" className="mt-1 font-display text-3xl font-semibold leading-tight text-primary md:text-4xl"><MathText source={lecture.title} /></h1>
        </div>
      </div>
      <p className="mt-4 text-lg leading-relaxed text-foreground/85"><MathText source={lecture.summary} /></p>

      {lecture.objectives.length > 0 && (
        <div className="mt-6 rounded-xl border border-card-border bg-card/70 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">After this lecture you should be able to</p>
          <ul className="mt-3 space-y-2">
            {lecture.objectives.map((o, k) => (
              <li key={k} className="flex gap-3 text-sm"><span className="font-mono text-xs text-accent">{String(k + 1).padStart(2, '0')}</span><MathText source={o} /></li>
            ))}
          </ul>
        </div>
      )}

      <h2 className="mt-10 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Sections</h2>
      <ol className="mt-3 space-y-4">
        {lecture.sections.map((s, si) => (
          <li key={s.id} id={s.id} data-testid={`section-lecture-${s.id}`} className="scroll-mt-40 rounded-xl border border-card-border bg-card p-5 shadow-sm">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-xs text-accent">{lecture.number}.{si + 1}</span>
              <h3 className="font-display text-xl font-semibold"><MathText source={s.title} /></h3>
            </div>
            <p className="mt-1 text-sm text-muted-foreground"><MathText source={s.summary} /></p>
            <ol className="mt-4 grid gap-2 sm:grid-cols-2">
              {s.cards.map((c, ci) => (
                <li key={c.id}>
                  <Link href={cardHref(lecture, s, c)} data-testid={`link-card-${c.id}`}
                    className="group flex h-full items-start gap-3 rounded-lg border border-border bg-background/60 px-3 py-2.5 transition hover:border-primary/50 hover:bg-secondary/50">
                    <span className="mt-0.5 font-mono text-[11px] text-muted-foreground">{ci + 1}</span>
                    <span className="min-w-0 flex-1">
                      <KindTag kind={c.kind} />
                      <span className="mt-1 block text-sm font-semibold leading-snug group-hover:text-primary"><MathText source={c.title} /></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>

      {excludedCount > 0 && (
        <details data-testid="details-excluded" className="mt-6 rounded-lg border border-border bg-card/50 p-4 text-sm">
          <summary className="cursor-pointer text-muted-foreground">{excludedCount} original {excludedCount === 1 ? 'slide was' : 'slides were'} left out of these study pages — why?</summary>
          <ul className="mt-3 space-y-2">
            {lecture.excluded.map((e, k) => (
              <li key={k} className="text-foreground/80">
                {e.reason}{' '}
                <span className="text-xs text-muted-foreground">({e.sourceIds.map((id, j) => <span key={id}>{j > 0 && ', '}<Link href={`/materials?s=${id}&original=1`} className="underline hover:text-primary">{sourceLabel(id)}</Link></span>)})</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-4 text-sm">
        {prev ? <Link href={lectureHref(prev)} data-testid="link-prev-lecture" className="inline-flex items-center gap-1 text-primary hover:underline"><ChevronLeft className="h-4 w-4" />Lecture {prev.number}</Link> : <span />}
        {next ? <Link href={lectureHref(next)} data-testid="link-next-lecture" className="inline-flex items-center gap-1 text-primary hover:underline">Lecture {next.number}<ChevronRight className="h-4 w-4" /></Link> : <span />}
      </div>
    </div>
  );
}

/* ---------------- Study page ---------------- */

export function StudyPage({ lecture, section, card, navigate }: { lecture: LectureGuide; section: LectureStudySection; card: LectureStudyCard; navigate: (to: string) => void }) {
  const flat = useMemo(() => lecture.sections.flatMap(s => s.cards.map(c => ({ s, c }))), [lecture]);
  const pos = flat.findIndex(x => x.c.id === card.id);
  const prev = flat[pos - 1];
  const next = flat[pos + 1];
  const si = lecture.sections.findIndex(s => s.id === section.id);
  const ci = section.cards.findIndex(c => c.id === card.id);

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [card.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft' && prev) navigate(cardHref(lecture, prev.s, prev.c));
      if (e.key === 'ArrowRight' && next) navigate(cardHref(lecture, next.s, next.c));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.id, prev?.c.id, next?.c.id]);

  return (
    <div className="grid gap-8 2xl:grid-cols-[1fr_220px]">
      <div className="min-w-0">
        <Crumbs items={[{ label: 'Lecture library', href: libraryHref() }, { label: `Lecture ${lecture.number}`, href: lectureHref(lecture) }, { label: section.title }]} />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-w-0 items-center gap-2 text-sm">
            <span className="sr-only">Jump to section</span>
            <select value={section.id} data-testid="select-section"
              onChange={e => { const s = lecture.sections.find(x => x.id === e.target.value); if (s?.cards[0]) navigate(cardHref(lecture, s, s.cards[0])); }}
              className="max-w-[16rem] truncate rounded-md border border-input bg-card px-2 py-1.5 text-sm outline-none focus:border-primary">
              {lecture.sections.map((s, k) => <option key={s.id} value={s.id}>{lecture.number}.{k + 1} {plain(s.title)}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-2">
            <button onClick={() => prev && navigate(cardHref(lecture, prev.s, prev.c))} disabled={!prev} data-testid="button-study-previous" aria-label="Previous study page"
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30"><ChevronLeft className="h-4 w-4" />Prev</button>
            <span data-testid="text-study-position" className="font-mono text-xs text-muted-foreground">{pos + 1} / {flat.length}</span>
            <button onClick={() => next && navigate(cardHref(lecture, next.s, next.c))} disabled={!next} data-testid="button-study-next" aria-label="Next study page"
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30">Next<ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="mb-4 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full origin-left rounded-full bg-accent transition-transform duration-500" style={{ transform: `scaleX(${(pos + 1) / flat.length})` }} /></div>

        <article key={card.id} data-testid={`card-study-${card.id}`} className="animate-in fade-in slide-in-from-right-2 rounded-2xl border border-card-border bg-card p-6 shadow-lg duration-300 md:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <KindTag kind={card.kind} />
            {card.solutionKind === 'ai' && <span data-testid="tag-lecture-ai-solution" className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">AI reference solution</span>}
            <span className="font-mono text-xs text-muted-foreground">Lecture {lecture.number} · §{si + 1} · page {ci + 1} of {section.cards.length}</span>
          </div>
          <h1 data-testid="text-card-title" className="mt-3 font-display text-2xl font-semibold leading-tight text-primary md:text-3xl"><MathText source={card.title} /></h1>
          <MathMarkdown source={card.body} className="mt-5 font-display" />

          {(card.kind === 'example' || card.kind === 'practice') && card.solution && (
            <SolutionReveal key={card.id} cardId={card.id} solution={card.solution}
              ai={card.solutionKind === 'ai'} sourceIds={card.solutionKind === 'ai' ? card.sourceIds : card.solutionSourceIds} checks={card.checks} />
          )}
          {card.kind === 'example' && !card.solution && <p className="mt-8 rounded-lg border border-dashed border-border bg-secondary/40 p-4 text-sm text-muted-foreground">The original slides do not include a worked solution for this example.</p>}
          {card.kind === 'practice' && !card.solution && (
            <p data-testid="text-practice-note" className="mt-8 rounded-lg border border-accent/30 bg-accent/5 p-4 text-sm text-foreground/80">
              <span className="font-semibold text-accent">No solution is provided for this one.</span> The lecture slides leave it as an exercise. Write your own attempt, then check your reasoning with the tutor or in class.
            </p>
          )}

          {card.kind !== 'example' && !card.solution && card.checks.length > 0 && (
            <div className="mt-8 rounded-lg border border-accent/40 bg-accent/5 p-4 text-sm">
              <p className="flex items-center gap-1.5 font-semibold text-accent"><ShieldAlert className="h-4 w-4" />Verify against the original slide</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-foreground/80">{card.checks.map((c, k) => <li key={k}><MathText source={c} /></li>)}</ul>
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
            <BookMarked className="h-3.5 w-3.5" />
            <span>Adapted from</span>
            {card.sourceIds.map(id => (
              <Link key={id} href={originalHref(id, card.id)} data-testid={`link-original-${id}`} className="font-semibold text-primary underline-offset-2 hover:underline">{sourceLabel(id)}</Link>
            ))}
            <span className="w-full pt-1">Original source opens the slide as extracted. Rights remain with the instructors; not instructor-endorsed.</span>
          </div>
        </article>

        <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
          {prev ? (
            <Link href={cardHref(lecture, prev.s, prev.c)} data-testid="link-study-prev" className="group rounded-xl border border-border bg-card/60 p-3 transition hover:border-primary/50">
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><ArrowLeft className="h-3 w-3" />Previous</span>
              <span className="mt-0.5 block truncate font-semibold group-hover:text-primary"><MathText source={prev.c.title} /></span>
            </Link>
          ) : <Link href={lectureHref(lecture)} className="rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground hover:text-primary">Back to lecture overview</Link>}
          {next ? (
            <Link href={cardHref(lecture, next.s, next.c)} data-testid="link-study-next" className="group rounded-xl border border-border bg-card/60 p-3 text-right transition hover:border-primary/50">
              <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">Next{next.s.id !== section.id && ' section'}<ArrowRight className="h-3 w-3" /></span>
              <span className="mt-0.5 block truncate font-semibold group-hover:text-primary"><MathText source={next.c.title} /></span>
            </Link>
          ) : <Link href={lectureHref(lecture)} data-testid="link-study-finish" className="rounded-xl border border-dashed border-border p-3 text-right text-xs text-muted-foreground hover:text-primary">End of Lecture {lecture.number} · back to overview</Link>}
        </div>
        <p className="mt-3 hidden text-center text-xs text-muted-foreground md:block">Tip: use the arrow keys to move between pages</p>
      </div>

      <aside className="hidden 2xl:block">
        <div className="sticky top-40">
          <p className="mb-2 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">In this section</p>
          <ol className="space-y-1 border-l border-border">
            {section.cards.map((c, k) => (
              <li key={c.id}>
                <Link href={cardHref(lecture, section, c)} data-testid={`link-outline-${c.id}`}
                  className={cn('-ml-px block border-l-2 border-transparent py-1 pl-3 text-xs leading-snug transition hover:text-primary', c.id === card.id ? 'border-accent font-semibold text-primary' : 'text-muted-foreground')}>
                  {k + 1}. <MathText source={c.title} />
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}

function SolutionReveal({ cardId, solution, sourceIds, checks, ai = false }: { cardId: string; solution: string; sourceIds: string[]; checks: string[]; ai?: boolean }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="mt-8">
      <button onClick={() => setShown(v => !v)} aria-expanded={shown} aria-controls="study-solution" data-testid="button-show-solution"
        className={cn('inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition active:scale-[0.98]',
          shown ? 'border border-border bg-background text-foreground hover:border-primary' : 'bg-primary text-primary-foreground shadow-md hover:-translate-y-0.5')}>
        {shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{shown ? 'Hide solution' : 'Show solution'}
      </button>
      {!shown && <p className="mt-2 text-xs text-muted-foreground">Try it on paper first. {ai ? 'An AI reference solution is available, following the lecture methods.' : 'The solution comes from the lecture slides.'}</p>}
      {shown && (
        <div id="study-solution" data-testid="text-solution" className={cn('mt-4 animate-in fade-in slide-in-from-top-1 rounded-xl border p-5 duration-300 margin-rule', ai ? 'border-accent/40 bg-accent/[0.05]' : 'border-[hsl(var(--sage)/0.35)] bg-[hsl(var(--sage)/0.06)]')}>
          <p className={cn('mb-2 text-[11px] font-semibold uppercase tracking-[0.2em]', ai ? 'text-accent' : 'text-[hsl(var(--sage))]')}>{ai ? 'AI reference solution' : 'Solution'}</p>
          {ai && <p className="mb-3 text-xs text-foreground/75">Prepared by AI using the lecture definitions, notation, and proof-writing style. This is not an instructor-written or approved answer; check the reasoning as you study.</p>}
          <MathMarkdown source={solution} compact />
          {checks.length > 0 && (
            <div className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
              <p className="font-semibold">Editorial notes · verify against the original</p>
              <ul className="mt-1 list-disc space-y-1 pl-4">{checks.map((note, i) => <li key={i}><MathText source={note} /></li>)}</ul>
            </div>
          )}
          {sourceIds.length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">{ai ? 'Course context, not a published answer: ' : 'From '}{sourceIds.map((id, j) => <span key={id}>{j > 0 && ', '}<Link href={originalHref(id, cardId)} className="underline hover:text-primary">{sourceLabel(id)}</Link></span>)}</p>
          )}
        </div>
      )}
    </div>
  );
}

export function LectureNotFound({ number }: { number: string }) {
  const n = Number(number);
  const exam = lectureExams.find(item => item.number === n);
  if (exam) return (
    <div>
      <Crumbs items={[{ label: 'Lecture library', href: libraryHref() }, { label: exam.title }]} />
      <ExamNotice exam={exam} standalone />
      <Link href={libraryHref()} data-testid="link-back-library" className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-primary underline"><ArrowLeft className="h-4 w-4" />Back to lecture library</Link>
    </div>
  );
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
      <p className="font-display text-2xl font-semibold text-primary">Lecture {number} is not in this library</p>
      <p className="mt-2 text-sm text-muted-foreground">That lecture or page could not be found. Please choose a lecture from the library.</p>
      <Link href={libraryHref()} data-testid="link-back-library" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary underline"><ArrowLeft className="h-4 w-4" />Lecture library</Link>
    </div>
  );
}
