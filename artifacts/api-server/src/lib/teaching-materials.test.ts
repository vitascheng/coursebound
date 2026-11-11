import assert from 'node:assert/strict';
import test from 'node:test';
import { CreateRecitationBody, CreateQuizBody } from '@workspace/api-zod';
import { allocateMinutes, assertTeachingMath, validateQuizOriginality } from './teaching-materials';
import { teachingProblems, teachingSources } from './teaching-context';

test('recitation duration allocation is positive and exactly matches all supported custom lengths', () => {
  for (let duration = 10; duration <= 180; duration++) {
    const values = allocateMinutes([4, 7, 12, 9, 3, 5], duration);
    assert.equal(values.reduce((sum, value) => sum + value, 0), duration);
    assert.ok(values.every(value => Number.isInteger(value) && value > 0));
  }
  assert.deepEqual(allocateMinutes([10, 15, 15, 10], 50), [10, 15, 15, 10]);
});

test('request contracts enforce duration boundaries and one or two quiz questions', () => {
  const plan = { topic: 'Mathematical induction', durationMinutes: 50, scope: 'demo', period: 'all_time' };
  assert.equal(CreateRecitationBody.safeParse(plan).success, true);
  for (const durationMinutes of [0, 9, 181, 50.5]) assert.equal(CreateRecitationBody.safeParse({ ...plan, durationMinutes }).success, false);
  for (const questionCount of [1, 2]) assert.equal(CreateQuizBody.safeParse({ topic: 'Injectivity', questionCount }).success, true);
  assert.equal(CreateQuizBody.safeParse({ topic: 'Injectivity', questionCount: 3 }).success, false);
});

test('problem inspiration exposes only statements, never answer-bank or solution fields', () => {
  for (const topic of ['injectivity and surjectivity', 'mathematical induction', 'modular arithmetic']) {
    const problems = teachingProblems(topic);
    assert.ok(problems.length > 0, topic);
    for (const problem of problems) {
      assert.deepEqual(Object.keys(problem).sort(), ['id', 'number', 'section', 'statement', 'title']);
      assert.ok(problem.id.startsWith('tb-ex-'));
    }
  }
  assert.deepEqual(teachingProblems('zzzxqvu'), []);
  assert.ok(teachingSources('modular inverse').length > 0);
});

test('strict math rejects invalid LaTeX and quiz guards reject source copies or answer keys', () => {
  assert.doesNotThrow(() => assertTeachingMath(String.raw`For $n\in\mathbb{N}$, compare $\frac{n(n+1)}{2}$ with $\sum_{k=1}^{n}k$.`));
  assert.throws(() => assertTeachingMath(String.raw`$\notARealCommand{x}$`));
  assert.throws(() => assertTeachingMath('An unclosed expression $x+1'), /Unclosed/);
  const source = 'Let f be a function from the integers to the integers defined by f of n equals five n plus three. Prove that f is injective, and determine with justification whether it is surjective onto the stated codomain.';
  assert.throws(() => validateQuizOriginality(source, [source]), /copied/);
  assert.doesNotThrow(() => validateQuizOriginality(source.replace('five', 'seven').replace('three', 'eleven'), [source]));
  assert.throws(() => validateQuizOriginality(`${source.replace('five', 'seven')} Correct answer: yes.`, []), /answers/);
});
