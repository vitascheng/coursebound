import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CourseFilePage, CourseFileVersion } from '@workspace/api-client-react';
import { CourseFilePageEditor } from './course-file-page-editor';

const version: CourseFileVersion = {
  id: 'draft-pdf', resourceId: 'file', number: 2, title: 'Lecture notes', description: '', name: 'notes.pdf',
  contentType: 'application/pdf', size: 100, builtin: false, status: 'needs_review', revision: 3, pageCount: 1,
  formattedPages: 1, failedPages: 0, publishedAt: null, reviewedAt: null, error: null,
  viewHref: '/materials?file=draft-pdf', contentUrl: null, downloadUrl: null, createdAt: '2026-12-01T10:00:00Z',
};
const page: CourseFilePage = {
  id: 'page-1', versionId: version.id, resourceId: version.resourceId, title: version.title,
  page: 1, pageCount: 1, versionRevision: version.revision, markdown: 'Check the first case.', checks: [], ready: true, tutorEligible: false,
};
const render = (v = version) => renderToStaticMarkup(createElement(QueryClientProvider, {
  client: new QueryClient(),
  children: createElement(CourseFilePageEditor, {
    actor: 'synthetic-instructor', version: v, page,
    onState: () => undefined, onChanged: () => undefined, onSaved: () => undefined, onReloadLatest: () => undefined,
  }),
}));

test('persistent Save page control submits its real form without nesting the AI form', () => {
  const html = render();
  const save = html.match(/<button[^>]*form="([^"]+)"[^>]*data-testid="button-save-page"/);
  assert.ok(save, 'Save page has a native form association');
  assert.ok(html.includes(`<form id="${save[1]}"`), 'Save page targets the page form');
  assert.equal([...html.matchAll(/<form\b/g)].length, 2);
  assert.match(html, /data-testid="page-editor-toolbar" class="sticky top-0/);
  assert.match(html, /aria-label="Save page 1"/);
});

test('page editing and its rendered preview use expanded viewport-relative space', () => {
  const html = render();
  assert.match(html, /data-testid="input-page-markdown"/);
  assert.match(html, /data-testid="preview-page-draft"/);
  assert.equal([...html.matchAll(/h-\[clamp\(24rem,58dvh,56rem\)\]/g)].length, 2);
  assert.match(html, /Check the first case\./);
});

test('viewing immutable published pages still cannot submit edits', () => {
  const html = render({ ...version, status: 'published', publishedAt: '2026-12-01T11:00:00Z' });
  assert.match(html, /status-page-locked/);
  assert.doesNotMatch(html, /button-save-page/);
});
