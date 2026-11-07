import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import {
  STUDENT_MATERIALS, DEFAULT_MATERIAL_LAYOUT, parseMaterialLayout,
  applyMaterialLayoutPreview, resetMaterialLayoutPreview, readMaterialLayoutPreview,
} from '../../artifacts/coursebound/src/lib/student-material-layout.ts';

let values;
let events;
const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
beforeEach(() => {
  values = new Map();
  events = 0;
  const target = new EventTarget();
  target.addEventListener('coursebound-material-layout-preview', () => events++);
  Object.defineProperty(globalThis, 'window', { configurable: true, value: target });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  } });
});
afterEach(() => {
  for (const [name, descriptor] of [['localStorage', previousStorage], ['window', previousWindow]]) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

test('the original layout keeps every real resource and the existing homepage notes', () => {
  assert.equal(new Set(DEFAULT_MATERIAL_LAYOUT.map(row => row.id)).size, STUDENT_MATERIALS.length);
  assert.deepEqual(readMaterialLayoutPreview(), { layout: DEFAULT_MATERIAL_LAYOUT, preview: false, error: null });
  assert.deepEqual(DEFAULT_MATERIAL_LAYOUT.filter(row => row.location === 'home').map(row => row.id), ['m1', 'm2', 'm3', 'm4']);
});

test('reordering and moving a shortcut changes the student-readable browser preview, not source files', () => {
  const changed = [...DEFAULT_MATERIAL_LAYOUT].reverse().map(row => ({
    ...row, location: row.id === 'textbook' ? 'home' : row.id === 'm4' ? 'handout' : row.location,
  }));
  applyMaterialLayoutPreview(changed);
  assert.equal(events, 1);
  assert.deepEqual(readMaterialLayoutPreview(), { layout: changed, preview: true, error: null });
  assert.deepEqual(JSON.parse([...values.values()][0]), changed);
  assert.equal(STUDENT_MATERIALS.find(m => m.id === 'textbook').href, '/materials?collection=textbook');
  assert.deepEqual(DEFAULT_MATERIAL_LAYOUT.filter(row => row.location === 'home').map(row => row.id), ['m1', 'm2', 'm3', 'm4']);
  resetMaterialLayoutPreview();
  assert.equal(events, 2);
  assert.equal(readMaterialLayoutPreview().preview, false);
  assert.deepEqual(readMaterialLayoutPreview().layout, DEFAULT_MATERIAL_LAYOUT);
});

test('unknown resources, duplicates, missing resources and invalid locations cannot be saved', () => {
  for (const invalid of [
    null, [], DEFAULT_MATERIAL_LAYOUT.slice(1),
    DEFAULT_MATERIAL_LAYOUT.map((row, i) => i ? row : { id: 'external-file', location: 'home' }),
    DEFAULT_MATERIAL_LAYOUT.map((row, i) => i ? row : { ...row, location: 'published-to-class' }),
    DEFAULT_MATERIAL_LAYOUT.map((row, i) => i === 1 ? DEFAULT_MATERIAL_LAYOUT[0] : row),
  ]) {
    assert.equal(parseMaterialLayout(invalid), null);
    assert.throws(() => applyMaterialLayoutPreview(invalid));
  }
  assert.equal(events, 0);
  const forged = DEFAULT_MATERIAL_LAYOUT.map(row => ({ ...row, href: 'https://untrusted.example' }));
  assert.deepEqual(parseMaterialLayout(forged), DEFAULT_MATERIAL_LAYOUT);
});

test('corrupt or inaccessible browser storage is explicit and never reported as a saved preview', () => {
  applyMaterialLayoutPreview(DEFAULT_MATERIAL_LAYOUT);
  const key = [...values.keys()][0];
  values.set(key, '{broken json');
  assert.equal(readMaterialLayoutPreview().preview, false);
  assert.ok(readMaterialLayoutPreview().error);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem() { throw new Error('Storage blocked'); },
    setItem() { throw new Error('Storage blocked'); },
    removeItem() { throw new Error('Storage blocked'); },
  } });
  const before = events;
  assert.throws(() => applyMaterialLayoutPreview(DEFAULT_MATERIAL_LAYOUT), /Storage blocked/);
  assert.throws(() => resetMaterialLayoutPreview(), /Storage blocked/);
  assert.equal(readMaterialLayoutPreview().preview, false);
  assert.ok(readMaterialLayoutPreview().error);
  assert.equal(events, before);
});
