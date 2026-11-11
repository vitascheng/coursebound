import { useRef, type KeyboardEvent } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { BookOpenText, History, ClipboardList, FileBarChart, FolderOpen, Megaphone, MessagesSquare, NotebookPen } from 'lucide-react';
import { InstructorChat } from '@/components/instructor-chat';
import { SharedChatLibrary } from '@/components/shared-chat-library';
import { InstructorFiles } from '@/components/instructor-files';
import { InstructorReport } from '@/components/instructor-report';
import { InstructorRecitations } from '@/components/instructor-recitations';
import { InstructorQuiz } from '@/components/instructor-quiz';
import { InstructorClassUpdate } from '@/components/instructor-class-update';
import { cn } from '@/lib/utils';
import { useAuth } from '@workspace/auth-web';
import { useClassroomAccess } from '@/lib/classroom-access';
import { AccessErrorGate, AccountIdCard, GateCard, GateSkeleton, LoginGate, OfflineGate, PreviewLink } from '@/components/classroom/gates';

const TABS = [
  { id: 'chat', label: 'Chat', icon: MessagesSquare },
  { id: 'updates', label: 'Class update', icon: Megaphone },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'shared-chats', label: 'Shared chats', icon: BookOpenText },
  { id: 'report', label: 'Weekly report', icon: FileBarChart },
  { id: 'recitation', label: 'Recitation', icon: ClipboardList },
  { id: 'quiz', label: 'Quiz', icon: NotebookPen },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function InstructorPage() {
  const auth = useAuth();
  const access = useClassroomAccess();
  if (!access.online) return <OfflineGate title="Instructor workspace" preview />;
  if (auth.isLoading) return <GateSkeleton />;
  if (!auth.isAuthenticated || !access.userId) return <LoginGate title="Instructor workspace" reason="Log in to continue." preview />;
  if (access.isLoading) return <GateSkeleton />;
  if (access.isError) return <AccessErrorGate preview />;
  if (!access.isInstructor) {
    return (
      <div className="space-y-4">
        <GateCard eyebrow="Not available" title="This page is for verified instructors." testId="gate-not-instructor">
          <p>This is a student account. Teacher accounts are set up by the course owner. Your private study workspace and Class Q&A are unaffected.</p>
          <PreviewLink />
        </GateCard>
        <div className="mx-auto max-w-xl"><AccountIdCard /></div>
      </div>
    );
  }
  return <InstructorWorkspace actorId={access.userId} />;
}

function InstructorWorkspace({ actorId }: { actorId: string }) {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const qs = new URLSearchParams(search);
  const raw = qs.get('tab');
  const conversation = qs.get('conversation');
  const exchange = qs.get('exchange');
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : 'chat';
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const go = (id: TabId) => { if (id !== tab) setLocation(`/instructor?tab=${id}`); };
  const onKey = (e: KeyboardEvent, i: number) => {
    let j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = TABS.length - 1;
    if (j < 0) return;
    e.preventDefault(); go(TABS[j].id); refs.current[j]?.focus();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Verified instructor</p>
          <h1 className="font-display text-2xl font-semibold text-primary md:text-3xl">Course workspace</h1>
        </div>
        <div className="max-w-sm space-y-1.5 text-xs text-muted-foreground">
          <p>Access is verified by the server for your account. Shared chats contain only conversations students explicitly opted in to share.</p>
          <Link href="/?topics=1" data-testid="link-own-tutor-topics" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><History className="h-3 w-3" />Your own tutor topics (private to your account)</Link>
        </div>
      </div>
      <div role="tablist" aria-label="Instructor sections" className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-card p-1 shadow-sm sm:flex sm:flex-wrap">
        {TABS.map((t, i) => {
          const Icon = t.icon; const sel = tab === t.id;
          return (
            <button key={t.id} ref={(el) => { refs.current[i] = el; }} id={`tab-${t.id}`} role="tab" type="button" aria-selected={sel} aria-controls={`panel-${t.id}`} tabIndex={sel ? 0 : -1}
              data-testid={`tab-${t.id}`} onClick={() => go(t.id)} onKeyDown={(e) => onKey(e, i)}
              className={cn('inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-none', sel ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
              <Icon className="h-4 w-4" />{t.label}
            </button>
          );
        })}
      </div>
      {TABS.map((t) => (
        <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={tab !== t.id} tabIndex={0} className="focus-visible:outline-none">
          {t.id === 'shared-chats' ? (tab === 'shared-chats' && <SharedChatLibrary audience="instructor" actorId={actorId} conversationId={conversation} exchangeId={exchange}
            onSelect={(id) => setLocation(id ? `/instructor?tab=shared-chats&conversation=${encodeURIComponent(id)}` : '/instructor?tab=shared-chats')} />) : t.id === 'chat' ? <InstructorChat /> : t.id === 'files' ? <InstructorFiles /> : t.id === 'report' ? <InstructorReport /> : t.id === 'recitation' ? <InstructorRecitations active={tab === 'recitation'} /> : t.id === 'quiz' ? <InstructorQuiz /> : <InstructorClassUpdate active={tab === 'updates'} />}
        </div>
      ))}
    </div>
  );
}
