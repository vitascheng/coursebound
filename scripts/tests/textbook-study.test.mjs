import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import katex from '../../artifacts/coursebound/node_modules/katex/dist/katex.mjs';
import { textbookUnits, textbookProblems, textbookProblemUnits, textbookLocationForSource, problemById, problemDependenciesFor } from '../../lib/course-content/src/textbook-study.ts';
import { textbookReadingForSource } from '../../lib/course-content/src/textbook-reading.ts';
import { buildProblemContext, unavailableProblemGuidance } from '../../artifacts/api-server/src/lib/problem-guidance.ts';

const pages = JSON.parse(readFileSync(new URL('../../lib/course-content/src/textbook.json', import.meta.url), 'utf8'));
// Independent of ignored batch-job state, so a fresh checkout can run this.
const expectedCounts = { '0':53, '1':68, '2':81, '3':83, '4':51, '5':53, '6':27, '7':76, '8':61, '9':76, '10':73, '11':30, '12':18, A:3, B:17 };

test('textbook units preserve all existing sources exactly once in the actual section hierarchy', () => {
  assert.deepEqual(textbookUnits.map(u => u.number), ['1','2','3','4','5','6','7','8','9','10','11','12','A']);
  const sourceIds = textbookUnits.flatMap(u => u.sections.flatMap(s => s.sourceIds));
  assert.equal(new Set(sourceIds).size, pages.length);
  assert.deepEqual([...sourceIds].sort(), pages.map(p => p.id).sort());
  for (const page of pages) {
    const loc = textbookLocationForSource(page.id);
    assert.ok(loc, page.id);
    assert.ok(loc.section.sourceIds.includes(page.id));
    if (loc.section.id.includes('.intro')) continue;
    assert.ok(page.section.startsWith(`${loc.section.id} `), page.id);
  }
  assert.equal(textbookLocationForSource('not-a-source'), undefined);
});

test('chapter 5 preserves the real two sections, without treating numbered definitions as subsections', () => {
  const unit = textbookUnits.find(u => u.id === 'unit-5');
  assert.deepEqual(unit.sections.map(s => s.id), ['5.intro', '5.1', '5.2']);
  assert.deepEqual(unit.sections.map(s => s.sourceIds.length), [1, 9, 12]);
  assert.equal(textbookLocationForSource('tb-p196').section.id, '5.1');
  assert.equal(textbookLocationForSource('tb-p197').section.id, '5.2');
  assert.match(textbookReadingForSource('tb-p193').title, /Symmetric/);
  assert.match(textbookReadingForSource('tb-p194').title, /Antisymmetric/);
  assert.match(textbookReadingForSource('tb-p195').title, /Transitive/);
  assert.match(textbookReadingForSource('tb-p197').title, /Equivalence relation/);
  assert.equal(new Set(unit.sections.find(s => s.id === '5.1').sourceIds.map(id => textbookReadingForSource(id).title)).size, 9);
});

test('all textbook reading titles and previews describe content, not repeated PDF running headers', () => {
  const formatted = JSON.parse(readFileSync(new URL('../../lib/course-content/src/formatted.json', import.meta.url), 'utf8'));
  const bodyOnly = text => text.replace(/^#{1,6}\s+.*$/gm, '').replace(/\s+/g, ' ').trim();
  for (const page of pages) {
    const reading = textbookReadingForSource(page.id);
    assert.ok(reading?.title && reading.preview, page.id);
    assert.doesNotMatch(reading.title, /^(?:Section|Chapter|Appendix)\s+[0-9AB]+(?:\.\d+)?(?:\s|[.:])/i, page.id);
    assert.doesNotMatch(reading.preview, /^(?:Section|Chapter|Appendix)\s+[0-9AB]+(?:\.\d+)?(?:\s|[.:])/i, page.id);
    // Removing redundant headings must not rewrite any paragraph or formula.
    assert.equal(bodyOnly(reading.markdown), bodyOnly(formatted[page.id].markdown), page.id);
    for (const match of reading.title.matchAll(/\$\$([\s\S]*?)\$\$|\$([^$\n]+)\$/g)) {
      assert.doesNotThrow(() => katex.renderToString(match[1] ?? match[2], { throwOnError: true, strict: false }), page.id);
    }
  }
  assert.equal(textbookReadingForSource('not-a-source'), undefined);
});

test('every extracted exercise is present once, not mixed with definitions or references', () => {
  assert.equal(textbookProblems.length, 770);
  assert.equal(new Set(textbookProblems.map(p => p.id)).size, 770);
  for (const [number, count] of Object.entries(expectedCounts)) {
    assert.equal(textbookProblems.filter(p => p.unitId === `unit-${number}`).length, count, number);
  }
  assert.equal(problemById('tb-ex-0-E-5'), undefined); // definition, not an exercise
  for (const problem of textbookProblems) {
    assert.equal(problemById(problem.id), problem);
    assert.ok(textbookProblemUnits.some(u => u.id === problem.unitId));
    assert.equal(problem.unitId, `unit-${problem.number.split('.')[0]}`);
    assert.ok(problem.body.length >= 10 && problem.title.length > 0);
    assert.ok(problem.rawText.includes(problem.number), problem.id);
    assert.ok(problem.sourcePages.length > 0);
    assert.ok(problem.sourcePages.every(n => n >= 15 && n < 533));
    assert.ok(problem.answerPages.every(n => n >= 534 && n < 555));
  }
});

test('reference answers distinguish published, AI-generated, and unresolved exercises', () => {
  assert.equal(textbookProblems.filter(p => p.solutionKind === 'published').length, 17);
  assert.equal(textbookProblems.filter(p => p.hint).length, 96);
  for (const problem of textbookProblems) {
    assert.ok(['published', 'ai', 'unavailable'].includes(problem.solutionKind));
    if (problem.solutionKind === 'published' || problem.hint) assert.ok(problem.answerPages.length > 0, problem.id);
    if (problem.solutionKind !== 'unavailable') assert.ok(problem.solution?.length > 15, problem.id);
    if (problem.solution?.trim()) assert.ok(!problem.body.includes(problem.solution.trim()), `Answer in prompt: ${problem.id}`);
  }
});

test('problem tutoring uses server-owned context and keeps hidden references out of the request', () => {
  const p = textbookProblems.find(p => p.solutionKind === 'ai' && p.solution);
  assert.ok(p);
  const hidden = buildProblemContext(p.id, false);
  assert.equal(hidden.question, p.body);
  assert.equal(hidden.referenceSolution, null);
  assert.equal(hidden.referenceKind, null);
  const shown = buildProblemContext(p.id, true);
  assert.equal(shown.referenceSolution, p.solution);
  assert.equal(shown.referenceKind, p.solutionKind);
  assert.ok(shown.sourceIds.includes(`tb-p${p.sourcePages[0]}`));
  assert.equal(buildProblemContext('fake-problem', true), undefined);
  const referencing = problemById('tb-ex-3-1-3');
  assert.deepEqual(problemDependenciesFor(referencing).map(p => p.number), ['1.2.31']);
  const referenced = buildProblemContext(referencing.id, false);
  assert.equal(referenced.referencedExercises[0].number, '1.2.31');
  assert.ok(referenced.referencedExercises[0].question.includes('exactly one'));
  assert.equal(referenced.referenceSolution, null);
  const fallback = unavailableProblemGuidance();
  assert.equal(fallback.mode, 'fallback');
  assert.equal(fallback.safeFailure, true);
  assert.deepEqual(fallback.tags, []);
  assert.match(fallback.content, /has not been answered by AI/);
  assert.doesNotMatch(fallback.content, /sum through k|base case/);
});

test('all exercise mathematics renders and JSON has no unintended control characters', () => {
  let count = 0;
  const failures = [];
  for (const p of textbookProblems) {
    for (const text of [p.title, p.body, p.solution ?? '', p.hint ?? '', ...p.checks]) {
      assert.doesNotMatch(text, /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/, p.id);
      for (const match of text.matchAll(/(?<!\\)\$\$([\s\S]*?)(?<!\\)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g)) {
        const latex = match[1] ?? match[2];
        try { katex.renderToString(latex, { displayMode: match[1] !== undefined, throwOnError: true, strict: false }); }
        catch (error) { failures.push(`${p.number}: ${latex} → ${error.message}`); }
        count++;
      }
    }
  }
  assert.deepEqual(failures, []);
  assert.ok(count > 1000);
});
