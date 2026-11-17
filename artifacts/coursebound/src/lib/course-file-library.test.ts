import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileCategoryKey, filterCourseFiles, groupCourseFiles, type FileLibraryResource } from './course-file-library';
import { resourceCategory } from './course-file-labels';

const file = (id: string, values: Partial<FileLibraryResource> = {}): FileLibraryResource => ({
  id, title: id, description: '', kind: 'attachment', category: 'Lecture notes', versions: [], ...values,
});
const files = [
  file('notes-10', { title: 'Lecture 10', description: 'Induction and recurrence', versions: [{ name: 'week_10_proofs.pdf' }] }),
  file('notes-2', { title: 'Lecture 2', description: 'Sets and logic', category: ' lecture   NOTES ' }),
  file('reading', { title: 'Café reading', category: 'Readings', versions: [{ name: 'new.pdf', number: 2 }, { name: 'old_edition_2024.pdf', title: 'Original edition', description: 'Historic set theory', number: 1 }] }),
  file('slides', { title: 'Course slides', kind: 'slides', category: null }),
  file('custom', { title: '作业第二周', description: '归纳法证明', category: '课堂作业' }),
];
const ids = (rows: readonly FileLibraryResource[]) => rows.map((row) => row.id);

test('empty search returns all supplied files in natural title order without modifying its input', () => {
  const before = structuredClone(files);
  assert.deepEqual(ids(filterCourseFiles(files, ' \n ')), ['reading', 'slides', 'notes-2', 'notes-10', 'custom']);
  assert.deepEqual(files, before);
  assert.notEqual(filterCourseFiles(files, ''), files);
});

test('keywords match titles, descriptions, categories, filenames and historical version metadata', () => {
  for (const query of ['LECTURE 10', 'recurrence', 'proofs.pdf', 'notes INDUCTION', 'WEEK_10 lecture']) {
    assert.deepEqual(ids(filterCourseFiles(files, query)), ['notes-10'], query);
  }
  for (const query of ['2024', 'historic', 'original edition', 'v2', 'V1']) {
    assert.deepEqual(ids(filterCourseFiles(files, query)), ['reading'], query);
  }
  assert.deepEqual(ids(filterCourseFiles(files, 'lecture slides')), ['slides']);
});

test('search supports Unicode, accents, full-width characters, repeated spaces and literal punctuation', () => {
  assert.deepEqual(ids(filterCourseFiles(files, 'cafe')), ['reading']);
  assert.deepEqual(ids(filterCourseFiles(files, 'ＬＥＣＴＵＲＥ \n １０')), ['notes-10']);
  assert.deepEqual(ids(filterCourseFiles(files, '归纳法 第二周')), ['custom']);
  assert.deepEqual(filterCourseFiles(files, '[.*'), []);
});

test('all words must match within a single resource and clearing search recovers the full list', () => {
  assert.deepEqual(filterCourseFiles(files, 'logic recurrence'), []);
  assert.deepEqual(filterCourseFiles(files, 'no-such-file'), []);
  assert.equal(filterCourseFiles(files, '').length, files.length);
  assert.deepEqual(filterCourseFiles([], 'test'), []);
});

test('category selection combines with keyword search and has a stable case/whitespace key', () => {
  const key = fileCategoryKey(files[1]);
  assert.equal(key, 'lecture notes');
  assert.equal(fileCategoryKey(files[0]), key);
  assert.deepEqual(ids(filterCourseFiles(files, '', key)), ['notes-2', 'notes-10']);
  assert.deepEqual(ids(filterCourseFiles(files, 'recurrence', key)), ['notes-10']);
  assert.deepEqual(filterCourseFiles(files, 'cafe', key), []);
  assert.equal(filterCourseFiles(files, '', '').length, files.length);
});

test('groups retain teacher categories, merge casing/spacing variants and sort files naturally', () => {
  const before = structuredClone(files);
  const groups = groupCourseFiles(files);
  assert.equal(groups.length, 4);
  assert.deepEqual(ids(groups.find((group) => group.key === 'lecture notes')!.resources), ['notes-2', 'notes-10']);
  assert.equal(groups.find((group) => group.key === 'lecture slides')!.label, 'Lecture slides');
  assert.equal(groups.find((group) => group.key === '课堂作业')!.label, '课堂作业');
  assert.deepEqual(files, before);
  assert.deepEqual(groupCourseFiles([]), []);
});

test('legacy labels still work and custom categories never change the underlying textbook role', () => {
  assert.equal(resourceCategory({ kind: 'Supplementary PDF' }), 'Supplementary PDF');
  assert.equal(resourceCategory({ kind: 'slides', category: '  ' }), 'Lecture slides');
  const book = file('book', { kind: 'textbook', category: 'Core reading' });
  assert.equal(groupCourseFiles([book])[0].label, 'Core reading');
  assert.equal(book.kind, 'textbook');
});

test('the caller can search removed files separately, and published status never excludes drafts', () => {
  const active = [file('current')];
  const removed = [file('removed')];
  assert.deepEqual(filterCourseFiles(active, 'removed'), []);
  assert.deepEqual(ids(filterCourseFiles(removed, 'removed')), ['removed']);
  assert.deepEqual(ids(filterCourseFiles([file('no-version-yet')], 'no-version')), ['no-version-yet']);
});
