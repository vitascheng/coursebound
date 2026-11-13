import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = (path) => readFileSync(new URL(`../../artifacts/coursebound/src/${path}`, import.meta.url), 'utf8');
const workspace = source('pages/workspace.tsx');
const editor = source('components/new-topic-name-editor.tsx');
const rail = source('components/topic-rail.tsx');

test('the homepage title is editable before the first question and for saved topics', () => {
  assert.match(workspace, /const canEditTitle = !!topic \|\| !chatParam/);
  assert.match(workspace, /data-testid="button-edit-topic-title"/);
  assert.match(workspace, /titleEditor=\{renaming && canEditTitle/);
  assert.match(workspace, /<NewTopicNameEditor onSave=\{createWithTitle\}/);
  assert.match(workspace, /<RenameRow key=\{topic\.id\}[^>]* heading /);
});

test('a chosen name is saved directly, while unnamed chats still use the first question', () => {
  assert.match(workspace, /kind: 'workspace', title: name/);
  assert.match(workspace, /const createTopic = \(question: string\) => createWithTitle\(titleFrom\(question\)\)/);
  assert.match(editor, /await onSave\(title\.trim\(\)\)/);
  assert.doesNotMatch(editor, /useSendQuestion|useCreateTutorConversation/);
});

test('naming a new topic preserves the current unsent question without saving it to the server', () => {
  const moved = workspace.indexOf("topicDrafts.set(actor, t.id, topicDrafts.get(actor, 'new:workspace:'))");
  const cleared = workspace.indexOf("topicDrafts.set(actor, 'new:workspace:', '')", moved);
  const navigated = workspace.indexOf('setLocation(`/?chat=${t.id}`)', cleared);
  assert.ok(moved > 0 && cleared > moved && navigated > cleared);
  assert.match(workspace, /<fieldset disabled=\{!topic && create\.isPending\}/);
});

test('creation and renaming retain ownership, navigation and concurrency safeguards', () => {
  assert.match(workspace, /expectedAccountId: actor/);
  assert.match(workspace, /if \(epoch !== workspaceConversation\.epoch\(\)\) return t/);
  assert.match(workspace, /mounted\.current && viewRef\.current === null && version === viewVersion\.current/);
  assert.match(workspace, /topicKeys\.topic\(actor, t\.id\)/);
  assert.match(rail, /expectedAccountId: b\.actor, expectedVersion: b\.version/);
  assert.match(rail, /statusOf\(e\) === 409/);
});

test('the title editor validates names, supports cancel and composition, and keeps failures visible', () => {
  assert.match(editor, /value\.trim\(\) \|\| 'Enter a topic name\.'/);
  assert.match(editor, /maxLength=\{120\}/);
  assert.match(editor, /event\.nativeEvent\.isComposing/);
  assert.match(editor, /event\.key === 'Escape' && !isSubmitting/);
  assert.match(editor, /disabled=\{isSubmitting\}/);
  assert.match(editor, /form\.setError\('root'/);
  assert.match(editor, /role="alert"/);
  assert.match(rail, /if \(rename\.isPending\) return/);
  assert.match(rail, /e\.nativeEvent\.isComposing/);
});
