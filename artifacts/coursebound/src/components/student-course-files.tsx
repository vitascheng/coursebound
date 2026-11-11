import { Link } from 'wouter';
import { ArrowUpRight, BookOpen, CloudOff, RotateCcw } from 'lucide-react';
import { useCourseManifest } from '@/lib/course-files';

export function StudentCourseFiles() {
  const { materials, synced, isLoading, isError, refetch } = useCourseManifest();
  const home = materials.filter((m) => m.location === 'home');
  return (
    <section data-testid="section-student-course-files" className="rounded-xl border border-card-border bg-card/80 p-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
        <BookOpen className="h-4 w-4 text-accent" />Course materials
      </h2>
      {!synced && (
        <p data-testid="text-material-defaults" className="mt-2 flex items-start gap-1.5 rounded-md bg-secondary px-2 py-1.5 text-[11px] text-muted-foreground">
          <CloudOff className="mt-0.5 h-3 w-3 shrink-0" />Original bundled sources. Sign in to see what your instructor has shared with the class.
        </p>
      )}
      {isError && (
        <button type="button" onClick={refetch} data-testid="button-retry-course-files" className="mt-2 inline-flex items-center gap-1 text-xs text-destructive underline"><RotateCcw className="h-3 w-3" />Could not load class materials. Retry</button>
      )}
      {isLoading ? (
        <ul className="mt-3 space-y-2" aria-hidden>{[0, 1].map((i) => <li key={i} className="h-8 animate-pulse rounded-md bg-secondary" />)}</ul>
      ) : home.length ? (
        <ul className="mt-3 space-y-1">
          {home.map((m) => (
            <li key={m.id} className="animate-in fade-in duration-300">
              <Link href={m.href} data-testid={`link-home-material-${m.id}`}
                className="group flex items-center justify-between gap-2 rounded-md px-2 py-2 text-sm transition hover:bg-secondary hover:text-primary">
                <span className="min-w-0 truncate">{m.title}{m.versionLabel && <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">{m.versionLabel}</span>}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      ) : !isError && <p className="mt-3 text-sm text-muted-foreground">No homepage shortcuts selected. All course resources remain in Handout.</p>}
      <Link href="/materials" className="mt-3 block border-t border-border pt-3 text-sm font-semibold text-primary underline-offset-2 hover:underline">
        Open Handout library
      </Link>
    </section>
  );
}
