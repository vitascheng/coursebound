import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../artifacts/coursebound/src/${path}`, import.meta.url), 'utf8');

test('both roles keep privacy in Help while the main navigation stays focused', () => {
  const shell = read('components/shell.tsx');
  const nav = shell.slice(shell.indexOf('function getNav'), shell.indexOf('function AccountButton'));
  const [teacher, student] = nav.split('    : [');
  assert.equal([...teacher.matchAll(/href:/g)].length, 4);
  assert.doesNotMatch(teacher, /label: 'Privacy'/);
  assert.deepEqual([...student.matchAll(/href: '([^']+)'/g)].map((match) => match[1]), ['/', '/materials', '/classroom']);
  assert.doesNotMatch(student, /label: 'Privacy'/);
  const help = shell.slice(shell.indexOf('function HelpMenu'), shell.indexOf('function AccountMenu'));
  assert.match(help, /data-testid="link-nav-privacy".*onSelect=\{\(\) => setLocation\('\/privacy'\)\}/);
  assert.match(read('App.tsx'), /<Route path="\/privacy" component=\{PrivacyPage\}/);
  for (const id of ['button-help-menu', 'button-account-menu', 'link-own-tutor-topics', 'button-logout', 'banner-offline', 'banner-fallback']) assert.ok(shell.includes(id), id);
  assert.match(shell, /const teacher = isInstructor && mode === 'online'/);
});

test('teaching tools have one menu and preserve mounted tool state and old links', () => {
  const workspace = read('pages/instructor.tsx');
  const menu = read('components/teaching-tools-menu.tsx');
  assert.match(workspace, /<TeachingToolsMenu/);
  assert.match(workspace, /raw === 'updates'.*\/materials\?update=1/);
  assert.match(workspace, /hidden=\{tab !== t.id\}/);
  assert.match(menu, /DropdownMenuTrigger/);
  assert.match(menu, /TEACHING_TOOLS.slice\(1\)/);
  assert.doesNotMatch(menu, /DropdownMenuSub/);
});

test('file and page publication remain explicit separate actions with draft-only handoff', () => {
  const files = read('components/instructor-files.tsx');
  const editor = read('components/handout/handout-editor.tsx');
  const page = read('components/handout/handout-page.tsx');
  assert.match(files, /action: 'Publish file'/);
  assert.match(files, /This does not publish changes to the Handout page/);
  assert.match(files, /link-published-add-handout/);
  assert.match(files, /onDone=\{\(v\) => \{ refresh\(\); if \(isPdf\(v.contentType\)\) void runIndex\(v\);/);
  assert.match(editor, /placeHandoutFile\(doc, resource, parentId\)/);
  const placeCallback = editor.slice(editor.indexOf('onPlace={(resource, parentId)'), editor.indexOf('{picking &&'));
  assert.doesNotMatch(placeCallback, /mutate|doSave|doPublish/);
  assert.match(editor, /Publish page changes/);
  assert.match(page, /<InstructorClassUpdate active=\{showUpdate\}/);
  assert.match(page, /onFileConsumed=\{consumeFile\}/);
});

test('source controls remain available and response exports still use original snapshots', () => {
  const chat = read('components/instructor-chat.tsx');
  const report = read('components/instructor-report.tsx');
  assert.match(chat, /text-chat-scope-summary/);
  assert.match(chat, /hidden=\{!showScope\}/);
  assert.match(chat, /instructorReplyPdf\(m.reply/);
  assert.match(chat, /m.reply.snapshot.periodLabel/);
  assert.match(report, /text-report-scope-summary/);
  assert.match(report, /instructorReplyPdf\(report/);
});

test('public tour has the four areas without live instructor APIs, imports or enabled writes', () => {
  const preview = read('pages/instructor-preview.tsx');
  const samples = read('components/instructor-preview-samples.tsx');
  for (const id of ['workspace', 'questions', 'files', 'handout']) assert.ok(preview.includes(`id: '${id}'`));
  assert.match(preview, /<TeachingToolsMenu preview/);
  assert.doesNotMatch(preview + samples, /@workspace\/api-client-react|useQuery|fetch\(|InstructorChat|InstructorFiles|HandoutEditor|InstructorClassUpdate|localStorage|teaching-history/);
  assert.match(samples, /<details/);
  assert.doesNotMatch(samples, /<details[^>]*\bopen\b/);
  for (const tag of samples.matchAll(/<button\b[^>]*>/g)) assert.match(tag[0], /\bdisabled\b/);
});
