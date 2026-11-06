import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, ChevronRight, FileText, Presentation, ShieldAlert } from 'lucide-react';
import { useCourse } from '@/hooks/use-course';
import { MathMarkdown } from '@/components/math-markdown';
import { cn } from '@/lib/utils';
import { TEXTBOOK, SLIDES, textbookPages, slidePages, formattedFor } from '@workspace/course-content';

type Collection = 'all' | 'notes' | 'textbook' | 'slides';
const PAGE_SIZE = 12;
const FEATURED = ['m1', 'm2', 'm3', 'm4', 'tb-p160', 'tb-p174', 'tb-p84', 'tb-p136', 'tb-p487', 's11-p1', 's15-p4', 's22-p11', 's25-p4'];

const collectionOf = (id: string): Exclude<Collection, 'all'> => (id.startsWith('tb-') ? 'textbook' : /^s\d/.test(id) ? 'slides' : 'notes');
const COLLECTION_LABEL: Record<Exclude<Collection, 'all'>, string> = { notes: 'Supplementary note', textbook: 'Textbook page', slides: 'Lecture slide' };
const COLLECTION_ICON: Record<Exclude<Collection, 'all'>, typeof BookOpen> = { notes: FileText, textbook: BookOpen, slides: Presentation };

function featuredLabel(m: { id: string; section: string }) {
  if (/^s\d/.test(m.id)) { const parts = m.section.split(' · '); return `${parts[0]}: ${parts[parts.length - 1]}`; }
  return m.section.replace(/ · book .*$/, '');
}

function snippet(text: string) {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 150 ? `${line.slice(0, 150)}…` : line;
}

export default function MaterialsPage() {
  const { course, loading, bundled } = useCourse();
  const search = useSearch();
  const [, navigate] = useLocation();
  const target = new URLSearchParams(search).get('s');
  const [query, setQuery] = useState('');
  const [collection, setCollection] = useState<Collection>('all');
  const [page, setPage] = useState(0);
  const [view, setView] = useState<'formatted' | 'original'>('formatted');

  const filtered = useMemo(() => {
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return course.materials.filter(m => (collection === 'all' || collectionOf(m.id) === collection)
      && words.every(w => `${m.section} ${m.title} ${m.text} ${m.id}`.toLowerCase().includes(w)));
  }, [course.materials, query, collection]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const displayed = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const current = target ? course.materials.find(m => m.id === target) : undefined;
  // Prev/next walk the current result list when the open source is in it, otherwise the full library.
  const sequence = current && filtered.some(m => m.id === current.id) ? filtered : course.materials;
  const index = current ? sequence.findIndex(m => m.id === current.id) : -1;
  const prev = index > 0 ? sequence[index - 1] : undefined;
  const next = index >= 0 && index < sequence.length - 1 ? sequence[index + 1] : undefined;
  const open = (id: string) => navigate(`/materials?s=${id}`);

  useEffect(() => { setPage(0); }, [query, collection]);
  useEffect(() => { if (target) window.scrollTo({ top: 0, behavior: 'smooth' }); }, [target]);
  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft' && prev) open(prev.id);
      if (e.key === 'ArrowRight' && next) open(next.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, prev?.id, next?.id]);

  const formatted = current ? formattedFor(current.id) : undefined;

  return (
    <div className="grid gap-10 lg:grid-cols-[230px_1fr]">
      <aside className="lg:sticky lg:top-40 lg:self-start">
        <Link href="/" data-testid="link-back-workspace" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />Back to workspace</Link>
        <p className="mb-2 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Collections</p>
        <div className="mb-6 flex flex-col gap-1">
          {([['all', 'Everything', course.materials.length], ['notes', 'Supplementary notes', 4], ['textbook', 'Textbook pages', textbookPages.length], ['slides', 'Lecture slides', slidePages.length]] as const).map(([key, label, count]) => (
            <button key={key} data-testid={`button-collection-${key}`} onClick={() => { setCollection(key); if (target) navigate('/materials'); }}
              className={cn('flex items-center justify-between rounded-md px-3 py-1.5 text-left text-sm transition-colors hover:bg-secondary', collection === key && !target && 'bg-secondary font-semibold text-primary')}>
              <span>{label}</span><span className="font-mono text-xs text-muted-foreground">{count}</span>
            </button>
          ))}
        </div>
        <p className="mb-2 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Featured sources</p>
        <ol className="space-y-1">
          {FEATURED.map(id => course.materials.find(m => m.id === id)).filter(Boolean).map((m) => (
            <li key={m!.id}>
              <Link href={`/materials?s=${m!.id}`} data-testid={`link-section-${m!.id}`}
                className={cn('block rounded-md px-3 py-1.5 text-sm transition-colors hover:bg-secondary', target === m!.id && 'bg-secondary font-semibold text-primary margin-rule')}>
                <span className="font-mono text-xs text-accent">{m!.id}</span> {featuredLabel(m!)}
              </Link>
            </li>
          ))}
        </ol>
      </aside>

      <article className="mx-auto w-full max-w-3xl">
        {current ? (
          <SourceReader
            source={current}
            formatted={formatted}
            view={view}
            setView={setView}
            position={index >= 0 ? { index, total: sequence.length, scoped: sequence === filtered && (query.length > 0 || collection !== 'all') } : undefined}
            onPrev={prev ? () => open(prev.id) : undefined}
            onNext={next ? () => open(next.id) : undefined}
            onClose={() => navigate('/materials')}
          />
        ) : (
          <>
            <div className="mb-3 inline-flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-wider">
              <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-accent">Textbook-connected demo</span>
              <span className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">Not approved by real faculty</span>
              <span data-testid="text-material-source" className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">{bundled ? 'Bundled copy' : 'Served by course API'}</span>
            </div>
            <p className="font-mono text-sm text-muted-foreground">{course.code}</p>
            <h1 data-testid="text-course-title" className="font-display text-4xl font-semibold leading-tight text-primary md:text-5xl">{course.title}</h1>
            <p className="mt-2 text-lg text-muted-foreground">{course.topic}</p>
            <details className="mt-5 rounded-xl border border-card-border bg-card/70 p-4 text-sm">
              <summary className="cursor-pointer font-semibold">Sources, licensing, and how pages were prepared</summary>
              <p className="mt-3 leading-relaxed text-foreground/80">{course.description}</p>
              <p className="mt-3"><span className="font-semibold">{TEXTBOOK.title}</span> — {TEXTBOOK.author}, v{TEXTBOOK.version}. {textbookPages.length} indexed pages. <a href={TEXTBOOK.website} target="_blank" rel="noreferrer" className="text-primary underline">Author's website</a> · <a href={TEXTBOOK.licenseUrl} target="_blank" rel="noreferrer" className="text-primary underline">{TEXTBOOK.license}</a></p>
              <p className="mt-2"><span className="font-semibold">{SLIDES.title}</span> — {SLIDES.instructors}. {SLIDES.course} · {SLIDES.term}. {slidePages.length} indexed slides; cite as sC-pN. Rights remain with the instructors.</p>
              <p className="mt-2 text-muted-foreground">Readable view: the raw PDF text was re-typeset into Markdown with LaTeX by Claude (claude-fable-5-1) and rendered with KaTeX. Each page keeps an "Original extraction" toggle and lists any reconstruction that should be verified against the PDF.</p>
            </details>
            <label className="mt-6 block text-sm font-semibold" htmlFor="textbook-search">Search pages, slides, concepts, section or class numbers</label>
            <input id="textbook-search" data-testid="input-textbook-search" type="search" value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Try strong induction, 4.3, class 22, pigeonhole, or s15-p4"
              className="mt-2 w-full rounded-lg border border-input bg-card px-4 py-3 outline-none focus:border-primary" />
            <div className="mt-3 flex items-center justify-between gap-3 text-sm">
              <p aria-live="polite">{filtered.length} sources · Page {page + 1} of {pageCount}</p>
              <Pager page={page} pageCount={pageCount} setPage={setPage} />
            </div>
            {loading ? (
              <p className="mt-10 text-sm text-muted-foreground">Loading course sources…</p>
            ) : (
              <ol className="mt-6 divide-y divide-border rounded-xl border border-card-border bg-card">
                {displayed.length === 0 && <li className="p-6 text-sm">No matching pages. Try a shorter concept or a section number.</li>}
                {displayed.map((m) => {
                  const kind = collectionOf(m.id);
                  const Icon = COLLECTION_ICON[kind];
                  return (
                    <li key={m.id}>
                      <button data-testid={`button-open-${m.id}`} onClick={() => open(m.id)}
                        className="group flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-secondary/60">
                        <Icon className="mt-1 h-4 w-4 shrink-0 text-accent" />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-baseline gap-x-2">
                            <span className="font-display text-lg font-semibold group-hover:text-primary">{m.section}</span>
                            <span className="font-mono text-xs text-accent">{m.id}</span>
                          </span>
                          <span className="mt-1 block text-sm text-muted-foreground">{snippet(m.text)}</span>
                        </span>
                        <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            {pageCount > 1 && <div className="mt-4 flex justify-end text-sm"><Pager page={page} pageCount={pageCount} setPage={setPage} /></div>}
          </>
        )}
      </article>
    </div>
  );
}

function Pager({ page, pageCount, setPage }: { page: number; pageCount: number; setPage: (fn: (p: number) => number) => void }) {
  return (
    <div className="flex gap-3">
      <button data-testid="button-list-previous" className="underline disabled:opacity-30" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button>
      <button data-testid="button-list-next" className="underline disabled:opacity-30" disabled={page + 1 >= pageCount} onClick={() => setPage(p => p + 1)}>Next</button>
    </div>
  );
}

function SourceReader({ source, formatted, view, setView, position, onPrev, onNext, onClose }: {
  source: { id: string; title: string; section: string; text: string };
  formatted: ReturnType<typeof formattedFor>;
  view: 'formatted' | 'original';
  setView: (v: 'formatted' | 'original') => void;
  position?: { index: number; total: number; scoped: boolean };
  onPrev?: () => void;
  onNext?: () => void;
  onClose: () => void;
}) {
  const kind = collectionOf(source.id);
  const showFormatted = view === 'formatted' && formatted;
  return (
    <section id={`section-${source.id}`} data-testid={`section-material-${source.id}`} className="scroll-mt-40">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button onClick={onClose} data-testid="button-close-reader" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />All sources</button>
        <div className="flex items-center gap-2">
          <button onClick={onPrev} disabled={!onPrev} data-testid="button-reader-previous" aria-label="Previous source"
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30"><ChevronLeft className="h-4 w-4" />Prev</button>
          {position && <span className="font-mono text-xs text-muted-foreground">{position.index + 1} / {position.total}{position.scoped ? ' in results' : ''}</span>}
          <button onClick={onNext} disabled={!onNext} data-testid="button-reader-next" aria-label="Next source"
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30">Next<ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>

      <div className="rounded-2xl border border-accent/40 bg-card p-6 shadow-lg md:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-border pb-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{COLLECTION_LABEL[kind]} · <span className="font-mono text-accent">{source.id}</span></p>
            <h1 className="mt-1 font-display text-2xl font-semibold leading-tight text-primary md:text-3xl">{source.section}</h1>
            <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{source.title}</p>
          </div>
          <div role="tablist" aria-label="View" className="inline-flex rounded-full border border-border bg-background p-0.5 text-xs font-semibold">
            <button role="tab" aria-selected={view === 'formatted'} data-testid="button-view-formatted" onClick={() => setView('formatted')} disabled={!formatted}
              className={cn('rounded-full px-3 py-1 transition disabled:opacity-40', view === 'formatted' && 'bg-primary text-primary-foreground')}>Readable</button>
            <button role="tab" aria-selected={view === 'original'} data-testid="button-view-original" onClick={() => setView('original')}
              className={cn('rounded-full px-3 py-1 transition', view === 'original' && 'bg-primary text-primary-foreground')}>Original extraction</button>
          </div>
        </div>

        {showFormatted ? (
          <MathMarkdown source={formatted.markdown} className="mt-6 font-display" />
        ) : (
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
          {kind === 'textbook' && 'Source text by Clive Newstead, v0.7 · CC BY-SA 4.0 · re-typeset from PDF extraction. '}
          {kind === 'slides' && 'Lecture slide excerpt, 21-128/15-151 · rights remain with the instructors · re-typeset from PDF extraction. "Your turn" prompts are exercises, not answers. '}
          {kind === 'notes' && 'Supplementary demo note, not faculty material. '}
          A source excerpt is not a completed answer to your assignment.
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm">
        <button onClick={onPrev} disabled={!onPrev} className="inline-flex items-center gap-1 text-primary underline disabled:opacity-30"><ChevronLeft className="h-4 w-4" />Previous source</button>
        <span className="text-xs text-muted-foreground">Tip: use ← and → keys</span>
        <button onClick={onNext} disabled={!onNext} className="inline-flex items-center gap-1 text-primary underline disabled:opacity-30">Next source<ChevronRight className="h-4 w-4" /></button>
      </div>
    </section>
  );
}
