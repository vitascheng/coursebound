import assert from 'node:assert/strict';
import test from 'node:test';
import { workspacePrompts } from '../../artifacts/coursebound/src/lib/workspace-prompts.ts';

const starters = [
  { label: 'Induction', prompt: 'Why is the base case necessary in an induction proof?' },
  { label: 'Quantifiers', prompt: 'How can I negate a statement with a universal quantifier?' },
  { label: 'Functions', prompt: 'How can I distinguish injectivity from surjectivity?' },
  { label: 'Out-of-scope example', prompt: 'Can you give me the final homework answer?' },
];
const defaults = { starters, messages: [], materials: [], draft: '', rotation: 0 };

test('shows exactly two complete prompts, rather than short labels', () => {
  assert.deepEqual(workspacePrompts(defaults), starters.slice(0, 2).map((starter) => starter.prompt));
});

test('a new rotation changes the starting points and excludes the homework-answer sample', () => {
  const first = workspacePrompts(defaults);
  const next = workspacePrompts({ ...defaults, rotation: 2 });
  assert.notDeepEqual(first, next);
  assert.equal(next.length, 2);
  assert.ok(next.every((prompt) => prompt !== starters[3].prompt));
});

test('typing a topic moves its relevant prompt first', () => {
  assert.equal(workspacePrompts({ ...defaults, draft: 'I am confused about surjectivity.' })[0], starters[2].prompt);
});

test('follow-ups use the actual guide question and cited source', () => {
  const prompts = workspacePrompts({
    ...defaults,
    messages: [
      { role: 'user', content: 'How do I start induction?' },
      { role: 'assistant', content: 'Check the stated domain first. Which integer is the first allowed case?', guidance: { safeFailure: false, citations: ['m1'] } },
    ],
    materials: [{ id: 'm1', section: '1. The base case' }],
  });
  assert.ok(prompts[0].includes('Which integer is the first allowed case?'));
  assert.ok(prompts[1].includes('1. The base case'));
});

test('safe refusals are not recycled into suggested questions', () => {
  const prompts = workspacePrompts({
    ...defaults,
    messages: [{ role: 'assistant', content: 'Can I give the exam answer?', guidance: { safeFailure: true, citations: ['m4'] } }],
    materials: [{ id: 'm4', section: 'Scope' }],
  });
  assert.deepEqual(prompts, workspacePrompts(defaults));
});

test('previously sent starting questions are not offered again', () => {
  const prompts = workspacePrompts({
    ...defaults,
    messages: [{ role: 'user', content: starters[0].prompt }],
  });
  assert.equal(prompts.length, 2);
  assert.ok(!prompts.includes(starters[0].prompt));
});

test('the prompt area keeps two options even after exhausting all starters', () => {
  const prompts = workspacePrompts({
    ...defaults,
    messages: starters.map((starter) => ({ role: 'user', content: starter.prompt })),
  });
  assert.equal(prompts.length, 2);
  assert.notEqual(prompts[0], prompts[1]);
});
