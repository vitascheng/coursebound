import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Router } from 'wouter';
import type { CourseFileResource, CourseFileVersion } from '@workspace/api-client-react';
import { GroupedList, HelpPopover, RemovedFiles, SearchBox } from './library';
import { ResourceRow, workingVersion } from './resource-row';

const file = (id: string, category = 'Lecture notes'): CourseFileResource => ({
  id, title: id, category, description: '', kind: 'attachment', builtin: false,
  revision: 1, viewHref: '/materials', deleted: false, activeVersionId: null, versions: [],
});
const renderRow = (r: CourseFileResource) => createElement('li', { key: r.id }, r.title);

test('contextual help starts closed and keeps guidance out of the page layout', () => {
  const html = renderToStaticMarkup(createElement(HelpPopover, {
    label: 'File requirements', testId: 'file-requirements', children: 'Hidden guidance text',
  }));
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(html, /File requirements/);
  assert.doesNotMatch(html, /Hidden guidance text/);
});

test('search has an accessible name, controlled value and clear control', () => {
  const html = renderToStaticMarkup(createElement(SearchBox, { value: 'proof', onChange: () => undefined }));
  assert.match(html, /type="search"/);
  assert.match(html, /aria-label="Search files/);
  assert.match(html, /value="proof"/);
  assert.match(html, /aria-label="Clear search"/);
});

test('categories start folded with headings and counts, not resource rows', () => {
  const html = renderToStaticMarkup(createElement(GroupedList, {
    resources: [file('Notes A'), file('Notes B'), file('Worksheet', 'Weekly / worksheets')], query: '', renderRow,
  }));
  assert.match(html, /aria-label="Lecture notes"/);
  assert.match(html, /aria-label="Weekly \/ worksheets"/);
  assert.doesNotMatch(html, /Notes A|Notes B|Worksheet/);
  assert.equal([...html.matchAll(/aria-expanded="false"/g)].length, 2);
  assert.doesNotMatch(html, /<ul/);
  assert.match(html, />2<\/span>/);
  assert.match(html, />1<\/span>/);
  for (const match of html.matchAll(/aria-controls="([^"]+)"/g)) assert.doesNotMatch(match[1], /\s/);
});

test('search keeps matched category groups expanded', () => {
  const html = renderToStaticMarkup(createElement(GroupedList, { resources: [file('Proof notes')], query: 'proof', renderRow }));
  assert.match(html, /aria-expanded="true"/);
  assert.match(html, /disabled=""/);
  assert.match(html, /Proof notes/);
});

test('removed files stay collapsed normally and are revealed only in their own matching search results', () => {
  const removed = [{ ...file('Old worksheet'), deleted: true }];
  const closed = renderToStaticMarkup(createElement(RemovedFiles, { removed, query: '' }));
  assert.match(closed, /aria-expanded="false"/);
  assert.doesNotMatch(closed, /Old worksheet/);
  const matching = renderToStaticMarkup(createElement(RemovedFiles, { removed, query: 'worksheet' }));
  assert.match(matching, /aria-expanded="true"/);
  assert.match(matching, /Old worksheet/);
  assert.match(matching, /1 of 1 match/);
  const nonmatching = renderToStaticMarkup(createElement(RemovedFiles, { removed, query: 'not-found' }));
  assert.doesNotMatch(nonmatching, /Old worksheet/);
  assert.match(nonmatching, /0 of 1 match/);
});

const live: CourseFileVersion = {
  id: 'live', resourceId: 'file', number: 1, title: 'Published PDF', description: '', name: 'source.pdf',
  contentType: 'application/pdf', size: 100, builtin: false, status: 'published', revision: 5, pageCount: 1,
  formattedPages: 1, failedPages: 0, publishedAt: '2026-11-17T12:00:00Z', reviewedAt: '2026-11-17T11:00:00Z',
  error: null, viewHref: '/materials?file=live', contentUrl: '/api/course-files/versions/live/content',
  downloadUrl: '/api/course-files/versions/live/download', createdAt: '2026-11-17T10:00:00Z',
};
const row = (versions: CourseFileVersion[], editingId: string | null = null) => renderToStaticMarkup(createElement(Router, { ssrPath: '/files', children: createElement(ResourceRow, {
  r: { ...file('file'), activeVersionId: 'live', versions }, storage: false, progress: {}, editingId,
  onEdit: () => undefined, onUpload: () => undefined, onRename: () => undefined, onDelete: () => undefined,
  onIndex: () => undefined, onReview: () => undefined, onPublish: () => undefined,
}) }));

test('published uploaded PDFs offer content editing independently of new-upload storage', () => {
  const html = row([live]);
  assert.match(html, /button-edit-content-file/);
  assert.match(html, /Edit content/);
  assert.doesNotMatch(html, /disabled=""[^>]*data-testid="button-edit-content-file"/);
  assert.doesNotMatch(row([{ ...live, builtin: true }]), /button-edit-content-file/);
  assert.doesNotMatch(row([{ ...live, contentType: 'video\/mp4' }]), /button-edit-content-file/);
});

test('editing drafts have visible continuation and review controls, and opening prevents duplicate clicks', () => {
  const draft: CourseFileVersion = { ...live, id: 'draft', number: 2, status: 'needs_review', publishedAt: null, reviewedAt: null, editSourceVersionId: live.id };
  const html = row([draft, live]);
  assert.match(html, /Continue editing/);
  assert.match(html, /Editing draft · not live/);
  assert.doesNotMatch(html, /button-review-draft/); // one continuation control, not a duplicate review action
  const busy = row([live], live.id);
  assert.match(busy, /disabled=""[^>]*data-testid="button-edit-content-file"/);
  assert.match(busy, /Opening draft/);
});

test('secondary resource actions are behind a labelled More menu', () => {
  const html = row([live]);
  assert.match(html, /More actions for file/);
  assert.match(html, /button-more-file/);
  assert.doesNotMatch(html, /button-delete-file|button-replace-file|button-rename-file/);
});

test('the latest unfinished version drives the next step without losing historical activity', () => {
  const old = { ...live, id: 'older-draft', number: 2, status: 'needs_review' as const, publishedAt: null };
  const next = { ...old, id: 'latest', number: 3, status: 'ready' as const };
  const resource = { ...file('file'), activeVersionId: live.id, versions: [old, live, next] };
  assert.equal(workingVersion(resource)?.id, next.id);
  const html = row([old, live, next]);
  assert.match(html, /button-publish-latest/);
  assert.match(html, /Publish file/);
  assert.doesNotMatch(html, /row-version-older-draft/);
  assert.match(html, /Edit content/); // live editing is never hidden behind the menu
  assert.equal(workingVersion({ ...resource, versions: [live, { ...old, status: 'archived' }] }), undefined);
});

test('preparation and review actions reflect the real file state', () => {
  const pending = { ...live, id: 'pending', number: 2, publishedAt: null };
  assert.match(row([live, { ...pending, status: 'uploaded', formattedPages: 0 }]), /Prepare reading view/);
  assert.match(row([live, { ...pending, status: 'failed' }]), /Resume preparation/);
  assert.match(row([live, { ...pending, status: 'pending_upload' }]), /Upload again/);
  assert.match(row([live, { ...pending, status: 'needs_review' }]), /Review index/);
});

test('folded categories retain progress notices without revealing file rows', () => {
  const resource = { ...file('Unreviewed PDF'), versions: [{ ...live, status: 'needs_review' as const, publishedAt: null }] };
  const html = renderToStaticMarkup(createElement(GroupedList, { resources: [resource], query: '', renderRow }));
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /1 in progress/);
  assert.doesNotMatch(html, /Unreviewed PDF/);
});
