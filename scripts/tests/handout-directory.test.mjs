import assert from 'node:assert/strict';
import test from 'node:test';
import { builtInMaterialCatalogue } from '@workspace/course-content';
import { groupHandoutDirectory, additionalSupplementaryFiles, visibleSupplementaryOriginals } from '../../artifacts/coursebound/src/lib/handout-directory.ts';

const material = (id, kind, overrides = {}) => ({
  id, kind, title: id, description: '', href: `/materials?file=${id}`, builtin: false, location: 'handout', ...overrides,
});
const originals = builtInMaterialCatalogue().map(item => ({ ...item, builtin: true, location: 'handout' }));

test('the published originals have one supplementary collection, not one home card per file', () => {
  const { entries, supplementary } = groupHandoutDirectory(originals);
  assert.deepEqual(entries.map(entry => entry.type === 'resource' ? entry.resource.id : 'supplementary'), ['textbook', 'slides', 'supplementary']);
  assert.equal(entries.filter(entry => entry.type === 'supplementary').length, 1);
  assert.equal(supplementary.length, originals.length - 2);
  assert.deepEqual(additionalSupplementaryFiles(supplementary, new Set()), []);
});

test('uploads and replacement files remain reachable inside the same collection', () => {
  const exam = material('uploaded-exam', 'PDF handout', { versionLabel: 'Version 2', title: 'Mock exam' });
  const replacement = material('m1', 'Supplementary note', { builtin: true, href: '/materials?file=current-note-v3', versionLabel: 'Version 3' });
  const video = material('uploaded-video', 'Video');
  const { entries, supplementary } = groupHandoutDirectory([originals[0], replacement, exam, video, originals[1]]);
  assert.equal(entries.filter(entry => entry.type === 'supplementary').length, 1);
  const files = additionalSupplementaryFiles(supplementary, new Set(['m1']));
  assert.deepEqual(files, [replacement, exam, video]);
  assert.equal(files[0].href, '/materials?file=current-note-v3');
  assert.equal(files[1].versionLabel, 'Version 2');
});

test('the collection occupies its first member position without changing member order or teacher placements', () => {
  const files = [material('first', 'Video', { location: 'home' }), material('textbook', 'Textbook'), material('second', 'PDF handout'), material('slides', 'Lecture slides')];
  const before = JSON.stringify(files);
  const { entries, supplementary } = groupHandoutDirectory(files);
  assert.deepEqual(entries.map(entry => entry.type === 'resource' ? entry.resource.id : 'supplementary'), ['supplementary', 'textbook', 'slides']);
  assert.deepEqual(supplementary.map(item => item.id), ['first', 'second']);
  assert.equal(JSON.stringify(files), before);
});

test('hidden or unpublished resources are not restored from the bundled catalogue', () => {
  const live = [material('slides', 'Lecture slides'), material('only-visible-file', 'PDF handout')];
  const { supplementary } = groupHandoutDirectory(live);
  assert.deepEqual(supplementary.map(item => item.id), ['only-visible-file']);
  assert.deepEqual(additionalSupplementaryFiles(supplementary, new Set(['m1', 'm2', 'm3', 'm4'])), supplementary);
});

test('a class textbook selected from an uploaded PDF remains a primary collection', () => {
  const textbook = material('selected-textbook', 'PDF handout');
  const { entries, supplementary } = groupHandoutDirectory([textbook, material('handout', 'PDF handout')], textbook.id);
  assert.deepEqual(entries[0], { type: 'resource', resource: textbook });
  assert.deepEqual(supplementary.map(item => item.id), ['handout']);
});

test('empty and primary-only manifests do not invent an empty supplementary card', () => {
  assert.deepEqual(groupHandoutDirectory([]), { entries: [], supplementary: [] });
  const primary = [material('textbook', 'Textbook'), material('slides', 'Lecture slides')];
  assert.deepEqual(groupHandoutDirectory(primary).entries.map(entry => entry.type), ['resource', 'resource']);
});

test('signed-in topic lists do not resurrect bundled originals missing from the published layout', () => {
  const readings = [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }];
  const published = [material('m1', 'Supplementary note'), material('m3', 'Supplementary note')];
  assert.deepEqual(visibleSupplementaryOriginals(readings, published), [{ id: 'm1' }, { id: 'm3' }]);
  assert.deepEqual(visibleSupplementaryOriginals(readings, published, new Set(['m3'])), [{ id: 'm1' }]);
  assert.deepEqual(visibleSupplementaryOriginals(readings, []), []);
});

test('replaced readings appear only as live instructor files, not as stale original topic entries', () => {
  const replacement = material('m1', 'Supplementary note', { href: '/materials?file=new-version' });
  const hidden = new Set(['m1']);
  assert.deepEqual(visibleSupplementaryOriginals([{ id: 'm1' }], [replacement], hidden), []);
  assert.deepEqual(additionalSupplementaryFiles([replacement], hidden), [replacement]);
});

test('signed-out and offline visitors keep the bundled supplementary collection', () => {
  const readings = [{ id: 'm1' }, { id: 'm2' }];
  assert.deepEqual(visibleSupplementaryOriginals(readings, undefined), readings);
});
