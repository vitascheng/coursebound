import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../artifacts/coursebound/src/${path}`, import.meta.url), 'utf8');

test('the account occupies the top-right grid cell independently of the navigation', () => {
  const shell = read('components/shell.tsx');
  assert.match(shell, /data-testid="header-layout"[^>]+grid-cols-\[minmax\(0,1fr\)_auto\]/);
  assert.match(shell, /data-testid="header-account"[^>]+col-start-2 row-start-1[^>]+xl:col-start-3/);
  assert.match(shell, /aria-label="Main navigation"[^>]+row-start-2[^>]+xl:col-start-2 xl:row-start-1/);
  assert.match(shell, /<AccountMenu teacher=\{teacher\} \/>/);
  assert.doesNotMatch(shell, /<ModeSwitch/);
});

test('the username remains visible on phones for both roles and guest sign-in uses the same area', () => {
  const shell = read('components/shell.tsx');
  const user = shell.match(/<span data-testid="text-header-user"[^>]*>/)?.[0];
  assert.ok(user);
  assert.doesNotMatch(user, /\bhidden\b/);
  assert.match(user, /className="block/);
  assert.match(shell, /title=\{user.andrewId\}/);
  assert.match(shell, /mode !== 'online' \|\| !isAuthenticated \|\| !user/);
  assert.match(shell, /button-header-login" onClick=\{login\}/);
  const logout = shell.split('\n').find((line) => line.includes('data-testid="button-logout"'));
  assert.ok(logout?.includes('disabled={isBusy}'));
  assert.ok(logout?.includes('onSelect={() => void logout()}'));
  assert.match(shell, /teacher \? 'Professor account' : 'Your account'/);
});

test('student and teacher headings and reply bodies use the same type scale', () => {
  for (const file of ['pages/workspace.tsx', 'pages/instructor.tsx', 'pages/materials.tsx', 'pages/privacy.tsx', 'pages/classroom.tsx', 'pages/files.tsx', 'components/new-topic-name-editor.tsx']) {
    assert.match(read(file), /cb-page-title/, file);
  }
  for (const file of ['components/session-chat.tsx', 'components/saved-topic-chat.tsx', 'components/instructor-chat.tsx', 'components/instructor-report.tsx']) {
    assert.match(read(file), /<MathMarkdown[^>]+className="cb-body-copy/, file);
  }
  const css = read('index.css');
  assert.match(css, /\.cb-page-title\s*\{[^}]+font-size: 1.875rem/);
  assert.match(css, /\.cb-page-title \{ font-size: 2.25rem/);
  assert.match(css, /\.cb-body-copy\s*\{[^}]+--app-font-sans[^}]+font-size: 0.9375rem/);
  assert.doesNotMatch(css, /\.katex[^}]*font-family:\s*var\(--app-font-sans/);
});

test('role destinations, offline warnings and returning online remain intact', () => {
  const shell = read('components/shell.tsx');
  const nav = shell.slice(shell.indexOf('function getNav'), shell.indexOf('function AccountButton'));
  const [teacher, student] = nav.split('    : [');
  assert.match(teacher, /href: '\/files'/);
  assert.doesNotMatch(student, /href: '\/files'/);
  assert.doesNotMatch(student, /href: '\/privacy'/);
  assert.match(shell, /data-testid="link-nav-privacy".*onSelect=\{\(\) => setLocation\('\/privacy'\)\}/);
  assert.match(shell, /button-mode-offline/);
  assert.match(shell, /button-mode-online/);
  assert.match(shell, /banner-offline/);
  assert.match(shell, /banner-fallback/);
  assert.match(shell, /button-banner-go-online" onClick=\{\(\) => \{ setMode\('online'\); clearFallback\(\);/);
});

test('the topic heading omits redundant saving and teaching-analysis captions', () => {
  const workspace = read('pages/workspace.tsx');
  assert.doesNotMatch(workspace, /status-topic-saved|text-topic-sharing-scope/);
  assert.doesNotMatch(workspace, /Saved to your account|Contributing to AI teaching analysis|Not contributing to teaching analysis/);
  assert.match(workspace, /topic\.exchangeCount/);
  assert.match(workspace, /link-topic-exercise/);
});

test('the two dynamic student prompts remain adjacent to the question form', () => {
  const workspace = read('pages/workspace.tsx');
  assert.match(workspace, /workspacePrompts\(/);
  assert.match(workspace, /flex flex-col gap-1.5/);
  assert.doesNotMatch(workspace, /Course materials|Sharing settings/);
  const session = read('components/session-chat.tsx');
  assert.match(session, /renderPrompts\(\{ messages, draft, ask/);
  assert.match(session, /data-testid="input-question"/);
  assert.match(session, /e\.nativeEvent\.isComposing/);
  assert.match(read('components/saved-topic-chat.tsx'), /topicDrafts\.get\(actor, draftSlot\)/);
});
