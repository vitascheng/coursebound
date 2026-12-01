import { useRef } from 'react';
import { useLocation, useSearch } from 'wouter';
import { AlertTriangle, ArrowLeft, MessagesSquare, RotateCcw } from 'lucide-react';
import { useAuth } from '@workspace/auth-web';
import { useClassroomAccess } from '@/lib/classroom-access';
import { AccessErrorGate, AccountIdCard, GateSkeleton, LoginGate, OfflineGate } from '@/components/classroom/gates';
import { QuestionComposer } from '@/components/classroom/composer';
import { ThreadList, ThreadView } from '@/components/classroom/threads';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ClassroomPage() {
  const auth = useAuth();
  const access = useClassroomAccess();
  const shownRole = access.role ?? access.lastVerified?.role ?? null;
  const title = shownRole === 'instructor' ? 'Student questions' : 'Class Q&A';

  if (!access.online) return <OfflineGate title={title} />;
  // Keep the same verified identity's board mounted through a transient check failure, locked, so drafts survive.
  if (access.lastVerified && access.userId === access.lastVerified.userId && !access.role) {
    return <ClassroomBoard scope={access.userId} instructor={access.lastVerified.role === 'instructor'} title={title} locked checking={access.isLoading} onRetry={access.retry} />;
  }
  if (auth.isLoading) return <GateSkeleton />;
  if (!auth.isAuthenticated || !access.userId) return <LoginGate title="Class Q&A" reason="Shared course questions are visible only to people signed in to this workspace. Log in to read and post." />;
  if (access.isLoading) return <GateSkeleton />;
  if (access.isError || !access.role) return <AccessErrorGate />;
  return <ClassroomBoard scope={access.userId} instructor={access.isInstructor} title={title} locked={false} checking={false} onRetry={access.retry} />;
}

function ClassroomBoard({ scope, instructor, title, locked, checking, onRetry }: { scope: string; instructor: boolean; title: string; locked: boolean; checking: boolean; onRetry: () => void }) {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const rawSelected = new URLSearchParams(search).get('thread');
  const selected = rawSelected && UUID_RE.test(rawSelected) ? rawSelected.toLowerCase() : null;
  const invalidSelection = rawSelected !== null && selected === null;
  const selectedRef = useRef<string | null>(rawSelected); selectedRef.current = rawSelected;
  const select = (id: string | null) => setLocation(id ? `/classroom?thread=${encodeURIComponent(id)}` : '/classroom');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 data-testid="text-classroom-title" className="font-display text-3xl font-semibold text-primary md:text-4xl">{title}</h1>
          <p className={instructor ? 'mt-2 max-w-2xl text-base leading-relaxed text-muted-foreground' : 'mt-2 max-w-xl text-sm text-muted-foreground'}>
            {instructor
              ? 'Questions students chose to post publicly. Open one to read it and reply. Your replies are labelled as the professor, are never generated automatically, and are visible to everyone signed in to this course workspace.'
              : 'Separate from your private tutor. Only what you deliberately send appears here, for everyone signed in to this course workspace.'}
          </p>
        </div>
        {!instructor && <div className="w-full max-w-md"><AccountIdCard compact /></div>}
      </div>

      {locked && (
        <div data-testid="banner-access-locked" role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm">
          <AlertTriangle className="h-4 w-4 text-accent" />
          <span>{checking ? 'Re-checking your sign-in...' : 'Your sign-in or role could not be re-verified.'} Posting and updates are paused. Your unsent text is kept in this tab.</span>
          <button data-testid="button-retry-locked" onClick={onRetry} className="ml-auto inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"><RotateCcw className="h-3 w-3" />Retry</button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)]">
        <aside className={selected || invalidSelection ? 'hidden space-y-4 lg:block' : 'space-y-4'}>
          {!instructor && <QuestionComposer locked={locked} onPosted={(t, startedOn) => { if (selectedRef.current === startedOn && UUID_RE.test(t.id)) select(t.id); }} startedOnRef={selectedRef} />}
          <div>
            {instructor
              ? <h2 className="mb-2 text-base font-semibold text-foreground">Latest questions</h2>
              : <h2 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground"><MessagesSquare className="h-3.5 w-3.5" />Latest questions</h2>}
            <ThreadList scope={scope} selectedId={selected} onSelect={(id) => select(id)} active={!locked} />
          </div>
        </aside>
        <section className={selected || invalidSelection ? '' : 'hidden lg:block'}>
          {invalidSelection ? (
            <div data-testid="status-invalid-thread" className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm">
              <p className="font-semibold text-destructive">This question link is not valid.</p>
              <button data-testid="button-invalid-back" onClick={() => select(null)} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary"><ArrowLeft className="h-3.5 w-3.5" />All questions</button>
            </div>
          ) : selected ? (
            <>
              <button data-testid="button-back-to-list" onClick={() => select(null)} className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-primary lg:hidden"><ArrowLeft className="h-3.5 w-3.5" />All questions</button>
              <ThreadView key={selected} threadId={selected} scope={scope} active={!locked} instructor={instructor} />
            </>
          ) : (
            <div data-testid="empty-selection" className="flex min-h-[18rem] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/50 p-8 text-center">
              <p className="font-display text-xl text-primary">{instructor ? 'Choose a question to answer.' : 'Pick a question from the margin.'}</p>
              <p className={instructor ? 'mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground' : 'mt-1 max-w-xs text-xs text-muted-foreground'}>{instructor ? 'The original question, earlier replies and your reply box open here. Replies are visible to everyone signed in to this course workspace.' : 'Its replies, older replies and a reply box open here. Anyone signed in can reply.'}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
