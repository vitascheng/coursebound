import { useMemo, useState } from 'react';
import { useGetHandout, getGetHandoutQueryKey } from '@workspace/api-client-react';
import { Eye, PencilRuler, RotateCcw } from 'lucide-react';
import { useClassroomAccess } from '@/lib/classroom-access';
import { conflictText, POLL_MS } from '@/lib/course-files';
import { cn } from '@/lib/utils';
import { HandoutView } from '@/components/handout/handout-view';
import { HandoutEditor } from '@/components/handout/handout-editor';

/** Handout at /materials. Instructors (server-verified) edit in place; everyone else reads the published version. */
export function HandoutPage({ startInEdit }: { startInEdit: boolean }) {
  const access = useClassroomAccess();
  if (!access.userId || !access.online) return null;
  return <HandoutForActor key={access.userId} actor={access.userId} instructor={access.isInstructor} startInEdit={startInEdit} />;
}

function HandoutForActor({ actor, instructor, startInEdit }: { actor: string; instructor: boolean; startInEdit: boolean }) {
  const [mode, setMode] = useState<'edit' | 'student'>(instructor && startInEdit ? 'edit' : 'student');
  const editing = instructor && mode === 'edit';
  return (
    <div className="mt-8">
      {instructor && (
        <div role="tablist" aria-label="Handout mode" className="mb-4 inline-flex rounded-full border border-border bg-card p-0.5 text-xs font-semibold shadow-sm">
          {([['edit', 'Edit', PencilRuler], ['student', 'Student view', Eye]] as const).map(([m, label, Icon]) => (
            <button key={m} role="tab" type="button" aria-selected={mode === m} onClick={() => setMode(m)} data-testid={`button-handout-mode-${m}`}
              className={cn('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition', mode === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-primary')}>
              <Icon className="h-3.5 w-3.5" />{label}
            </button>
          ))}
        </div>
      )}
      {/* Editor stays mounted in Student view so unsaved text survives the toggle. */}
      {instructor && <div className={cn(!editing && 'hidden')}><HandoutEditor actor={actor} onStudentView={() => setMode('student')} /></div>}
      {!editing && <PublishedHandout actor={actor} />}
    </div>
  );
}

function PublishedHandout({ actor }: { actor: string }) {
  const key = useMemo(() => [...getGetHandoutQueryKey(), actor] as const, [actor]);
  const q = useGetHandout({ query: { queryKey: key, refetchInterval: POLL_MS, refetchOnWindowFocus: 'always', staleTime: 5000 } });
  if (q.isLoading) return <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl border border-card-border bg-card/70" />)}</div>;
  if (q.isError || !q.data) return (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 text-sm text-destructive">
      Could not load the Handout. {conflictText(q.error)}
      <button type="button" onClick={() => void q.refetch()} data-testid="button-retry-handout" className="ml-2 inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3 w-3" />Retry</button>
    </div>
  );
  return <HandoutView doc={q.data.document} publishedAt={q.data.publishedAt} />;
}
