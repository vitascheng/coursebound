import {
  getGetTutorConversationQueryKey,
  getListTutorConversationsQueryKey,
  getListTutorExchangesQueryKey,
  type ListTutorConversationsParams,
  type ListTutorExchangesParams,
} from '@workspace/api-client-react';
import { useAppState } from '@/lib/app-state';
import { useClassroomAccess } from '@/lib/classroom-access';
import { workspaceConversation } from '@/lib/conversation-identity';

/**
 * Saved personal topics are only offered to a verified, online account (student or instructor).
 * Any loading, error, offline or password-change state fails closed to session-only chat.
 */
export function useTutorAccess() {
  const { local } = useAppState();
  const access = useClassroomAccess();
  const eligible = !local && access.online && !access.isError && !access.isLoading && !access.mustChangePassword
    && !!access.userId && (access.role === 'student' || access.role === 'instructor');
  return { eligible, actor: eligible ? access.userId : null, access, local };
}

export const statusOf = (e: unknown): number | undefined =>
  typeof e === 'object' && e !== null && typeof (e as { status?: unknown }).status === 'number' ? (e as { status: number }).status : undefined;

/** Every tutor cache entry carries the actor ID so an account switch can never reuse another account's data. */
export const topicKeys = {
  list: (actor: string, params: ListTutorConversationsParams) => [...getListTutorConversationsQueryKey(params), actor] as const,
  listPrefix: () => getListTutorConversationsQueryKey()[0],
  topic: (actor: string, id: string) => [...getGetTutorConversationQueryKey(id), actor] as const,
  exchanges: (actor: string, params: ListTutorExchangesParams) => [...getListTutorExchangesQueryKey(params), actor] as const,
  exchangesPrefix: () => getListTutorExchangesQueryKey()[0],
};

/**
 * Unsent drafts: tab memory only, never browser storage. Keyed by session epoch, actor and topic,
 * so an account switch or reset makes every earlier draft unreachable.
 */
const drafts = new Map<string, string>();
const draftKey = (actor: string, topic: string) => `${workspaceConversation.epoch()}|${actor}|${topic}`;
export const topicDrafts = {
  get: (actor: string, topic: string) => drafts.get(draftKey(actor, topic)) ?? '',
  set: (actor: string, topic: string, text: string) => {
    const prefix = `${workspaceConversation.epoch()}|`;
    for (const k of drafts.keys()) if (!k.startsWith(prefix)) drafts.delete(k);
    if (text) drafts.set(draftKey(actor, topic), text); else drafts.delete(draftKey(actor, topic));
  },
};

/** Topics deleted in this tab. Late replies for them are ignored. */
const deleted = new Set<string>();
export const deletedTopics = { add: (id: string) => deleted.add(id), has: (id: string) => deleted.has(id) };

/** Only the selected topic ID is remembered, per account. Never message content. */
const LAST_KEY = (actor: string, scope: string) => `coursebound-last-topic:${actor}:${scope}`;
export const lastTopic = {
  get: (actor: string, scope: string): string | null => { try { return localStorage.getItem(LAST_KEY(actor, scope)); } catch { return null; } },
  set: (actor: string, scope: string, id: string | null) => {
    try { if (id) localStorage.setItem(LAST_KEY(actor, scope), id); else localStorage.removeItem(LAST_KEY(actor, scope)); } catch { /* storage unavailable */ }
  },
};

export const titleFrom = (question: string) => {
  const flat = question.replace(/\s+/g, ' ').trim();
  return flat.length > 72 ? `${flat.slice(0, 69).trimEnd()}...` : flat || 'Untitled topic';
};

export const isUuid = (v: string | null | undefined): v is string =>
  !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/**
 * In-flight saved sends, kept outside React so a remount or URL change cannot drop the optimistic turn.
 * Tab memory only; bound to actor, epoch and topic. Never resent automatically.
 */
export type PendingSend = {
  actor: string; epoch: number; topicId: string; requestId: string; question: string;
  state: 'sending' | 'checking' | 'failed'; error?: string; guidance?: import('@workspace/api-client-react').Guidance;
};
let pendingList: PendingSend[] = [];
const pendingListeners = new Set<() => void>();
export const pendingSends = {
  snapshot: () => pendingList,
  subscribe: (fn: () => void) => { pendingListeners.add(fn); return () => { pendingListeners.delete(fn); }; },
  upsert: (p: PendingSend) => {
    const ep = workspaceConversation.epoch();
    pendingList = [...pendingList.filter((x) => x.requestId !== p.requestId && x.epoch === ep), p];
    pendingListeners.forEach((f) => f());
  },
  patch: (requestId: string, fn: (p: PendingSend) => PendingSend) => {
    pendingList = pendingList.map((x) => (x.requestId === requestId ? fn(x) : x));
    pendingListeners.forEach((f) => f());
  },
  remove: (requestId: string) => {
    pendingList = pendingList.filter((x) => x.requestId !== requestId);
    pendingListeners.forEach((f) => f());
  },
};
