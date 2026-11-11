import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { loadContribution } from '../../artifacts/coursebound/src/lib/app-state.tsx';

const ONLINE = 'coursebound-server-consent';
const SIMULATED = 'coursebound-simulated-consent';
const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
let values;
beforeEach(() => {
  values = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => values.get(key) ?? null,
  } });
});
afterEach(() => {
  if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
  else delete globalThis.localStorage;
});

test('a new online browser enables concept sharing but has no tags to send', () => {
  assert.deepEqual(loadContribution(ONLINE, true), { enabled: true, tags: [] });
});

test('an explicit opt-out survives reloads instead of being replaced by the new default', () => {
  values.set(ONLINE, JSON.stringify({ enabled: false, tags: [] }));
  for (let reload = 0; reload < 3; reload++) {
    assert.deepEqual(loadContribution(ONLINE, true), { enabled: false, tags: [] });
  }
});

test('saved enabled preferences retain successfully shared tags and discard invalid tag types', () => {
  values.set(ONLINE, JSON.stringify({ enabled: true, tags: ['base-case', 17, null, 'proof-structure'] }));
  assert.deepEqual(loadContribution(ONLINE, true), { enabled: true, tags: ['base-case', 'proof-structure'] });
});

test('offline simulation remains off by default and independent of online sharing', () => {
  assert.deepEqual(loadContribution(SIMULATED), { enabled: false, tags: [] });
  values.set(SIMULATED, JSON.stringify({ enabled: true, tags: ['base-case'] }));
  values.set(ONLINE, JSON.stringify({ enabled: false, tags: [] }));
  assert.equal(loadContribution(SIMULATED).enabled, true);
  assert.equal(loadContribution(ONLINE, true).enabled, false);
});

test('malformed or unavailable saved settings never silently enable sharing', () => {
  for (const invalid of ['{broken', 'null', '{}', '""', '{"enabled":false,"tags":null}', '{"enabled":"true","tags":[]}']) {
    values.set(ONLINE, invalid);
    const result = loadContribution(ONLINE, true);
    assert.equal(result.enabled, false);
    assert.deepEqual(result.tags, []);
    assert.ok(result.message);
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem() { throw new Error('Storage blocked'); },
  } });
  assert.equal(loadContribution(ONLINE, true).enabled, false);
});
