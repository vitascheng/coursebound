import { Link } from 'wouter';
import { ArrowUpRight, BookOpen, LayoutTemplate } from 'lucide-react';
import { STUDENT_MATERIALS, useStudentMaterialLayout } from '@/lib/student-material-layout';

export function StudentCourseFiles() {
  const { layout, preview, error } = useStudentMaterialLayout();
  const materials = layout.filter(row => row.location === 'home')
    .flatMap(row => STUDENT_MATERIALS.filter(material => material.id === row.id));
  return (
    <section data-testid="section-student-course-files" className="rounded-xl border border-card-border bg-card/80 p-5">
      <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
        <BookOpen className="h-4 w-4 text-accent" />Course materials
      </h2>
      {preview && (
        <p data-testid="text-material-layout-preview" className="mt-2 flex items-start gap-1.5 rounded-md bg-accent/10 px-2 py-1.5 text-[11px] text-accent">
          <LayoutTemplate className="mt-0.5 h-3 w-3 shrink-0" />Layout preview · this browser only, not published to the class.
        </p>
      )}
      {error && <p role="status" className="mt-2 text-xs text-muted-foreground">{error}</p>}
      {materials.length ? (
        <ul className="mt-3 space-y-1">
          {materials.map(material => (
            <li key={material.id}>
              <Link href={material.href} data-testid={`link-home-material-${material.id}`}
                className="group flex items-center justify-between gap-2 rounded-md px-2 py-2 text-sm transition hover:bg-secondary hover:text-primary">
                <span>{material.title}</span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-muted-foreground">No homepage shortcuts selected. All course resources remain in Handout.</p>}
      <Link href="/materials" className="mt-3 block border-t border-border pt-3 text-sm font-semibold text-primary underline-offset-2 hover:underline">
        Open Handout library
      </Link>
    </section>
  );
}
