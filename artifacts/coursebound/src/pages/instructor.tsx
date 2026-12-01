import { Redirect, useLocation, useSearch } from 'wouter';
import { TEACHING_TOOLS as TABS, TeachingToolsMenu, type TeachingToolId as TabId } from '@/components/teaching-tools-menu';
import { InstructorChat } from '@/components/instructor-chat';
import { InstructorReport } from '@/components/instructor-report';
import { InstructorRecitations } from '@/components/instructor-recitations';
import { InstructorQuiz } from '@/components/instructor-quiz';
import { useAuth } from '@workspace/auth-web';
import { useClassroomAccess } from '@/lib/classroom-access';
import { AccessErrorGate, AccountIdCard, GateCard, GateSkeleton, LoginGate, OfflineGate, PreviewLink } from '@/components/classroom/gates';

const INTRO: Record<TabId, string> = {
  chat: 'Ask what your students are finding difficult and how to respond in class. Answers draw only on conversations students chose to share; their original chats stay private.',
  report: 'A written summary of shared learning difficulties for one period, generated only when you ask.',
  recitation: 'Plan a timed recitation session around a topic, grounded in course material.',
  quiz: 'Draft a short proof-based quiz you can review, edit and export.',
};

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
  return <InstructorWorkspace />;
}

function InstructorWorkspace() {
  const search = useSearch();
  const [location, setLocation] = useLocation();
  const qs = new URLSearchParams(search);
  const raw = qs.get('tab');
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : 'chat';

  const go = (id: TabId) => {
    // Stay on the current route component: switching / to /instructor would unmount every tool.
    if (id !== tab) setLocation(`${location}${id === 'chat' ? '' : `?tab=${id}`}`);
  };

  // Keep saved links to former Workspace tabs working.
  if (raw === 'files') return <Redirect to="/files" replace />;
  if (raw === 'updates') return <Redirect to="/materials?update=1" replace />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl font-semibold text-primary md:text-4xl">Teaching workspace</h1>
        <p data-testid="text-workspace-intro" className="max-w-2xl text-base leading-relaxed text-muted-foreground">{INTRO[tab]}</p>
      </header>

      <TeachingToolsMenu selected={tab} onSelect={go} />

      {/* Every tool stays mounted so drafts survive switching. */}
      {TABS.map((t) => (
        <section key={t.id} id={`panel-${t.id}`} aria-label={t.label} hidden={tab !== t.id} className="fade-up focus-visible:outline-none">
          {t.id === 'chat' ? <InstructorChat /> : t.id === 'report' ? <InstructorReport /> : t.id === 'recitation' ? <InstructorRecitations active={tab === 'recitation'} /> : <InstructorQuiz />}
        </section>
      ))}
    </div>
  );
}
