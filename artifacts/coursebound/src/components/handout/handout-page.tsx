import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearch } from 'wouter';
import { useGetHandout, getGetHandoutQueryKey } from '@workspace/api-client-react';
import { Eye, Megaphone, PencilRuler, RotateCcw, X } from 'lucide-react';
import { useClassroomAccess } from '@/lib/classroom-access';
import { conflictText, POLL_MS } from '@/lib/course-files';
import { cn } from '@/lib/utils';
import { HandoutView } from '@/components/handout/handout-view';
import { HandoutEditor } from '@/components/handout/handout-editor';
import { InstructorClassUpdate } from '@/components/instructor-class-update';

/** Handout at /materials. Instructors (server-verified) edit in place; everyone else reads the published version. */
export function HandoutPage({ startInEdit }: { startInEdit: boolean }) {
  const access = useClassroomAccess();
  if (!access.userId || !access.online) return null;
  return <HandoutForActor key={access.userId} actor={access.userId} instructor={access.isInstructor} startInEdit={startInEdit} />;
}

function HandoutForActor({ actor, instructor, startInEdit }: { actor: string; instructor: boolean; startInEdit: boolean }) {
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const addFileId = params.get('addFile');
  const [showUpdate, setShowUpdate] = useState(params.get('update') === '1');
  // The requested mode is kept separately from the role: ?edit=1 survives async role verification,
  // and only a server-verified instructor ever sees the editor.
  const [wantEdit, setWantEdit] = useState(startInEdit);
  const editing = instructor && wantEdit;
  useEffect(() => {
    const next = new URLSearchParams(search);
    if (next.get('edit') === '1' || next.has('addFile')) setWantEdit(true);
    if (next.get('update') === '1') setShowUpdate(true);
  }, [search]);
  const consumeFile = () => {
    const next = new URLSearchParams(search);
    next.delete('addFile');
    navigate(`/materials${next.size ? `?${next}` : ''}`, { replace: true });
  };

  return (
    <div className="mt-8">
      {instructor && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Handout mode" data-testid="bar-handout-instructor" className="inline-flex rounded-full border border-border bg-card p-1 text-sm font-medium shadow-sm">
          <button type="button" aria-pressed={editing} onClick={() => setWantEdit(true)} data-testid="button-open-handout-editor"
            className={cn('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition', editing ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-primary')}>
            <PencilRuler className="h-3.5 w-3.5" />Edit Handout
          </button>
          <button type="button" aria-pressed={!editing} onClick={() => setWantEdit(false)} data-testid="button-handout-mode-student"
            className={cn('inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition', !editing ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-primary')}>
            <Eye className="h-3.5 w-3.5" />Published student view
          </button>
        </div>
        <button type="button" onClick={() => setShowUpdate((v) => !v)} aria-expanded={showUpdate} aria-controls="panel-handout-update" data-testid="button-post-update" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-primary transition hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"><Megaphone className="h-4 w-4" />Post update</button>
        </div>
      )}
      {instructor && <section id="panel-handout-update" hidden={!showUpdate} className="mb-8 rounded-2xl border border-border bg-card p-5 md:p-6">
        <div className="mb-2 flex justify-end"><button type="button" aria-label="Close update editor" onClick={() => {
          setShowUpdate(false);
          const next = new URLSearchParams(search); next.delete('update');
          navigate(`/materials${next.size ? `?${next}` : ''}`, { replace: true });
        }} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:text-primary"><X className="h-4 w-4" />Close</button></div>
        <InstructorClassUpdate active={showUpdate} />
      </section>}
      {/* Keep the inline editor mounted while previewing, so unsaved text survives the toggle. */}
      {instructor && (
        <div data-testid="panel-handout-editor" className={cn(!editing && 'hidden')}>
          <HandoutEditor actor={actor} onStudentView={() => setWantEdit(false)} addFileId={addFileId} onFileConsumed={consumeFile} />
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
