import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import {
  getGetClassroomThreadsQueryKey, getGetClassroomThreadQueryKey, getGetClassroomRepliesQueryKey,
  type ClassroomThread, type ClassroomThreadsPage,
} from '@workspace/api-client-react';
import { canDeleteClassroomThread, forgetDeletedClassroomThread } from './classroom-moderation';

const thread = (id: string): ClassroomThread => ({
  id, body: `Fixture ${id}`, authorName: 'fixture', authorRole: 'student',
  createdAt: '2026-01-01T00:00:00.000Z', replyCount: 0, hasInstructorReply: false,
});

test('confirmation stays bound to the verified actor and the selected public topic', () => {
  const bound = { threadId: 'target', actor: 'teacher-one' };
  assert.equal(canDeleteClassroomThread(bound, bound, true), true);
  assert.equal(canDeleteClassroomThread(null, bound, true), false);
  assert.equal(canDeleteClassroomThread(bound, bound, false), false);
  assert.equal(canDeleteClassroomThread(bound, { ...bound, actor: 'teacher-two' }, true), false);
  assert.equal(canDeleteClassroomThread(bound, { ...bound, threadId: 'other' }, true), false);
});

test('successful moderation removes the topic from every loaded page and clears only its details', async () => {
  const client = new QueryClient();
  const list = [...getGetClassroomThreadsQueryKey(), 'teacher'];
  const older = [...getGetClassroomThreadsQueryKey({ cursor: 'older-page' }), 'teacher'];
  const student = [...getGetClassroomThreadsQueryKey(), 'student'];
  const detail = [...getGetClassroomThreadQueryKey('target'), 'teacher'];
  const replies = [...getGetClassroomRepliesQueryKey('target', { cursor: 'older-replies' }), 'teacher'];
  const other = [...getGetClassroomThreadQueryKey('other'), 'teacher'];
  const privateTopic = ['/api/tutor/conversations/private-topic', 'student'];
  try {
    for (const key of [list, older, student]) client.setQueryData(key, { items: [thread('target'), thread('other')], nextCursor: 'keep-cursor' });
    client.setQueryData(detail, thread('target'));
    client.setQueryData(replies, { items: ['fixture-reply'], nextCursor: null });
    client.setQueryData(other, thread('other'));
    client.setQueryData(privateTopic, { title: 'Private history is unchanged' });
    await forgetDeletedClassroomThread(client, 'target');
    for (const key of [list, older, student]) {
      const page = client.getQueryData<ClassroomThreadsPage>(key)!;
      assert.deepEqual(page.items.map((row) => row.id), ['other']);
      assert.equal(page.nextCursor, 'keep-cursor');
    }
    assert.equal(client.getQueryData(detail), undefined);
    assert.equal(client.getQueryData(replies), undefined);
    assert.deepEqual(client.getQueryData(other), thread('other'));
    assert.deepEqual(client.getQueryData(privateTopic), { title: 'Private history is unchanged' });
  } finally { client.clear(); }
});

test('an in-flight old list cannot bring a deleted topic back into the cache', async () => {
  const client = new QueryClient();
  const key = [...getGetClassroomThreadsQueryKey(), 'teacher'];
  let complete!: (value: ClassroomThreadsPage) => void;
  try {
    client.setQueryData(key, { items: [thread('target'), thread('other')], nextCursor: null });
    const pending = client.fetchQuery({ queryKey: key, staleTime: 0, queryFn: () => new Promise<ClassroomThreadsPage>((resolve) => { complete = resolve; }) }).catch(() => undefined);
    await forgetDeletedClassroomThread(client, 'target');
    complete({ items: [thread('target'), thread('other')], nextCursor: null });
    await pending;
    assert.deepEqual(client.getQueryData<ClassroomThreadsPage>(key)?.items.map((row) => row.id), ['other']);
  } finally { client.clear(); }
});

test('deletion UI is teacher-only, confirmation-gated, and preserves reply drafts when cancelled', () => {
  const source = readFileSync(new URL('../components/classroom/threads.tsx', import.meta.url), 'utf8');
  const dialog = readFileSync(new URL('../components/classroom/delete-thread-dialog.tsx', import.meta.url), 'utf8');
  const board = readFileSync(new URL('../pages/classroom.tsx', import.meta.url), 'utf8');
  assert.match(source, /\{instructor && <DeleteClassroomThreadDialog/);
  assert.match(source, /locked=\{!active \|\| deleteOpen\}/);
  assert.match(dialog, /all its replies for everyone/);
  assert.match(dialog, /This cannot be undone/);
  assert.match(dialog, /button-cancel-delete-classroom-topic/);
  assert.match(dialog, /canDeleteClassroomThread\(binding, current\.current, current\.current\.active\)/);
  assert.match(board, /scopeRef\.current === actor/);
  assert.match(board, /key=\{`\$\{scope\}:\$\{selected\}`\}/);
});
