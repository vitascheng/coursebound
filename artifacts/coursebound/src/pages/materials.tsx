import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, ChevronRight, FileSearch, FileText, ListChecks, Presentation, Search, ShieldAlert } from 'lucide-react';
import { useCourse } from '@/hooks/use-course';
import { MathMarkdown, MathText } from '@/components/math-markdown';
import { cn } from '@/lib/utils';
import { TEXTBOOK, SLIDES, textbookPages, formattedFor, lectureGuides, lectureLocationForSource, textbookUnits, textbookProblems, textbookProblemUnits, textbookLocationForSource, textbookReadingForSource, problemById } from '@workspace/course-content';
import { LectureLibrary, LectureOverview, StudyPage, LectureNotFound, cardHref, lectureHref, libraryHref } from '@/components/lecture-library';
import { TextbookContents, TextbookUnitView, TextbookSectionView, ProblemContents, ProblemUnitView, ProblemSectionView, ProblemPage, SolutionTag, Crumbs, textbookHref, problemsHref, sectionLabel, bookPageLabel, problemSectionsFor } from '@/components/textbook-library';

type Collection = 'home' | 'notes' | 'textbook' | 'problems' | 'slides';
const collectionOf = (id: string): 'notes' | 'textbook' | 'slides' => (id.startsWith('tb-') ? 'textbook' : /^s\d/.test(id) ? 'slides' : 'notes');
const COLLECTION_LABEL = { notes: 'Supplementary note', textbook: 'Textbook page', slides: 'Lecture slide' } as const;
const isSlide = (id: string) => /^s\d/.test(id);
function curatedHrefFor(id: string, preferredCardId?: string) {
  const loc = lectureLocationForSource(id, preferredCardId);
  if (!loc) return undefined;
  return loc.section && loc.card ? cardHref(loc.lecture, loc.section, loc.card) : lectureHref(loc.lecture);
}
const plain = (md: string) => md.replace(/\$\$?[^$]*\$\$?/g, ' [formula] ').replace(/[#*_>`|]/g, '').replace(/\s+/g, ' ').trim();
const clip = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n)}…` : s);

type Hit = { href: string; where: string; title: string; text?: string; kind: 'unit' | 'section' | 'problem' | 'note'; problemKind?: 'published' | 'ai' | 'unavailable' };

export default function MaterialsPage() {
  const { course, loading, bundled } = useCourse();
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const target = params.get('s');
  const original = params.get('original') === '1';
  const fromCard = params.get('from') ?? undefined;
  const collParam = params.get('collection');
  const unitParam = params.get('unit');
  const sectionParam = params.get('section');
  const lectureParam = params.get('lecture');
  const cardParam = params.get('card');
  const problemParam = params.get('problem');
  const collection: Collection = target ? 'home' : collParam === 'slides' || collParam === 'textbook' || collParam === 'problems' || collParam === 'notes' ? collParam : 'home';
  const redirectTo = target && isSlide(target) && !original ? curatedHrefFor(target) : undefined;
  useEffect(() => { if (redirectTo) navigate(redirectTo, { replace: true }); }, [redirectTo, navigate]);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'formatted' | 'original'>('formatted');

  const notes = useMemo(() => course.materials.filter(m => collectionOf(m.id) === 'notes'), [course.materials]);
  const current = target && !redirectTo ? course.materials.find(m => m.id === target) : undefined;
  const tbLoc = current && collectionOf(current.id) === 'textbook' ? textbookLocationForSource(current.id) : undefined;
  const slideSequence = useMemo(() => course.materials.filter(m => isSlide(m.id)), [course.materials]);
  const sequenceIds: string[] = !current ? [] : isSlide(current.id) ? slideSequence.map(m => m.id) : tbLoc ? tbLoc.section.sourceIds : collectionOf(current.id) === 'notes' ? notes.map(m => m.id) : [current.id];
  const index = current ? sequenceIds.indexOf(current.id) : -1;
  const prevId = index > 0 ? sequenceIds[index - 1] : undefined;
  const nextId = index >= 0 && index < sequenceIds.length - 1 ? sequenceIds[index + 1] : undefined;
  const open = (id: string) => navigate(isSlide(id) ? `/materials?s=${id}&original=1` : `/materials?s=${id}`);

  // Search: titles, section numbers and problem statements only. Never solutions, hints or checks.
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hits = useMemo(() => {
    if (!words.length) return [] as Hit[];
    const match = (s: string) => words.every(w => s.toLowerCase().includes(w));
    const out: Hit[] = [];
    for (const u of textbookUnits) {
      if (match(`chapter ${u.number} ${u.title}`)) out.push({ href: textbookHref(u.id), where: `Textbook · Chapter ${u.number}`, title: u.title, kind: 'unit' });
      for (const s of u.sections) if (match(`${s.id} ${sectionLabel(s)} ${s.title}`)) out.push({ href: textbookHref(u.id, s.id), where: `Textbook · § ${sectionLabel(s)}`, title: s.title, kind: 'section' });
    }
    for (const u of textbookProblemUnits) for (const s of problemSectionsFor(u.id)) for (const p of s.problems) {
      if (match(`problem ${p.number} ${p.title} ${p.body}`)) out.push({ href: problemsHref(p.unitId, p.sectionId, p.id), where: `Problem ${p.number} · § ${sectionLabel(s)}`, title: p.title, text: p.body, kind: 'problem', problemKind: p.solutionKind });
    }
    for (const n of notes) if (match(`${n.title} ${n.section}`)) out.push({ href: `/materials?s=${n.id}`, where: 'Supplementary note', title: `${n.title}: ${n.section}`, kind: 'note' });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, notes]);

  useEffect(() => { if (target) window.scrollTo({ top: 0, behavior: 'smooth' }); }, [target]);
  useEffect(() => { if (original && target && isSlide(target)) setView('original'); }, [original, target]);
  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable)) return;
      if (e.key === 'ArrowLeft' && prevId) open(prevId);
      if (e.key === 'ArrowRight' && nextId) open(nextId);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, prevId, nextId]);

  const lecture = collection === 'slides' && lectureParam ? lectureGuides.find(l => String(l.number) === lectureParam) : undefined;
  const studySection = lecture && sectionParam ? lecture.sections.find(s => s.id === sectionParam) : undefined;
  const studyCard = studySection && cardParam ? studySection.cards.find(c => c.id === cardParam) : undefined;
  const problem = collection === 'problems' && problemParam ? problemById(problemParam) : undefined;
  const formatted = current ? formattedFor(current.id) : undefined;

  const activeKey: Collection = current ? (isSlide(current.id) ? 'slides' : collectionOf(current.id)) : collection;
  const NAV: [Collection, string, number, string][] = [
    ['home', 'All materials', 0, '/materials'],
    ['textbook', 'Textbook', textbookUnits.length, textbookHref()],
    ['problems', 'Additional Problem Set', textbookProblems.length, problemsHref()],
    ['slides', 'Lecture slides', lectureGuides.length, libraryHref()],
    ['notes', 'Supplementary notes', notes.length, '/materials?collection=notes'],
  ];

  let body;
  if (redirectTo) body = <div className="h-64 animate-pulse rounded-2xl border border-card-border bg-card/70" />;
  else if (current) body = (
    <SourceReader source={current} formatted={formatted} view={view} setView={setView}
      position={index >= 0 ? { index, total: sequenceIds.length } : undefined}
      crumbs={tbLoc ? [{ label: 'Textbook', href: textbookHref() }, { label: `${tbLoc.unit.number} ${tbLoc.unit.title}`, href: textbookHref(tbLoc.unit.id) }, { label: `${sectionLabel(tbLoc.section)} ${tbLoc.section.title}`, href: textbookHref(tbLoc.unit.id, tbLoc.section.id) }, { label: bookPageLabel(current.id) }] : undefined}
      onPrev={prevId ? () => open(prevId) : undefined} onNext={nextId ? () => open(nextId) : undefined}
      closeLabel={isSlide(current.id) ? 'Lecture library' : tbLoc ? `Section ${sectionLabel(tbLoc.section)}` : collectionOf(current.id) === 'notes' ? 'Supplementary notes' : 'All materials'}
      onClose={() => navigate(isSlide(current.id) ? libraryHref() : tbLoc ? textbookHref(tbLoc.unit.id, tbLoc.section.id) : collectionOf(current.id) === 'notes' ? '/materials?collection=notes' : '/materials')}
      curatedHref={isSlide(current.id) ? curatedHrefFor(current.id, fromCard) : undefined}
      endLabel={tbLoc && !nextId ? { label: `End of § ${sectionLabel(tbLoc.section)} · back to section`, href: textbookHref(tbLoc.unit.id, tbLoc.section.id) } : undefined} />
  );
  else if (target) body = (
    <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
      <p className="font-display text-2xl font-semibold text-primary">{loading ? 'Loading source' : `Source ${target} was not found`}</p>
      <Link href="/materials" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary underline"><ArrowLeft className="h-4 w-4" />All materials</Link>
    </div>
  );
  else if (collection === 'slides') body = lectureParam ? (!lecture ? <LectureNotFound number={lectureParam} /> : studySection && studyCard ? <StudyPage lecture={lecture} section={studySection} card={studyCard} navigate={navigate} /> : <LectureOverview lecture={lecture} />) : <LectureLibrary />;
  else if (collection === 'textbook') body = unitParam && sectionParam ? <TextbookSectionView unitId={unitParam} sectionId={sectionParam} /> : unitParam ? <TextbookUnitView unitId={unitParam} /> : <TextbookContents />;
  else if (collection === 'problems') body = problemParam ? (problem ? <ProblemPage key={problem.id} problem={problem} navigate={navigate} /> : (
    <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
      <p className="font-display text-2xl font-semibold text-primary">That problem was not found</p>
      <Link href={problemsHref()} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary underline"><ArrowLeft className="h-4 w-4" />Additional Problem Set</Link>
    </div>
  )) : unitParam && sectionParam ? <ProblemSectionView unitId={unitParam} sectionId={sectionParam} /> : unitParam ? <ProblemUnitView unitId={unitParam} /> : <ProblemContents />;
  else if (collection === 'notes') body = (
    <div className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <Crumbs items={[{ label: 'Materials', href: '/materials' }, { label: 'Supplementary notes' }]} />
      <h1 className="font-display text-4xl font-semibold text-primary">Supplementary notes</h1>
      <p className="mt-2 text-sm text-muted-foreground">Short demo notes on induction. Not faculty material.</p>
      <ol className="mt-6 divide-y divide-border overflow-hidden rounded-xl border border-card-border bg-card">
        {notes.map(n => (
          <li key={n.id}><Link href={`/materials?s=${n.id}`} data-testid={`button-open-${n.id}`} className="group flex items-center gap-3 px-5 py-4 transition hover:bg-secondary/60">
            <FileText className="h-4 w-4 text-accent" /><span className="flex-1"><span className="block text-xs text-muted-foreground">{n.title}</span><span className="font-display text-lg font-semibold group-hover:text-primary">{n.section}</span></span><ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-1" />
          </Link></li>
        ))}
      </ol>
    </div>
  );
  else body = (
    <div className="animate-in fade-in slide-in-from-bottom-1 duration-300">
      <div className="mb-3 inline-flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-wider">
        <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-accent">Textbook-connected demo</span>
        <span className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">Not approved by real faculty</span>
        <span data-testid="text-material-source" className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">{bundled ? 'Bundled copy' : 'Served by course API'}</span>
      </div>
      <p className="font-mono text-sm text-muted-foreground">{course.code}</p>
      <h1 data-testid="text-course-title" className="font-display text-4xl font-semibold leading-tight text-primary md:text-5xl">{course.title}</h1>
      <p className="mt-2 text-lg text-muted-foreground">{course.topic}</p>

      <div className="relative mt-6">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} data-testid="input-materials-search" aria-label="Search chapters, sections and problems"
          placeholder="Search chapters, sections (4.2) or problem statements"
          className="w-full rounded-lg border border-input bg-card py-3 pl-10 pr-4 outline-none transition focus:border-primary" />
      </div>

      {words.length > 0 ? (
        <div className="mt-5">
          <p aria-live="polite" data-testid="text-materials-search-count" className="text-sm text-muted-foreground">{hits.length} {hits.length === 1 ? 'match' : 'matches'} · solutions and hints are never searched</p>
          {hits.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-border bg-card/60 p-8 text-center">
              <FileSearch className="mx-auto h-6 w-6 text-muted-foreground" />
              <p className="mt-2 font-display text-lg font-semibold">Nothing matches “{query.trim()}”</p>
              <button onClick={() => setQuery('')} data-testid="button-clear-materials-search" className="mt-3 text-sm font-semibold text-primary underline">Clear search</button>
            </div>
          ) : (
            <ol className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-card-border bg-card">
              {hits.slice(0, 60).map((h, i) => (
                <li key={i}><Link href={h.href} data-testid={`link-materials-hit-${i}`} className="group flex items-start gap-3 px-5 py-4 transition hover:bg-secondary/60">
                  {h.kind === 'problem' ? <ListChecks className="mt-1 h-4 w-4 shrink-0 text-accent" /> : h.kind === 'note' ? <FileText className="mt-1 h-4 w-4 shrink-0 text-accent" /> : <BookOpen className="mt-1 h-4 w-4 shrink-0 text-accent" />}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wider text-muted-foreground">{h.where}{h.problemKind && <SolutionTag kind={h.problemKind} />}</span>
                    <span className="mt-0.5 block font-display text-lg font-semibold group-hover:text-primary"><MathText source={h.title} /></span>
                    {h.text && <span className="mt-0.5 block text-sm text-muted-foreground">{clip(plain(h.text))}</span>}
                  </span>
                  <ArrowRight className="mt-6 h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link></li>
              ))}
            </ol>
          )}
        </div>
      ) : (
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {([
            [textbookHref(), BookOpen, 'Textbook', `${textbookUnits.length} chapters, read section by section`, 'textbook'],
            [problemsHref(), ListChecks, 'Additional Problem Set', textbookProblems.length ? `${textbookProblems.length} exercises across ${textbookProblemUnits.length} chapters` : 'Exercises being prepared', 'problems'],
            [libraryHref(), Presentation, 'Lecture revision library', `${lectureGuides.length} lectures as single study pages`, 'slides'],
            ['/materials?collection=notes', FileText, 'Supplementary notes', `${notes.length} short notes on induction`, 'notes'],
          ] as const).map(([href, Icon, title, meta, key], i) => (
            <Link key={key} href={href} data-testid={`link-directory-${key}`}
              className={cn('group flex flex-col rounded-xl border border-card-border bg-card p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md', i === 0 && 'sm:row-span-1 border-primary/25 bg-primary/[0.04]')}>
              <Icon className="h-5 w-5 text-accent" />
              <span className="mt-3 font-display text-xl font-semibold group-hover:text-primary">{title}</span>
              <span className="mt-1 text-sm text-muted-foreground">{meta}</span>
              <ArrowRight className="mt-3 h-4 w-4 self-end text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
            </Link>
          ))}
        </div>
      )}

      <details className="mt-8 rounded-xl border border-card-border bg-card/70 p-4 text-sm">
        <summary className="cursor-pointer font-semibold">Sources, licensing, and how pages were prepared</summary>
        <p className="mt-3 leading-relaxed text-foreground/80">{course.description}</p>
        <p className="mt-3"><span className="font-semibold">{TEXTBOOK.title}</span> by {TEXTBOOK.author}, v{TEXTBOOK.version}. {textbookPages.length} indexed pages. <a href={TEXTBOOK.website} target="_blank" rel="noreferrer" className="text-primary underline">Author's website</a> · <a href={TEXTBOOK.licenseUrl} target="_blank" rel="noreferrer" className="text-primary underline">{TEXTBOOK.license}</a>. Adaptations here (typesetting, section structure, AI reference solutions) are shared under the same licence and are not endorsed by the author or course faculty.</p>
        <p className="mt-2"><span className="font-semibold">{SLIDES.title}</span> by {SLIDES.instructors}. {SLIDES.course} · {SLIDES.term}. {slideSequence.length} indexed slides; cite as sC-pN. Rights remain with the instructors.</p>
        <p className="mt-2 text-muted-foreground">Readable view: the raw PDF text was re-typeset into Markdown with LaTeX by Claude (claude-fable-5-1) and rendered with KaTeX. Each page keeps an "Original extraction" toggle and lists any reconstruction that should be verified against the PDF.</p>
      </details>
    </div>
  );

  return (
    <div className="grid gap-10 lg:grid-cols-[230px_1fr]">
      <aside className="lg:sticky lg:top-40 lg:self-start">
        <Link href="/" data-testid="link-back-workspace" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />Back to workspace</Link>
        <p className="mb-2 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Collections</p>
        <div className="mb-6 flex flex-col gap-1">
          {NAV.map(([key, label, count, href]) => (
            <button key={key} data-testid={`button-collection-${key === 'home' ? 'all' : key}`} onClick={() => navigate(href)}
              className={cn('flex items-center justify-between rounded-md px-3 py-1.5 text-left text-sm transition-colors hover:bg-secondary', activeKey === key && 'bg-secondary font-semibold text-primary')}>
              <span>{label}</span>{key !== 'home' && <span className="font-mono text-xs text-muted-foreground">{count}</span>}
            </button>
          ))}
        </div>
      </aside>
      <article className="mx-auto min-w-0 w-full max-w-3xl">{body}</article>
    </div>
  );
}

function SourceReader({ source, formatted, view, setView, position, onPrev, onNext, onClose, closeLabel, curatedHref, crumbs, endLabel }: {
  curatedHref?: string;
  source: { id: string; title: string; section: string; text: string };
  formatted: ReturnType<typeof formattedFor>;
  view: 'formatted' | 'original';
  setView: (v: 'formatted' | 'original') => void;
  position?: { index: number; total: number };
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
  closeLabel: string;
  crumbs?: { label: string; href?: string }[];
  endLabel?: { label: string; href: string };
}) {
  const kind = collectionOf(source.id);
  const reading = kind === 'textbook' ? textbookReadingForSource(source.id) : undefined;
  const showFormatted = view === 'formatted' && formatted;
  return (
    <section id={`section-${source.id}`} data-testid={`section-material-${source.id}`} className="scroll-mt-40">
      {crumbs && <Crumbs items={crumbs} />}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button onClick={onClose} data-testid="button-close-reader" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />{closeLabel}</button>
        {curatedHref && <Link href={curatedHref} data-testid="link-back-curated" className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent hover:bg-accent/20">Back to study page<ArrowRight className="h-3 w-3" /></Link>}
        <div className="flex items-center gap-2">
          <button onClick={onPrev} disabled={!onPrev} data-testid="button-reader-previous" aria-label="Previous page" className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30"><ChevronLeft className="h-4 w-4" />Prev</button>
          {position && <span data-testid="text-reader-position" className="font-mono text-xs text-muted-foreground">{position.index + 1} / {position.total}{kind === 'textbook' ? ' in section' : ''}</span>}
          <button onClick={onNext} disabled={!onNext} data-testid="button-reader-next" aria-label="Next page" className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30">Next<ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      {position && position.total > 1 && <div className="mb-4 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full origin-left rounded-full bg-accent transition-transform duration-500" style={{ transform: `scaleX(${(position.index + 1) / position.total})` }} /></div>}

      <div key={source.id} className="animate-in fade-in slide-in-from-right-2 rounded-2xl border border-accent/40 bg-card p-6 shadow-lg duration-300 md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-border pb-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{COLLECTION_LABEL[kind]} · <span className="font-mono text-accent">{source.id}</span></p>
            <h1 data-testid="text-reader-title" className="mt-1 font-display text-2xl font-semibold leading-tight text-primary md:text-3xl"><MathText source={reading?.title ?? source.section} /></h1>
            {reading && <p className="mt-2 text-sm text-muted-foreground">{source.section}</p>}
            <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{source.title}</p>
          </div>
          <div role="tablist" aria-label="View" className="inline-flex rounded-full border border-border bg-background p-0.5 text-xs font-semibold">
            <button role="tab" aria-selected={view === 'formatted'} data-testid="button-view-formatted" onClick={() => setView('formatted')} disabled={!formatted} className={cn('rounded-full px-3 py-1 transition disabled:opacity-40', view === 'formatted' && 'bg-primary text-primary-foreground')}>Readable</button>
            <button role="tab" aria-selected={view === 'original'} data-testid="button-view-original" onClick={() => setView('original')} className={cn('rounded-full px-3 py-1 transition', view === 'original' && 'bg-primary text-primary-foreground')}>Original extraction</button>
          </div>
        </div>
        {showFormatted ? <MathMarkdown source={reading?.markdown ?? formatted.markdown} className="mt-6 font-display" /> : (
          <>
            {!formatted && <p className="mt-4 rounded-md bg-secondary px-3 py-2 text-xs text-muted-foreground">A readable typeset version of this page has not been prepared yet; showing the raw PDF extraction.</p>}
            <p data-testid="text-original-extraction" className="mt-6 whitespace-pre-wrap font-mono text-[0.95rem] leading-[1.7] text-foreground/90">{source.text}</p>
          </>
        )}
        {showFormatted && formatted.checks.length > 0 && (
          <div data-testid="text-verify-notes" className="mt-8 rounded-lg border border-accent/40 bg-accent/5 p-4 text-sm">
            <p className="flex items-center gap-1.5 font-semibold text-accent"><ShieldAlert className="h-4 w-4" />Verify against the original PDF</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-foreground/80">{formatted.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>
          </div>
        )}
        <p className="mt-8 border-t border-border pt-3 text-xs text-muted-foreground">
          {kind === 'textbook' && 'Source text by Clive Newstead, v0.7 · CC BY-SA 4.0 · re-typeset from PDF extraction; not endorsed by the author or faculty. '}
          {kind === 'slides' && 'Lecture slide excerpt, 21-128/15-151 · rights remain with the instructors · re-typeset from PDF extraction. "Your turn" prompts are exercises, not answers. '}
          {kind === 'notes' && 'Supplementary demo note, not faculty material. '}
          A source excerpt is not a completed answer to your assignment.
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm">
        <button onClick={onPrev} disabled={!onPrev} className="inline-flex items-center gap-1 text-primary underline disabled:opacity-30"><ChevronLeft className="h-4 w-4" />Previous page</button>
        <span className="hidden text-xs text-muted-foreground md:inline">Tip: use the arrow keys</span>
        {endLabel ? <Link href={endLabel.href} data-testid="link-reader-end-section" className="inline-flex items-center gap-1 text-primary underline">{endLabel.label}<ArrowRight className="h-4 w-4" /></Link>
          : <button onClick={onNext} disabled={!onNext} className="inline-flex items-center gap-1 text-primary underline disabled:opacity-30">Next page<ChevronRight className="h-4 w-4" /></button>}
      </div>
    </section>
  );
}

