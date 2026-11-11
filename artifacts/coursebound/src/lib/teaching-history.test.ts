import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory } from 'fake-indexeddb';
import { createTeachingHistoryStore } from './teaching-history-store';
import { instructorDemoReply } from './instructor-demo';
import { offlinePlan } from './offline-data';
import type { TeachingHistoryDraft } from './teaching-history-types';

function quiz(title = 'Original quiz'): Extract<TeachingHistoryDraft, { kind: 'quiz' }> {
  return {
    kind: 'quiz', title, summary: 'One question · 10 minutes',
    payload: {
      title, topic: 'Injectivity', durationMinutes: 10, totalPoints: 10,
      mode: 'live', status: 'Teacher-review draft', studentInstructions: 'Justify your reasoning.',
      difficultyRationale: 'Proof-based course exercise.', attribution: 'Course source credit.',
      questions: [{
        id: 'q1', prompt: 'Determine with proof whether the stated function is injective.',
        minutes: 10, points: 10, answerLines: 24,
        inspirationIds: ['tb-ex-3-2-5'], adaptationNote: 'New function setting.',
      }],
    },
  };
}
const report = (): TeachingHistoryDraft => ({
  kind: 'report', title: 'Weekly report', summary: 'Simulated sample',
  payload: instructorDemoReply('Weekly report', 'demo', 'all_time', []),
});
const recitation = (): TeachingHistoryDraft => ({
  kind: 'recitation', title: 'Induction recitation', summary: '50 minutes',
  payload: offlinePlan('base-case'),
});

test('all three document kinds survive closing and reopening the browser database', async () => {
  const engine = new IDBFactory();
  const first = createTeachingHistoryStore(engine);
  const inputs = [report(), recitation(), quiz()];
  for (const draft of inputs) await first.saveDraft(draft);
  await first.close();
  const nextVisit = createTeachingHistoryStore(engine);
  for (const draft of inputs) {
    const rows = await nextVisit.list(draft.kind);
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].payload, draft.payload);
    assert.deepEqual(rows[0].files, {});
  }
  await nextVisit.close();
});

test('snapshot capture is immediate and editing creates a new version without overwriting originals', async () => {
  const store = createTeachingHistoryStore(new IDBFactory());
  const input = quiz();
  const pending = store.saveDraft(input);
  input.payload.title = 'Changed while storage was opening';
  const original = await pending;
  assert.equal(original.kind, 'quiz');
  if (original.kind !== 'quiz') throw new Error('Expected quiz');
  assert.equal(original.payload.title, 'Original quiz');
  const unchanged = await store.saveDraft(original, original.id);
  assert.equal(unchanged.id, original.id);
  const edited = await store.saveDraft({
    ...original, title: 'Edited copy', payload: { ...original.payload, title: 'Edited copy' },
  }, original.id);
  assert.notEqual(edited.id, original.id);
  const rows = await store.list('quiz');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, edited.id);
  assert.equal(rows[1].title, 'Original quiz');
  await store.close();
});

test('stored PDF and Word bytes are retrieved exactly; repeated exports do not duplicate the generation', async () => {
  const engine = new IDBFactory();
  const store = createTeachingHistoryStore(engine);
  const draft = quiz();
  const initial = await store.saveDraft(draft);
  const wordBytes = [80, 75, 3, 4, 0, 255, 10, 42];
  const word = new Blob([new Uint8Array(wordBytes)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  const exported = await store.saveFile({ draft, historyId: initial.id, format: 'docx', filename: 'original.docx', blob: word });
  const pdf = new Blob(['%PDF-1.4\nsaved bytes\n%%EOF'], { type: 'application/pdf' });
  await store.saveFile({ draft, historyId: exported.id, format: 'pdf', filename: 'original.pdf', blob: pdf });
  await store.saveFile({ draft, historyId: exported.id, format: 'docx', filename: 'original.docx', blob: word });
  assert.equal((await store.list('quiz')).length, 1);
  await store.close();
  const reopened = createTeachingHistoryStore(engine);
  const wordFile = await reopened.getFile(initial.id, 'docx');
  const pdfFile = await reopened.getFile(initial.id, 'pdf');
  assert.ok(wordFile && pdfFile);
  assert.deepEqual(Array.from(new Uint8Array(await wordFile.blob.arrayBuffer())), wordBytes);
  assert.equal(await pdfFile.blob.text(), await pdf.text());
  const [row] = await reopened.list('quiz');
  assert.equal(row.files.docx?.size, word.size);
  assert.equal(row.files.pdf?.filename, 'original.pdf');
  assert.equal('blob' in row.files.docx!, false);
  await reopened.close();
});

test('an edited Word export preserves the previous Word version and its original questions', async () => {
  const store = createTeachingHistoryStore(new IDBFactory());
  const draft = quiz();
  const old = await store.saveFile({ draft, format: 'docx', filename: 'old.docx', blob: new Blob(['old-word']) });
  const changed = quiz();
  changed.payload.questions[0].prompt = 'Revised function parameters: prove injectivity and justify every step.';
  const next = await store.saveFile({ draft: changed, historyId: old.id, format: 'docx', filename: 'new.docx', blob: new Blob(['new-word']) });
  assert.notEqual(old.id, next.id);
  assert.equal(await (await store.getFile(old.id, 'docx'))!.blob.text(), 'old-word');
  assert.equal(await (await store.getFile(next.id, 'docx'))!.blob.text(), 'new-word');
  assert.equal((await store.list('quiz')).length, 2);
  await store.close();
});

test('retention is 30 per category and removes evicted file bytes, not other categories', async () => {
  const store = createTeachingHistoryStore(new IDBFactory());
  const keptReport = await store.saveDraft(report());
  const oldest = await store.saveFile({ draft: quiz('Oldest'), format: 'docx', filename: 'old.docx', blob: new Blob(['old']) });
  for (let index = 1; index <= 32; index++) await store.saveDraft(quiz(`Quiz ${index}`));
  const rows = await store.list('quiz');
  assert.equal(rows.length, 30);
  assert.equal(rows[0].title, 'Quiz 32');
  assert.ok(!rows.some(row => row.id === oldest.id));
  assert.equal(await store.getFile(oldest.id, 'docx'), null);
  assert.equal((await store.list('report'))[0].id, keptReport.id);
  await store.close();
});

test('quiz PDF edits retain both original formats and share a new version with the edited Word file', async () => {
  const store = createTeachingHistoryStore(new IDBFactory());
  const draft = quiz();
  const original = await store.saveFile({ draft, format: 'docx', filename: 'original.docx', blob: new Blob(['original-word']) });
  await store.saveFile({ draft, historyId: original.id, format: 'pdf', filename: 'original.pdf', blob: new Blob(['original-pdf']) });
  const edited = quiz();
  edited.payload.questions[0].prompt = 'For the revised function, prove injectivity or give a counterexample.';
  const pdf = await store.saveFile({ draft: edited, historyId: original.id, format: 'pdf', filename: 'edited.pdf', blob: new Blob(['edited-pdf']) });
  const word = await store.saveFile({ draft: edited, historyId: pdf.id, format: 'docx', filename: 'edited.docx', blob: new Blob(['edited-word']) });
  assert.notEqual(pdf.id, original.id);
  assert.equal(word.id, pdf.id);
  assert.equal((await store.list('quiz')).length, 2);
  for (const [id, format, bytes] of [
    [original.id, 'docx', 'original-word'], [original.id, 'pdf', 'original-pdf'],
    [pdf.id, 'docx', 'edited-word'], [pdf.id, 'pdf', 'edited-pdf'],
  ] as const) {
    assert.equal(await (await store.getFile(id, format))!.blob.text(), bytes);
  }
  await store.close();
});

test('simultaneous saves from two tabs preserve unique snapshots and the retention bound', async () => {
  const engine = new IDBFactory();
  const left = createTeachingHistoryStore(engine), right = createTeachingHistoryStore(engine);
  await Promise.all([left.list('quiz'), right.list('quiz')]);
  await Promise.all(Array.from({ length: 45 }, (_, index) => (index % 2 ? left : right).saveDraft(quiz(`Concurrent ${index}`))));
  const rows = await left.list('quiz');
  assert.equal(rows.length, 30);
  assert.equal(new Set(rows.map(row => row.id)).size, 30);
  assert.equal(new Set(rows.map(row => row.createdAt)).size, 30);
  assert.deepEqual(rows, await right.list('quiz'));
  await Promise.all([left.close(), right.close()]);
});

test('invalid exports and mismatched categories fail explicitly without corrupting an existing snapshot', async () => {
  const store = createTeachingHistoryStore(new IDBFactory());
  const original = await store.saveDraft(quiz());
  await assert.rejects(store.saveFile({ draft: quiz(), historyId: original.id, format: 'docx', filename: 'empty.docx', blob: new Blob([]) }), /empty or invalid/);
  await assert.rejects(store.saveDraft(report(), original.id), /different material category/);
  assert.equal((await store.list('quiz')).length, 1);
  assert.equal((await store.list('report')).length, 0);
  assert.equal(await store.getFile(original.id, 'docx'), null);
  await store.close();
});

test('unavailable browser storage is not replaced by a pretend successful in-memory save', async () => {
  const store = createTeachingHistoryStore();
  await assert.rejects(store.saveDraft(quiz()), /storage is unavailable/);
});
