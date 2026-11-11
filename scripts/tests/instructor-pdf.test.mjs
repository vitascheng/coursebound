import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instructorReplyPdf, pdfPageSlices } from '../../artifacts/coursebound/src/lib/instructor-pdf-document.ts';
import { instructorDemoReply } from '../../artifacts/coursebound/src/lib/instructor-demo.ts';

const reply = {
  content: String.raw`## Weekly priorities

Review $P(0)$, then explain why $P(k)\Rightarrow P(k+1)$.

中文备注：课堂讨论，不是学生个人记录。

| Priority | Action |
| --- | --- |
| 1 | Discuss the hypothesis |
`,
  mode: 'fallback',
  snapshot: {
    scope: 'demo', period: 'this_week', periodLabel: 'This week',
    start: '2026-11-02T00:00:00.000Z', end: '2026-11-07T12:00:00.000Z',
    generatedAt: '2026-11-07T12:00:00.000Z', threshold: 5,
    note: 'Theme counts can overlap; these are not distinct student totals.', themes: [],
  },
};

test('chat plans and weekly reports export the exact response with honest per-response provenance', () => {
  for (const request of ['Generate a weekly report', '生成周报']) {
    const doc = instructorReplyPdf(reply, request);
    assert.equal(doc.title, 'Weekly report');
    assert.equal(doc.filename, 'coursebound-weekly-report-2026-11-07.pdf');
    assert.equal(doc.markdown, reply.content);
    const details = doc.details.join('\n');
    assert.match(details, /Rule-based/);
    assert.match(details, /undated/);
    assert.match(details, /illustrative only/);
    assert.match(details, /Privacy threshold: 5/);
    assert.match(details, /Not published/);
    assert.ok(!details.includes(reply.snapshot.start), 'Undated sample must not acquire an observed weekly range');
  }
  assert.equal(instructorReplyPdf(reply, 'Create a teaching plan').title, 'Teaching plan');
  assert.equal(instructorReplyPdf(reply, '生成备课计划').title, 'Teaching plan');
  assert.equal(instructorReplyPdf(reply, 'Explain this theme').title, 'Instructor analysis');
});

test('shared report exports keep their actual UTC window and AI generation mode', () => {
  const doc = instructorReplyPdf({ ...reply, mode: 'live', snapshot: { ...reply.snapshot, scope: 'shared' } }, 'weekly report');
  const details = doc.details.join('\n');
  assert.match(details, /Live AI-generated/);
  assert.match(details, /Opt-in shared/);
  assert.match(details, /UTC/);
  assert.ok(details.includes(reply.snapshot.start) && details.includes(reply.snapshot.end));
  assert.ok(!details.includes('illustrative only'));
});

test('response PDFs retain the exact reply and snapshot for browser history', () => {
  const document = instructorReplyPdf(reply, 'weekly report');
  assert.equal(document.historyDraft.kind, 'report');
  assert.strictEqual(document.historyDraft.payload, reply);
  assert.strictEqual(document.historyDraft.payload.snapshot, reply.snapshot);
});

test('multipage PDF boundaries avoid lines and formulas without losing or duplicating content', () => {
  const pages = pdfPageSlices(2505, 1000, [{ start: 990, end: 1010 }, { start: 1980, end: 2005 }]);
  assert.deepEqual(pages, [{ top: 0, height: 990 }, { top: 990, height: 990 }, { top: 1980, height: 525 }]);
  assert.equal(pages.reduce((n, p) => n + p.height, 0), 2505);
  assert.deepEqual(pdfPageSlices(500, 1000, []), [{ top: 0, height: 500 }]);
});

test('oversized protected blocks still progress and invalid PDF dimensions fail explicitly', () => {
  const pages = pdfPageSlices(100001, 1000, [{ start: 0, end: 100001 }]);
  assert.equal(pages.length, 101);
  assert.ok(pages.every(p => p.height > 0 && p.height <= 1000));
  assert.equal(pages.at(-1).top + pages.at(-1).height, 100001);
  for (const args of [[0, 1000], [100, 0], [Infinity, 1000], [100, NaN]]) {
    assert.throws(() => pdfPageSlices(...args, []), /dimensions/);
  }
});

test('offline plan requests produce an explicitly labelled timed plan, without bypassing shared-data or privacy guards', () => {
  const plan = instructorDemoReply('Generate a teaching plan', 'demo', 'this_week', []);
  assert.match(plan.content, /Illustrative teaching plan/);
  assert.match(plan.content, /Total: 50 minutes/);
  assert.match(plan.content, /not a live AI-generated plan/);
  assert.match(plan.content, /not actual weekly student activity/);
  assert.ok(!plan.content.includes('## Illustrative report'));
  assert.match(instructorDemoReply('Generate a teaching plan', 'shared', 'this_week', []).content, /unavailable offline/);
  assert.match(instructorDemoReply('Which students need this teaching plan?', 'demo', 'this_week', []).content, /cannot identify students/);
  assert.match(instructorDemoReply('Write a complete proof and lesson plan', 'demo', 'this_week', []).content, /not mathematics exercises/);
});
