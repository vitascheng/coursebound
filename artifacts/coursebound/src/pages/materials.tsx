import { useEffect } from 'react';
import { Link, useSearch } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import { useCourse } from '@/hooks/use-course';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export default function MaterialsPage() {
  const { course, loading, bundled } = useCourse();
  const search = useSearch();
  const target = new URLSearchParams(search).get('s');

  useEffect(() => {
    if (!target || loading) return;
    const el = document.getElementById(`section-${target}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('section-flash');
      void el.offsetWidth;
      el.classList.add('section-flash');
    }
  }, [target, loading]);

  return (
    <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
      <aside className="lg:sticky lg:top-40 lg:self-start">
        <Link href="/" data-testid="link-back-workspace" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />Back to workspace</Link>
        <p className="mb-2 text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Sections</p>
        <ol className="space-y-1">
          {course.materials.map((m) => (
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
          <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-accent">Self-authored demo handout</span>
          <span className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">Not approved by real faculty</span>
          <span data-testid="text-material-source" className="rounded-full border border-border bg-card px-2.5 py-1 text-muted-foreground">{bundled ? 'Bundled copy' : 'Served by course API'}</span>
        </div>
        <p className="font-mono text-sm text-muted-foreground">{course.code}</p>
        <h1 data-testid="text-course-title" className="font-display text-4xl font-semibold leading-tight text-primary md:text-5xl">{course.topic}</h1>
        <p className="mt-2 text-lg text-muted-foreground">{course.title}</p>
        <p className="mt-6 border-l-2 border-accent pl-4 text-sm leading-relaxed text-foreground/80">{course.description}</p>
        {loading ? (
          <div className="mt-10 space-y-6">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 w-full" />)}</div>
        ) : (
          <div className="mt-10 space-y-4">
            {course.materials.map((m) => (
              <section key={m.id} id={`section-${m.id}`} data-testid={`section-material-${m.id}`}
                className={cn('scroll-mt-40 rounded-xl border bg-card p-6 transition-shadow md:p-8', target === m.id ? 'border-accent/60 shadow-lg' : 'border-card-border shadow-sm')}>
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold">{m.section}</h2>
                  <span className="font-mono text-xs text-accent">source {m.id}</span>
                </div>
                <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{m.title}</p>
                <p className="mt-4 font-display text-[1.08rem] leading-[1.8] text-foreground/90">{m.text}</p>
              </section>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}
