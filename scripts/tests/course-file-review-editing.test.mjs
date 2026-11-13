import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const source = name => readFileSync(new URL(`../../artifacts/coursebound/src/components/${name}.tsx`, import.meta.url), 'utf8');

test('review exposes manual typesetting, rendered preview and explicit AI apply/discard', () => {
  const editor = source('course-file-page-editor');
  for (const id of ['input-page-markdown', 'preview-page-draft', 'button-save-page', 'preview-ai-proposal', 'button-ai-apply', 'button-ai-discard']) assert.ok(editor.includes(id), id);
  assert.match(editor, /useSaveCourseFilePage/);
  assert.match(editor, /useProposeCourseFilePageEdit/);
});

test('saving and AI proposals bind to the loaded page revision, not refetched metadata', () => {
  const editor = source('course-file-page-editor');
  assert.match(editor, /useRef\(page\.versionRevision \?\? version\.revision\)/);
  assert.match(editor, /expectedRevision: baselineRevision\.current/);
  assert.match(editor, /incomingRevision >= baselineRevision\.current/);
  assert.match(editor, /page\.versionRevision, version\.revision, dirty, proposal, aiRunning/);
  assert.match(editor, /form\.getValues\('markdown'\) !== t\.input/);
  assert.match(editor, /form\.getValues\('markdown'\) !== proposal\.input/);
  assert.match(source('instructor-file-review'), /expectedRevision: reviewRevision\.current \?\? v\.revision/);
});

test('review blocks pending drafts and protects page changes and close actions', () => {
  const review = source('instructor-file-review');
  assert.match(review, /editor\.dirty \|\| editor\.busy \|\| editor\.proposalPending/);
  assert.match(review, /beforeunload/);
  assert.match(review, /button-guard-keep/);
  assert.match(review, /button-guard-discard/);
  assert.match(review, /getGetCourseFilePageQueryKey/);
  assert.match(review, /getGetCourseFileVersionQueryKey/);
});

test('AI warnings survive application and saving without auto-confirming review', () => {
  const editor = source('course-file-page-editor');
  assert.match(editor, /setAiChecks/);
  assert.match(editor, /checks: aiChecks/);
  const review = source('instructor-file-review');
  assert.match(review, /setVerified\(false\); setNoLegacy\(false\)/);
  assert.doesNotMatch(editor, /useReviewCourseFileIndex|usePublishCourseFileVersion/);
});
