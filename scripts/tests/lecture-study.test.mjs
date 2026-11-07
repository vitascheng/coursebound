import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import katex from '../../artifacts/coursebound/node_modules/katex/dist/katex.mjs';
import { lectureLocationForSource, lectureExams } from '../../lib/course-content/src/lecture-study.ts';

const json = (file) => JSON.parse(readFileSync(new URL(`../../lib/course-content/src/${file}`, import.meta.url), 'utf8'));
const guides = json('lecture-study.json');
const slides = json('slides.json');
const expected = [...new Set(slides.map(s => Number(s.id.match(/^s(\d+)-/)[1])))].sort((a, b) => a - b);
const cards = guides.flatMap(l => l.sections.flatMap(s => s.cards));

test('every supplied lecture has one numerically ordered revision guide', () => {
  assert.deepEqual(guides.map(l => l.number), expected);
  assert.equal(guides.some(l => [12, 24].includes(l.number)), false, 'Exam days are not fabricated teaching guides');
});

test('the full sequence has 26 teaching lectures and two accurately labelled exam days', () => {
  assert.deepEqual(lectureExams.map(e => [e.number, e.title]), [[12, 'Midterm 1'], [24, 'Midterm 2']]);
  assert.deepEqual([...guides.map(l => l.number), ...lectureExams.map(e => e.number)].sort((a, b) => a - b), Array.from({ length: 28 }, (_, i) => i + 1));
  assert.ok(lectureExams.every(e => e.message === 'Good luck on your exam!'));
});

test('lecture sections and individual study pages are complete and uniquely addressable', () => {
  const ids = new Set();
  for (const lecture of guides) {
    assert.ok(lecture.title.trim() && lecture.summary.trim());
    assert.ok(lecture.objectives.length > 0 && lecture.sections.length > 0);
    for (const section of lecture.sections) {
      assert.ok(section.title.trim() && section.cards.length > 0);
      assert.ok(!ids.has(section.id));
      ids.add(section.id);
      for (const card of section.cards) {
        assert.ok(!ids.has(card.id));
        ids.add(card.id);
        assert.ok(card.title.trim() && card.body.trim());
        assert.ok(['concept', 'example', 'practice'].includes(card.kind));
        const plainTitle = card.title.replace(/\$\$?[^$]*\$\$?/g, '');
        assert.doesNotMatch(plainTitle, /\\[a-zA-Z]+|[_^][{a-zA-Z0-9]/, `Math in title needs delimiters: ${card.id}`);
      }
    }
  }
});

test('all source slides are accounted for, without cross-lecture citations or false exclusions', () => {
  for (const lecture of guides) {
    const allowed = new Set(slides.filter(s => s.id.startsWith(`s${lecture.number}-`)).map(s => s.id));
    assert.deepEqual(new Set(lecture.sourceIds), allowed);
    const used = new Set(lecture.sections.flatMap(s => s.cards.flatMap(c => [...c.sourceIds, ...c.solutionSourceIds])));
    const excluded = new Set(lecture.excluded.flatMap(e => e.sourceIds));
    for (const id of used) {
      assert.ok(allowed.has(id), `Unknown source ${id}`);
      assert.ok(!excluded.has(id), `Used source ${id} also marked excluded`);
    }
    assert.deepEqual(new Set([...used, ...excluded]), allowed);
    for (const excludedItem of lecture.excluded) assert.ok(excludedItem.reason.trim());
  }
});

test('worked answers are paired with a problem and source-provided solution evidence', () => {
  assert.ok(cards.some(c => c.kind === 'example'), 'The library must support actual self-check examples');
  assert.ok(cards.some(c => c.kind === 'concept'), 'Concepts need their own study pages');
  for (const card of cards) {
    assert.ok(card.sourceIds.length > 0);
    if (card.kind === 'example') {
      assert.ok(card.solution?.trim() && card.solutionSourceIds.length > 0, `Unsourced answer on ${card.id}`);
      assert.ok(!card.body.includes(card.solution.trim()), `Answer leaked into question on ${card.id}`);
    } else {
      assert.equal(card.solution, null);
      assert.equal(card.solutionSourceIds.length, 0);
    }
  }
});

test('explicit homework solution appendices are not repackaged as study answers', () => {
  const assignmentSlides = new Set(['s17-p3', 's17-p4', 's17-p23', 's17-p24', 's17-p25']);
  for (const card of cards) {
    assert.ok([...card.sourceIds, ...card.solutionSourceIds].every(id => !assignmentSlides.has(id)), card.id);
  }
});

test('source auditing returns to the exact originating page, not the first broad concept citation', () => {
  assert.equal(lectureLocationForSource('s22-p11')?.card?.id, 'l22-s1-c2');
  assert.equal(lectureLocationForSource('s22-p11', 'not-a-real-card')?.card?.id, 'l22-s1-c2');
  for (const lecture of guides) for (const section of lecture.sections) for (const card of section.cards) {
    for (const sourceId of new Set([...card.sourceIds, ...card.solutionSourceIds])) {
      const found = lectureLocationForSource(sourceId, card.id);
      assert.equal(found?.card?.id, card.id);
      assert.equal(found?.section?.id, section.id);
    }
  }
  assert.equal(lectureLocationForSource('s7-p1')?.card, undefined);
  assert.equal(lectureLocationForSource('not-a-source'), undefined);
});

test('all authored math is valid KaTeX and JSON did not introduce invisible control characters', () => {
  let expressions = 0;
  for (const lecture of guides) {
    const texts = [
      lecture.title, lecture.summary, ...lecture.objectives,
      ...lecture.sections.flatMap(s => [s.title, s.summary, ...s.cards.flatMap(c => [c.title, c.body, c.solution ?? '', ...c.checks])]),
    ];
    for (const text of texts) {
      assert.doesNotMatch(text, /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/, `Control character in lecture ${lecture.number}`);
      for (const match of text.matchAll(/(?<!\\)\$\$([\s\S]*?)(?<!\\)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g)) {
        const latex = match[1] ?? match[2];
        assert.doesNotThrow(() => katex.renderToString(latex, { displayMode: match[1] !== undefined, throwOnError: true, strict: false }), `Lecture ${lecture.number}: ${latex}`);
        expressions++;
      }
    }
  }
  assert.ok(expressions > 50, 'Expected a genuine mathematical review library');
});
