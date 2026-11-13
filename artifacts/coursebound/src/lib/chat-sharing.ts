import { useGetChatSharing, getGetChatSharingQueryKey, type ChatCapture } from '@workspace/api-client-react';
import { useAppState } from '@/lib/app-state';
import { useClassroomAccess } from '@/lib/classroom-access';

export { newConversationKey, workspaceConversation } from './conversation-identity';

export const isConflict = (e: unknown) => typeof e === 'object' && e !== null && (e as { status?: unknown }).status === 409;

/**
 * Account-bound full-chat sharing state. Only a verified student, online, outside fallback, may see or use it.
 * Legacy browser tag consent is never consulted here.
 */
export function useFullChatSharing() {
  const { local } = useAppState();
  const access = useClassroomAccess();
  const eligible = !local && access.online && access.role === 'student' && !!access.userId;
  const q = useGetChatSharing({
    query: {
      queryKey: [...getGetChatSharingQueryKey(), access.userId ?? 'signed-out'],
      enabled: eligible,
      staleTime: 0,
      refetchOnWindowFocus: 'always',
      refetchInterval: eligible ? 60000 : false,
      retry: 1,
    },
  });
  const data = eligible && !q.isError ? q.data : undefined;
  const active = !!data && data.enabled && !data.needsConfirmation && data.version > 0;
  return {
    eligible,
    userId: access.userId,
    query: q,
    data,
    active,
    /** Fields for useSendQuestion, or nothing. Never sent when not verified active. */
    fields: (conversationKey: string): { shareConsentVersion?: number; conversationKey?: string; sharingAccountId?: string } =>
      active && data && access.userId ? { shareConsentVersion: data.version, conversationKey, sharingAccountId: access.userId } : {},
  };
}

export const CAPTURE_LABEL: Record<ChatCapture['status'], string> = {
  shared: 'Contributed to AI teaching analysis',
  partial: 'Partly contributed to analysis',
  not_shared: 'Not contributed to teaching analysis',
  failed: 'Analysis contribution failed',
};
