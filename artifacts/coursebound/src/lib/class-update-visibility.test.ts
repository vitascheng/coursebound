import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClassUpdateSeenStore, shouldAutoExpandClassUpdate } from './class-update-visibility';

function fixture() {
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
  return { data, storage, store: createClassUpdateSeenStore(() => storage) };
}

test('an unseen publication opens once and the same version stays collapsed after remount or reload', () => {
  const { storage, store } = fixture();
  assert.equal(shouldAutoExpandClassUpdate(1, store.read('student-a')), true);
  store.mark('student-a', 1);
  assert.equal(shouldAutoExpandClassUpdate(1, store.read('student-a')), false);
  const reloaded = createClassUpdateSeenStore(() => storage);
  assert.equal(shouldAutoExpandClassUpdate(1, reloaded.read('student-a')), false);
});

test('a newer publication opens again without repeated polling reopening the same update', () => {
  const { store } = fixture();
  store.mark('student-a', 4);
  assert.equal(shouldAutoExpandClassUpdate(4, store.read('student-a')), false);
  assert.equal(shouldAutoExpandClassUpdate(5, store.read('student-a')), true);
  store.mark('student-a', 5);
  assert.equal(shouldAutoExpandClassUpdate(5, store.read('student-a')), false);
});

test('seen state is isolated between accounts and stores no announcement content', () => {
  const { data, store } = fixture();
  store.mark('student-a', 7);
  assert.equal(shouldAutoExpandClassUpdate(7, store.read('student-b')), true);
  assert.equal(store.read('student-a'), 7);
  assert.deepEqual([...data.values()], ['7']);
});

test('older responses and other tabs cannot lower the latest seen version', () => {
  const { storage, store } = fixture();
  store.mark('student-a', 8);
  store.mark('student-a', 6);
  assert.equal(store.read('student-a'), 8);
  const anotherTab = createClassUpdateSeenStore(() => storage);
  anotherTab.mark('student-a', 9);
  assert.equal(store.read('student-a'), 9);
  assert.equal(shouldAutoExpandClassUpdate(8, store.read('student-a')), false);
});

test('blocked browser storage still remembers seen updates for this session', () => {
  const store = createClassUpdateSeenStore(() => { throw new Error('Storage blocked'); });
  assert.equal(shouldAutoExpandClassUpdate(2, store.read('student-a')), true);
  store.mark('student-a', 2);
  assert.equal(shouldAutoExpandClassUpdate(2, store.read('student-a')), false);
  assert.equal(store.read('student-b'), 0);
});

test('corrupted stored preferences do not hide new updates and invalid versions are rejected', () => {
  for (const raw of ['broken', '-1', 'Infinity', '1.5']) {
    const store = createClassUpdateSeenStore(() => ({ getItem: () => raw, setItem: () => {} }));
    assert.equal(store.read('student-a'), 0);
    assert.equal(shouldAutoExpandClassUpdate(1, store.read('student-a')), true);
  }
  const { store } = fixture();
  assert.equal(shouldAutoExpandClassUpdate(0, store.read('student-a')), false);
  assert.equal(shouldAutoExpandClassUpdate(NaN, store.read('student-a')), false);
  assert.throws(() => store.mark('student-a', -1), RangeError);
});
