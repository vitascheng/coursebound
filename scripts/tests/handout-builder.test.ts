import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import type { HandoutNode } from '@workspace/api-client-react';
import { moveNode, shiftNode, removeNode, subtreeIds } from '../../artifacts/coursebound/src/lib/handout-tree';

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
