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
  // The requested mode is kept separately from the role: ?edit=1 survives async role verification,
  // and only a server-verified instructor ever sees the editor.
  const [wantEdit, setWantEdit] = useState(startInEdit);
  const editing = instructor && wantEdit;

  return (
    <div className="mt-8">
      {instructor && (
        <div role="group" aria-label="Handout mode" data-testid="bar-handout-instructor" className="mb-4 inline-flex rounded-full border border-border bg-card p-0.5 text-xs font-semibold shadow-sm">
          <button type="button" aria-pressed={editing} onClick={() => setWantEdit(true)} data-testid="button-open-handout-editor"
            className={cn('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition', editing ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-primary')}>
            <PencilRuler className="h-3.5 w-3.5" />Edit Handout
          </button>
          <button type="button" aria-pressed={!editing} onClick={() => setWantEdit(false)} data-testid="button-handout-mode-student"
            className={cn('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition', !editing ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-primary')}>
            <Eye className="h-3.5 w-3.5" />Student view
          </button>
        </div>
      )}
      {/* Keep the inline editor mounted while previewing, so unsaved text survives the toggle. */}
      {instructor && (
        <div data-testid="panel-handout-editor" className={cn(!editing && 'hidden')}>
          <HandoutEditor actor={actor} onStudentView={() => setWantEdit(false)} />
        </div>
      )}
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
