import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import type { CourseFileResource, HandoutDocument, HandoutNode } from '@workspace/api-client-react';
import { moveNode, placeHandoutFile, shiftNode, removeNode, subtreeIds } from '../../artifacts/coursebound/src/lib/handout-tree';

const nodes: HandoutNode[] = [
  { id: 's1', parentId: null, type: 'section', title: 'Sets', body: '' },
  { id: 'c1', parentId: 's1', type: 'chapter', title: 'Definitions', body: '' },
  { id: 'a', parentId: 'c1', type: 'text', title: 'Read', body: 'Original text.' },
  { id: 'b', parentId: 'c1', type: 'chatbot', title: 'Discuss', body: 'One reasoning question.' },
  { id: 's2', parentId: null, type: 'section', title: 'Proofs', body: '' },
];

test('dragging chapters moves their complete subtree without rewriting content or IDs', () => {
  const moved = moveNode(nodes, 'c1', 's2', null)!;
  assert.equal(moved.find(n => n.id === 'c1')?.parentId, 's2');
  assert.deepEqual([...subtreeIds(moved, 'c1')], ['c1', 'a', 'b']);
  assert.deepEqual(moved.find(n => n.id === 'a'), nodes[2]);
  assert.equal(nodes[1].parentId, 's1');
});

test('accessible up/down controls preserve sibling order and reject invalid or cyclic moves', () => {
  const shifted = shiftNode(nodes, 'a', 1)!;
  assert.deepEqual(shifted.filter(n => n.parentId === 'c1').map(n => n.id), ['b', 'a']);
  assert.equal(shiftNode(nodes, 'a', -1), null);
  assert.equal(moveNode(nodes, 's1', 'c1', null), null);
  assert.equal(moveNode(nodes, 'c1', 'c1', null), null);
  assert.equal(moveNode(nodes, 'a', null, null), null);
});

test('removing a container removes only its layout subtree and preserves other sections', () => {
  const remaining = removeNode(nodes, 'c1');
  assert.deepEqual(remaining.map(n => n.id), ['s1', 's2']);
  assert.equal(nodes.length, 5);
});

test('Handout replaced obsolete location controls and leaves the old library closed by default', () => {
  const base = new URL('../../artifacts/coursebound/src/', import.meta.url);
  const files = readFileSync(new URL('components/instructor-files.tsx', base), 'utf8');
  const materials = readFileSync(new URL('pages/materials.tsx', base), 'utf8');
  assert.doesNotMatch(files, /Student-side locations|Home, upper right|Publish layout to the class/);
  assert.match(materials, /Browse all published resources/);
  assert.match(materials, /HandoutPage/);
  assert.doesNotMatch(materials, /<details[^>]+\bopen\b/);
});

test('Handout editing stays inline and keeps its local draft mounted during student preview', () => {
  const base = new URL('../../artifacts/coursebound/src/components/', import.meta.url);
  const page = readFileSync(new URL('handout/handout-page.tsx', base), 'utf8');
  const editor = readFileSync(new URL('handout/handout-editor.tsx', base), 'utf8');
  assert.doesNotMatch(page, /createPortal|document\.body|\.inert|role="dialog"|fixed inset-0/);
  assert.match(page, /useState\(startInEdit\)/);
  assert.match(page, /const editing = instructor && wantEdit/);
  assert.match(page, /data-testid="panel-handout-editor" className=\{cn\(!editing && 'hidden'\)\}/);
  assert.match(page, /\{!editing && <PublishedHandout actor=\{actor\} \/>/);
  assert.match(page, /button-open-handout-editor/);
  assert.match(page, /button-handout-mode-student/);
  assert.match(editor, /style=\{\{ top: toolbarTop \}\} className="sticky/);
  assert.match(editor, /button-preview-handout/);
  assert.match(editor, /button-save-handout/);
  assert.match(editor, /button-publish-handout/);
});

test('restoring inline Handout editing leaves Files review and content editing fullscreen', () => {
  const review = readFileSync(new URL('../../artifacts/coursebound/src/components/instructor-file-review.tsx', import.meta.url), 'utf8');
  assert.match(review, /<DialogContent fullscreen/);
  assert.match(review, /editSourceVersionId \? 'Edit content' : 'Review index'/);
});

const publishedFile = {
  id: 'resource', title: 'Published reading', activeVersionId: 'live', deleted: false,
  versions: [{ id: 'live', status: 'published' }],
} as CourseFileResource;
const handout: HandoutDocument = { title: 'Course', description: 'Unchanged', nodes };

test('Files handoff adds a published reference to the local draft without changing existing nodes', () => {
  const placed = placeHandoutFile(handout, publishedFile, 'c1')!;
  assert.equal(placed.nodes.length, nodes.length + 1);
  assert.deepEqual(placed.nodes.slice(0, nodes.length), nodes);
  assert.equal(placed.nodes.at(-1)?.parentId, 'c1');
  assert.equal(placed.nodes.at(-1)?.resourceId, publishedFile.id);
  assert.equal(placed.nodes.at(-1)?.type, 'file');
  assert.equal(handout.nodes, nodes);
  assert.equal(handout.nodes.length, 5);
});

test('Files handoff can create a section but rejects invalid placement, unavailable files and the node limit', () => {
  const placed = placeHandoutFile(handout, publishedFile, null)!;
  const [section, link] = placed.nodes.slice(-2);
  assert.equal(section.type, 'section');
  assert.equal(section.parentId, null);
  assert.equal(link.parentId, section.id);
  assert.equal(placeHandoutFile(handout, publishedFile, 'a'), null);
  assert.equal(placeHandoutFile(handout, publishedFile, 'missing'), null);
  assert.equal(placeHandoutFile(handout, { ...publishedFile, deleted: true }, null), null);
  assert.equal(placeHandoutFile(handout, { ...publishedFile, activeVersionId: null }, null), null);
  const almostFull = { ...handout, nodes: Array.from({ length: 299 }, (_, i) => ({ ...nodes[0], id: String(i) })) };
  assert.equal(placeHandoutFile(almostFull, publishedFile, null), null);
  assert.equal(placeHandoutFile(almostFull, publishedFile, '0')?.nodes.length, 300);
});
