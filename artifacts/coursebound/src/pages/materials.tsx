import { useEffect, useMemo, useState } from 'react';
import { Link, useSearch } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import { useCourse } from '@/hooks/use-course';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { TEXTBOOK, SLIDES, textbookPages, slidePages } from '@workspace/course-content';

export default function MaterialsPage() {
  const { course, loading, bundled } = useCourse();
  const search = useSearch();
  const target = new URLSearchParams(search).get('s');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => {
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return course.materials.filter(m => words.every(w => `${m.section} ${m.text} ${m.id}`.toLowerCase().includes(w)));
  }, [course.materials, query]);
  const displayed = filtered.slice(page * 10, (page + 1) * 10);
  useEffect(() => {
    if (!target) return;
    setQuery('');
    const index = course.materials.findIndex(m => m.id === target);
    if (index >= 0) setPage(Math.floor(index / 10));
  }, [target, course.materials]);

  useEffect(() => {
    if (!target || loading) return;
    const el = document.getElementById(`section-${target}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('section-flash');
      void el.offsetWidth;
      el.classList.add('section-flash');
    }
  }, [target, loading, page]);

  return (
    <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
      <aside className="lg:sticky lg:top-40 lg:self-start">
        <Link href="/" data-testid="link-back-workspace" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />Back to workspace</Link>
        <p className="mb-2 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Featured sources</p>
        <ol className="space-y-1">
          {course.materials.filter(m => ['m1', 'm2', 'm3', 'm4', 'tb-p160', 'tb-p174', 'tb-p84', 'tb-p136', 'tb-p487', 's11-p1', 's15-p4', 's22-p11', 's25-p4'].includes(m.id)).map((m) => (
            <li key={m.id}>
              <Link href={`/materials?s=${m.id}`} data-testid={`link-section-${m.id}`}
                className={cn('block rounded-md px-3 py-2 text-sm transition-colors hover:bg-secondary', target === m.id && 'bg-secondary font-semibold text-primary margin-rule')}>
                <span className="font-mono text-xs text-accent">{m.id}</span> {m.section}
              </Link>
            </li>
          ))}
        </ol>
      </aside>
      <article className="mx-auto w-full max-w-3xl">
        <div className="mb-3 inline-flex flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-wider">
          <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-accent">Textbook-connected demo</span>
          <span className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">Not approved by real faculty</span>
          <span data-testid="text-material-source" className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">{bundled ? 'Bundled copy' : 'Served by course API'}</span>
        </div>
        <p className="font-mono text-sm text-muted-foreground">{course.code}</p>
        <h1 data-testid="text-course-title" className="font-display text-4xl font-semibold leading-tight text-primary md:text-5xl">{course.title}</h1>
        <p className="mt-2 text-lg text-muted-foreground">{course.topic}</p>
        <p className="mt-6 border-l-2 border-accent pl-4 text-sm leading-relaxed text-foreground/80">{course.description}</p>
        <div className="mt-6 rounded-xl border border-card-border bg-card p-4 text-sm">
          <p className="font-semibold">{TEXTBOOK.title} — {TEXTBOOK.author}, v{TEXTBOOK.version}</p>
          <p className="mt-2 text-muted-foreground">{textbookPages.length} indexed pages. This is searchable source text, not a model trained on the book. Mathematical layout may be flattened. Offline answers remain limited to reviewed branches.</p>
          <div className="mt-3 flex flex-wrap gap-4">
            <a href={TEXTBOOK.website} target="_blank" rel="noreferrer" className="text-primary underline">Author's book website</a>
            <a href={TEXTBOOK.licenseUrl} target="_blank" rel="noreferrer" className="text-primary underline">{TEXTBOOK.license} for textbook extracts and adaptations</a>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-card-border bg-card p-4 text-sm">
          <p className="font-semibold">{SLIDES.title} — {SLIDES.instructors}</p>
          <p className="mt-1 text-xs text-muted-foreground">{SLIDES.course} · {SLIDES.term}</p>
          <p data-testid="text-slides-summary" className="mt-2 text-muted-foreground">{slidePages.length} indexed slides across 20 class decks (Classes 12 and 24 not supplied). Cite as sC-pN, e.g. s22-p11. Rights remain with the instructors; excerpts are shown for this demo only.</p>
        </div>
        <label className="mt-6 block text-sm font-semibold" htmlFor="textbook-search">Search textbook pages, lecture slides, concepts, section or class numbers</label>
        <input id="textbook-search" data-testid="input-textbook-search" type="search" value={query}
          onChange={e => { setQuery(e.target.value); setPage(0); }}
          placeholder="Try strong induction, 4.3, class 22, pigeonhole, or s15-p4"
          className="mt-2 w-full rounded-lg border border-input bg-card px-4 py-3 outline-none focus:border-primary" />
        <div className="mt-3 flex items-center justify-between gap-3 text-sm">
          <p aria-live="polite">{filtered.length} sources · Page {page + 1} of {Math.max(1, Math.ceil(filtered.length / 10))}</p>
          <div className="flex gap-3">
            <button className="underline disabled:opacity-30" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button>
            <button className="underline disabled:opacity-30" disabled={(page + 1) * 10 >= filtered.length} onClick={() => setPage(p => p + 1)}>Next</button>
          </div>
        </div>
        {loading ? (
          <div className="mt-10 space-y-6">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 w-full" />)}</div>
        ) : (
          <div className="mt-10 space-y-4">
            {displayed.length === 0 && <p>No matching pages. Try a shorter concept or a section number.</p>}
            {displayed.map((m) => (
              <section key={m.id} id={`section-${m.id}`} data-testid={`section-material-${m.id}`}
                className={cn('scroll-mt-40 rounded-xl border bg-card p-6 transition-shadow md:p-8', target === m.id ? 'border-accent/60 shadow-lg' : 'border-card-border shadow-sm')}>
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold">{m.section}</h2>
                  <span className="font-mono text-xs text-accent">source {m.id}</span>
                </div>
                <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{m.title}</p>
                <p className="mt-4 whitespace-pre-wrap font-display text-[1.08rem] leading-[1.8] text-foreground/90">{m.text}</p>
                {m.id.startsWith('tb-') && <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">Source text by Clive Newstead, v0.7 · CC BY-SA 4.0 · PDF extraction, formatting changed. A source excerpt is not a completed answer to your assignment.</p>}
                {/^s\d/.test(m.id) && <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">Lecture slide excerpt, 21-128/15-151 · rights remain with the instructors · PDF extraction, formatting changed. "Your turn" prompts are exercises, not answers.</p>}
              </section>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}
