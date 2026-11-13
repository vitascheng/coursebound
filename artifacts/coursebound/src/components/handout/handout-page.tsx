import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGetHandout, getGetHandoutQueryKey } from '@workspace/api-client-react';
import { PencilRuler, RotateCcw } from 'lucide-react';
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
  const overlayRef = useRef<HTMLDivElement>(null);

  // Fullscreen editor owns the viewport: lock page scroll while open, restore it afterwards.
  useEffect(() => {
    if (!editing) return;
    const prev = document.body.style.overflow;
    const y = window.scrollY;
    document.body.style.overflow = 'hidden';
    // Keep focus inside the editor: the covered app becomes inert. The overlay and Radix dialogs/menus
    // portal to <body>, outside #root, so they stay interactive.
    const entry = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById('root');
    const wasInert = root?.inert ?? false;
    if (root) root.inert = true;
    const focusFrame = requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>('[data-testid="button-exit-editor"]') ?? overlayRef.current;
      target?.focus();
    });
    return () => {
      cancelAnimationFrame(focusFrame);
      if (root) root.inert = wasInert;
      document.body.style.overflow = prev;
      window.scrollTo({ top: y });
      requestAnimationFrame(() => entry?.isConnected && entry.focus({ preventScroll: true }));
    };
  }, [editing]);

  return (
    <div className="mt-8">
      {instructor && (
        <div data-testid="bar-handout-instructor" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/[0.04] px-4 py-3">
          <p className="min-w-0 text-sm text-muted-foreground"><span className="font-semibold text-primary">You are viewing what students see.</span> The Handout stays editable after publishing.</p>
          <button type="button" onClick={() => setWantEdit(true)} data-testid="button-open-handout-editor"
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition active:scale-95">
            <PencilRuler className="h-4 w-4" />Edit Handout
          </button>
        </div>
      )}
      {/* Editor stays mounted (hidden) while previewing, so unsaved text survives. Rendered fullscreen above the course chrome;
          dialogs and menus portal at z-50, above this layer. */}
      {instructor && createPortal(
        <div ref={overlayRef} tabIndex={-1} role="dialog" aria-modal={editing} aria-label="Handout editor" data-testid="overlay-handout-editor"
          className={cn('fixed inset-0 z-[45] overflow-y-auto overflow-x-hidden overscroll-contain bg-background', !editing && 'hidden')}>
          <div className="w-full px-3 pb-24 sm:px-6 lg:px-10">
            <HandoutEditor actor={actor} onStudentView={() => setWantEdit(false)} />
          </div>
        </div>,
        document.body,
      )}
      <PublishedHandout actor={actor} />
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
