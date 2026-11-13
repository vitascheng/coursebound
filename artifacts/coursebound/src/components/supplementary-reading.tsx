import { useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import { ArrowLeft, ChevronLeft, ChevronRight, Download, ExternalLink, ShieldAlert } from 'lucide-react';
import { supplementaryReadingsFor, supplementaryReadingFor, supplementaryTopics, type SupplementaryDocument } from '@workspace/course-content';
import { MathMarkdown } from '@/components/math-markdown';
import { Crumbs } from '@/components/textbook-library';
import { supplementaryPdfAssets } from '@/lib/supplementary-pdf-assets';
import { supplementaryHref } from '@/lib/supplementary-links';

export function SupplementaryReadingPage({ document, page }: { document: SupplementaryDocument; page?: number }) {
  const [, navigate] = useLocation();
  const readings = supplementaryReadingsFor(document.id);
  const number = typeof page === 'number' && Number.isInteger(page) && page > 0 ? page : 1;
  const reading = supplementaryReadingFor(document.id, number);
  const topic = supplementaryTopics.find(item => item.id === document.topicId)!;
  const pdfUrl = supplementaryPdfAssets[document.id];
  const previous = reading && reading.number > 1 ? reading.number - 1 : undefined;
  const next = reading && reading.number < readings.length ? reading.number + 1 : undefined;
  const go = (target: number) => navigate(supplementaryHref(topic.id, document.id, target));

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [document.id, reading?.number]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.altKey || event.ctrlKey || event.metaKey || target?.isContentEditable
        || (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if (event.key === 'ArrowLeft' && previous) { event.preventDefault(); go(previous); }
      if (event.key === 'ArrowRight' && next) { event.preventDefault(); go(next); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // Navigation depends on the current, URL-addressable study page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document.id, previous, next, navigate]);

  const pagination = (
    <nav aria-label="Study page navigation" className="flex items-center justify-between gap-3">
      <button type="button" data-testid="button-supplementary-previous" disabled={!previous}
        onClick={() => previous && go(previous)} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30">
        <ChevronLeft className="h-4 w-4" />Previous
      </button>
      <span data-testid="text-supplementary-position" className="font-mono text-xs text-muted-foreground">
        {reading ? `${reading.number} / ${readings.length}` : 'No reading'}
      </span>
      <button type="button" data-testid="button-supplementary-next" disabled={!next}
        onClick={() => next && go(next)} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 text-sm transition hover:border-primary disabled:opacity-30">
        Next<ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );

  return (
    <section data-testid={`section-supplementary-reading-${document.id}`}>
      <Crumbs items={[{ label: 'Materials', href: '/materials' }, { label: 'Supplementary materials', href: supplementaryHref() }, { label: topic.title, href: supplementaryHref(topic.id) }, { label: document.title }]} />
      <Link href={supplementaryHref(topic.id)} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />{topic.title}</Link>
      <h1 className="mt-3 font-display text-3xl font-semibold leading-tight text-primary">{document.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">Source: {document.authors} · {document.date}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider">
        <span className="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-accent">AI-organized study notes</span>
        <span className="text-muted-foreground">Summarized and re-typeset · original PDF below</span>
      </div>

      {readings.length > 0 && <label className="mt-5 block text-xs font-semibold text-muted-foreground">
        Choose a study page
        <select data-testid="select-supplementary-page" aria-label="Choose a study page" value={reading?.number ?? ''}
          onChange={event => go(Number(event.target.value))}
          className="mt-1.5 w-full rounded-lg border border-input bg-card px-3 py-2.5 text-sm font-normal text-foreground outline-none focus:border-primary">
          {!reading && <option value="" disabled>Select a page</option>}
          {readings.map(item => <option key={item.id} value={item.number}>{item.number}. {item.title}</option>)}
        </select>
      </label>}
      <div className="mt-4">{pagination}</div>
      {reading ? (
        <div key={reading.id} className="mt-4 animate-in fade-in slide-in-from-right-2 rounded-2xl border border-accent/40 bg-card p-6 shadow-sm duration-200 md:p-9">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Study page {reading.number} · Source PDF {reading.sourcePages.length === 1 ? 'p.' : 'pp.'} {reading.sourcePages.join(', ')}</p>
          <h2 data-testid="text-supplementary-reading-title" className="mt-2 font-display text-2xl font-semibold leading-tight text-primary md:text-3xl">{reading.title}</h2>
          <MathMarkdown source={reading.markdown} className="mt-5 font-display" />
          {reading.checks.length > 0 && <aside className="mt-6 rounded-lg border border-accent/30 bg-accent/5 p-4 text-sm">
            <h3 className="flex items-center gap-1.5 font-semibold text-accent"><ShieldAlert className="h-4 w-4" />Editorial clarifications</h3>
            <ul className="mt-2 list-disc space-y-1 pl-4">{reading.checks.map((check, index) => <li key={index}><MathMarkdown source={check} compact className="prose-p:my-0" /></li>)}</ul>
          </aside>}
        </div>
      ) : <div className="mt-4 rounded-xl border border-dashed border-border bg-card p-6">
        <p className="font-display text-xl font-semibold text-primary">{readings.length ? 'This study page was not found.' : 'Study notes are not available for this document.'}</p>
        {readings.length > 0 && <button type="button" onClick={() => go(1)} className="mt-2 text-sm text-primary underline">Go to the first study page</button>}
      </div>}
      <div className="mt-4">{pagination}</div>
      <footer className="mt-6 rounded-xl border border-card-border bg-card/70 p-5">
        <h2 className="font-display text-lg font-semibold text-primary">Original source</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">These AI-organized notes are an adaptation, not a verbatim transcript or an author-approved edition. Original rights remain with {document.authors}. Check the unchanged PDF for the full text and context.</p>
        {pdfUrl ? <div className="mt-4 flex flex-wrap items-center gap-3">
          <a href={pdfUrl} target="_blank" rel="noopener noreferrer" data-testid={`button-open-pdf-${document.id}`}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-primary transition hover:border-primary">
            <ExternalLink className="h-4 w-4" />Open original PDF
          </a>
          <a href={pdfUrl} download={document.filename} data-testid={`button-download-pdf-${document.id}`}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90">
            <Download className="h-4 w-4" />Download original PDF
          </a>
        </div> : <p role="status" data-testid={`status-original-unavailable-${document.id}`}
          className="mt-4 rounded-lg border border-accent/30 bg-accent/5 p-4 text-sm">
          The original PDF is currently unavailable. The study notes remain readable, but are not a substitute for the original.
          Please ask the course instructor to restore the source file.
        </p>}
      </footer>
    </section>
  );
}
