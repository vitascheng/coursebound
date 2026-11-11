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

test('the original layout keeps all resources but only textbook and slides on the homepage', () => {
  assert.equal(new Set(DEFAULT_MATERIAL_LAYOUT.map(row => row.id)).size, STUDENT_MATERIALS.length);
  assert.deepEqual(readMaterialLayoutPreview(), { layout: DEFAULT_MATERIAL_LAYOUT, preview: false, error: null });
  assert.deepEqual(DEFAULT_MATERIAL_LAYOUT.filter(row => row.location === 'home').map(row => row.id), ['textbook', 'slides']);
  assert.ok(DEFAULT_MATERIAL_LAYOUT.filter(row => row.id !== 'textbook' && row.id !== 'slides').every(row => row.location === 'handout'));
});

test('reordering and moving a shortcut changes the student-readable browser preview, not source files', () => {
  const changed = [...DEFAULT_MATERIAL_LAYOUT].reverse().map(row => ({
    ...row, location: row.id === 'slides' ? 'handout' : row.location,
  }));
  applyMaterialLayoutPreview(changed);
  assert.equal(events, 1);
  assert.deepEqual(readMaterialLayoutPreview(), { layout: changed, preview: true, error: null });
  assert.deepEqual(JSON.parse([...values.values()][0]), changed);
  assert.equal(STUDENT_MATERIALS.find(m => m.id === 'textbook').href, '/materials?collection=textbook');
  assert.deepEqual(DEFAULT_MATERIAL_LAYOUT.filter(row => row.location === 'home').map(row => row.id), ['textbook', 'slides']);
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

test('adding supplementary resources preserves the previous shortcut order and locations', () => {
  const previous = [...DEFAULT_MATERIAL_LAYOUT].filter(row => !row.id.startsWith('supp-')).reverse();
  previous[0] = { ...previous[0], location: 'handout' };
  values.set('coursebound-material-layout-preview-v2', JSON.stringify(previous));
  const result = readMaterialLayoutPreview();
  assert.equal(result.preview, true);
  assert.equal(result.error, null);
  assert.deepEqual(result.layout.slice(0, previous.length), previous);
  const added = result.layout.slice(previous.length);
  assert.equal(added.length, STUDENT_MATERIALS.filter(item => item.id.startsWith('supp-')).length);
  assert.ok(added.every(row => row.location === 'handout'));
});

test('adding the preview video retains already-arranged PDF shortcuts', () => {
  const existing = DEFAULT_MATERIAL_LAYOUT.filter(row => row.id !== 'supp-latex-proofwriting').reverse();
  values.set('coursebound-material-layout-preview-v2', JSON.stringify(existing));
  const result = readMaterialLayoutPreview();
  assert.equal(result.preview, true);
  assert.deepEqual(result.layout.slice(0, existing.length), existing);
  assert.deepEqual(result.layout.at(-1), { id: 'supp-latex-proofwriting', location: 'handout' });
});

test('old browser previews adopt the two homepage shortcuts while retaining resource order', () => {
  const old = [...DEFAULT_MATERIAL_LAYOUT].reverse().map(row => ({
    ...row, location: row.id === 'textbook' || row.id === 'slides' ? 'handout' : 'home',
  }));
  values.set('coursebound-material-layout-preview-v1', JSON.stringify(old));
  const result = readMaterialLayoutPreview();
  assert.equal(result.preview, true);
  assert.equal(result.error, null);
  assert.deepEqual(result.layout.map(row => row.id), old.map(row => row.id));
  assert.deepEqual(result.layout.filter(row => row.location === 'home').map(row => row.id), ['slides', 'textbook']);
  assert.ok(result.layout.filter(row => row.id !== 'textbook' && row.id !== 'slides').every(row => row.location === 'handout'));
  assert.deepEqual(readMaterialLayoutPreview(), result);
  // Explicit later changes still work and take precedence over the older preview.
  const edited = result.layout.map(row => row.id === 'textbook' ? { ...row, location: 'handout' } : row);
  applyMaterialLayoutPreview(edited);
  assert.deepEqual(readMaterialLayoutPreview().layout, edited);
  resetMaterialLayoutPreview();
  assert.equal(values.size, 0);
  assert.deepEqual(readMaterialLayoutPreview(), { layout: DEFAULT_MATERIAL_LAYOUT, preview: false, error: null });
});

test('older previews missing later attachments still move every supplementary item to Handout', () => {
  const old = DEFAULT_MATERIAL_LAYOUT.filter(row => !row.id.startsWith('supp-')).map(row => ({ ...row, location: 'home' }));
  values.set('coursebound-material-layout-preview-v1', JSON.stringify(old));
  const result = readMaterialLayoutPreview();
  assert.equal(result.error, null);
  assert.equal(result.layout.length, STUDENT_MATERIALS.length);
  assert.deepEqual(result.layout.filter(row => row.location === 'home').map(row => row.id), ['textbook', 'slides']);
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
