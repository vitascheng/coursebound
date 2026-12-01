import type { QueryClient } from '@tanstack/react-query';
import {
  getGetClassroomThreadsQueryKey, getGetClassroomThreadQueryKey, getGetClassroomRepliesQueryKey,
  type ClassroomThreadsPage,
} from '@workspace/api-client-react';

export type ClassroomDeleteBinding = { threadId: string; actor: string };

export function canDeleteClassroomThread(bound: ClassroomDeleteBinding | null, current: ClassroomDeleteBinding, active: boolean) {
  return active && !!bound && bound.threadId === current.threadId && bound.actor === current.actor;
}

/** Clear only the removed public discussion, including older pages and account-scoped caches. */
export async function forgetDeletedClassroomThread(client: QueryClient, threadId: string) {
  const listKey = getGetClassroomThreadsQueryKey();
  const detailPath = getGetClassroomThreadQueryKey(threadId)[0];
  const repliesPath = getGetClassroomRepliesQueryKey(threadId)[0];
  const removedDetail = (key: readonly unknown[]) => key[0] === detailPath || key[0] === repliesPath;
  await client.cancelQueries({ predicate: (query) => query.queryKey[0] === listKey[0] || removedDetail(query.queryKey) });
  client.setQueriesData<ClassroomThreadsPage>({ queryKey: listKey }, (page) => (
    page ? { ...page, items: page.items.filter((thread) => thread.id !== threadId) } : page
  ));
  client.removeQueries({ predicate: (query) => removedDetail(query.queryKey) });
  void client.invalidateQueries({ queryKey: listKey });
}
