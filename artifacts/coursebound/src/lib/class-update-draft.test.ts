import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rebaseUpdateDraft } from './class-update-draft';

const requested = { body: 'My draft', baseBody: 'Old published', baseVersion: 1 };
const latest = { body: 'New published', version: 2 };
test('keeping a draft while reloading retains edits made during the request', () => {
  const current = { ...requested, body: 'My newer typing' };
  assert.deepEqual(rebaseUpdateDraft(current, requested, latest, false), { body: current.body, baseBody: latest.body, baseVersion: 2 });
});
test('discard confirmation cannot erase typing that happened after the request began', () => {
  assert.equal(rebaseUpdateDraft({ ...requested, body: 'New typing' }, requested, latest, true), null);
});
test('an unchanged draft can explicitly load the latest version, including a cleared announcement', () => {
  assert.deepEqual(rebaseUpdateDraft(requested, requested, { body: '', version: 3 }, true), { body: '', baseBody: '', baseVersion: 3 });
});
