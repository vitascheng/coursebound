import { useAuth } from '@workspace/auth-web';
import { InstructorFiles } from '@/components/instructor-files';
import { AccessErrorGate, GateSkeleton, LoginGate, OfflineGate } from '@/components/classroom/gates';
import { useClassroomAccess } from '@/lib/classroom-access';

export default function FilesPage() {
  const auth = useAuth();
  const access = useClassroomAccess();
  if (!access.online) return <OfflineGate title="Course files" />;
  if (auth.isLoading) return <GateSkeleton />;
  if (!auth.isAuthenticated || !access.userId) return <LoginGate title="Course files" reason="Log in with your instructor account to manage course files." />;
  if (access.isLoading) return <GateSkeleton />;
  if (access.isError) return <AccessErrorGate />;
  // InstructorFiles independently checks the verified role and isolates state by account.
  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-semibold text-primary md:text-4xl">Files</h1>
      <InstructorFiles />
    </div>
  );
}
