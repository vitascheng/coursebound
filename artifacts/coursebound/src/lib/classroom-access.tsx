import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@workspace/auth-web';
import { useGetClassroomAccess, getGetClassroomAccessQueryKey, type ClassroomRole } from '@workspace/api-client-react';
import { useAppState } from '@/lib/app-state';
import { workspaceConversation } from '@/lib/conversation-identity';

export interface ClassroomAccessState {
  /** Auth user ID, or null when signed out. */
  userId: string | null;
  displayName: string | null;
  /** Verified server role. Null whenever unknown, unverified, mismatched or offline (fail closed). */
  role: ClassroomRole | null;
  isInstructor: boolean;
  isLoading: boolean;
  isError: boolean;
  online: boolean;
  retry: () => void;
  /** True while a provisioned account must replace its initial password; no role is checked meanwhile. */
  mustChangePassword: boolean;
  /** Last successful verification for the current identity. Display-only; never grants privileges. */
  lastVerified: { userId: string; role: ClassroomRole } | null;
}

const Ctx = createContext<ClassroomAccessState | null>(null);

/** Query-key prefixes that carry identity-scoped or shared server data. */
const SCOPED_PREFIXES = ['/api/course-files', '/api/classroom', '/api/instructor', '/api/insights', '/api/sharing', '/api/tutor'];

/** Full-text shared conversations and analysis derived from them. */
const SENSITIVE_PREFIXES = ['/api/course-files', '/api/instructor/files', '/api/sharing', '/api/instructor/shared-chats', '/api/instructor/teaching-topics', '/api/tutor'];

export function accessQueryKey(userId: string | null) {
  return [...getGetClassroomAccessQueryKey(), userId ?? 'signed-out'] as const;
}

export function ClassroomAccessProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const { mode, setMessages } = useAppState();
  const qc = useQueryClient();
  const userId = auth.user?.id ?? null;
  const online = mode === 'online';
  const authError = !!auth.error;
  const mustChange = !!auth.user?.mustChangePassword;
  const enabled = !!userId && auth.isAuthenticated && !authError && online && !mustChange;
  const confirmedSignedOut = !auth.isLoading && !authError && !auth.user;
  const [lastVerified, setLastVerified] = useState<{ userId: string; role: ClassroomRole } | null>(null);

  // Clear cached shared/role data whenever the signed-in identity changes, so a previous user's data cannot flash.
  const prev = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (auth.isLoading || authError) return;
    if (prev.current !== undefined && prev.current !== userId) {
      qc.removeQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && SCOPED_PREFIXES.some((p) => (q.queryKey[0] as string).startsWith(p)) });
      // Runs even while Workspace is not mounted. Old offline/HTTP replies can
      // no longer append another account's conversation on a later route visit.
      workspaceConversation.reset();
      setMessages(() => []);
    }
    prev.current = userId;
  }, [userId, auth.isLoading, authError, qc, setMessages]);

  // Forget the last verification on a real identity change or confirmed sign-out, never on a transient error.
  useEffect(() => {
    if (confirmedSignedOut || (userId && lastVerified && lastVerified.userId !== userId)) setLastVerified(null);
  }, [confirmedSignedOut, userId, lastVerified]);

  const q = useGetClassroomAccess({
    query: {
      queryKey: accessQueryKey(userId),
      enabled,
      staleTime: 0,
      refetchOnWindowFocus: 'always',
      refetchInterval: enabled ? 60000 : false,
      retry: 1,
    },
  });

  const value = useMemo<ClassroomAccessState>(() => {
    const data = enabled && !q.isError ? q.data : undefined;
    const valid = enabled && !mustChange && !authError && auth.isAuthenticated && !!data && !!userId && data.userId === userId && (data.role === 'student' || data.role === 'instructor');
    const role = valid ? data.role : null;
    return {
      userId,
      displayName: valid ? data.displayName : null,
      role,
      isInstructor: role === 'instructor',
      isLoading: !authError && (auth.isLoading || (enabled && q.isLoading)),
      isError: (authError && !!userId) || (enabled && (q.isError || (!!q.data && !valid))),
      online,
      mustChangePassword: mustChange,
      retry: () => { void auth.refresh().then(() => q.refetch()); },
      lastVerified: lastVerified && lastVerified.userId === userId ? lastVerified : null,
    };
  }, [enabled, mustChange, q.data, q.isLoading, q.isError, q.refetch, userId, auth.isLoading, auth.isAuthenticated, auth.refresh, authError, online, lastVerified]);

  useEffect(() => {
    if (value.role && value.userId && (lastVerified?.userId !== value.userId || lastVerified.role !== value.role)) {
      setLastVerified({ userId: value.userId, role: value.role });
    }
  }, [value.role, value.userId, lastVerified]);

  // Fail closed: once verification fails or no role is held, drop cached shared-chat content.
  const noRole = !value.isLoading && !value.role;
  useEffect(() => {
    if (!value.isError && !noRole) return;
    qc.removeQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && SENSITIVE_PREFIXES.some((p) => (q.queryKey[0] as string).startsWith(p)) });
  }, [value.isError, noRole, qc]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useClassroomAccess(): ClassroomAccessState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useClassroomAccess must be used inside ClassroomAccessProvider');
  return v;
}
