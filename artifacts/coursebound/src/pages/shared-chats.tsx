import { Link, useLocation, useSearch } from 'wouter';
import { ChevronLeft } from 'lucide-react';
import { useAuth } from '@workspace/auth-web';
import { useClassroomAccess } from '@/lib/classroom-access';
import { useAppState } from '@/lib/app-state';
import { SharedChatLibrary } from '@/components/shared-chat-library';
import { AccessErrorGate, GateCard, GateSkeleton, LoginGate, OfflineGate } from '@/components/classroom/gates';

/** Student review of their own shared conversations. Linked from the full-sharing panel only. */
export default function SharedChatsPage() {
  const auth = useAuth();
  const access = useClassroomAccess();
  const { local } = useAppState();
  const search = useSearch();
  const [, setLocation] = useLocation();
  if (!access.online || local) return <OfflineGate title="Your shared chats" />;
  if (auth.isLoading) return <GateSkeleton />;
  if (!auth.isAuthenticated || !access.userId) return <LoginGate title="Your shared chats" reason="Log in to review what your account has shared." />;
  if (access.isLoading) return <GateSkeleton />;
  if (access.isError) return <AccessErrorGate />;
  if (access.role !== 'student') {
    return <GateCard eyebrow="Not available" title="This review is for student accounts." testId="gate-not-student"><p>Only students can review their own originals. Instructors receive AI-assisted analysis, not student transcripts.</p></GateCard>;
  }
  const conversation = new URLSearchParams(search).get('conversation');
  return (
    <div className="space-y-4">
      <Link href="/" data-testid="link-back-workspace" className="inline-flex items-center gap-1 text-sm font-semibold text-primary"><ChevronLeft className="h-4 w-4" />Back to the workspace</Link>
      <SharedChatLibrary actorId={access.userId} conversationId={conversation}
        onSelect={(id) => setLocation(id ? `/shared-chats?conversation=${encodeURIComponent(id)}` : '/shared-chats')} />
    </div>
  );
}
