import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { supplementaryDocuments, supplementaryTopics, supplementaryTopicForNote, supplementaryDocumentById, supplementaryVideos, supplementaryVideoById, supplementaryNoteGroups, supplementaryNoteGroupById, supplementaryGroupForNote } from '../../lib/course-content/src/supplementary-materials.ts';
import { supplementaryNoteGroupHref } from '../../artifacts/coursebound/src/lib/supplementary-links.ts';
import { supplementaryNotes, supplementaryReadingsFor, supplementaryReadingFor, supplementaryReadingSets } from '@workspace/course-content';

// Validate against the exact KaTeX version used by the course frontend.
const katex = createRequire(new URL('../../artifacts/coursebound/package.json', import.meta.url))('katex');

test('the two uploaded PDFs have distinct topic-based homes and preserve their source files', () => {
  assert.equal(supplementaryDocuments.length, 2);
  assert.equal(new Set(supplementaryDocuments.map(document => document.id)).size, 2);
  for (const document of supplementaryDocuments) {
    assert.ok(supplementaryTopics.some(topic => topic.id === document.topicId));
    assert.ok(existsSync(new URL(`../../attached_assets/${document.filename}`, import.meta.url)));
    assert.ok(document.authors && document.description);
    for (const entry of document.contents) assert.ok(Number.isInteger(entry.page) && entry.page >= 1 && entry.page <= document.pageCount);
    for (const id of document.relatedTopicIds) assert.ok(supplementaryTopics.some(topic => topic.id === id));
  }
  assert.equal(supplementaryDocumentById('supp-yeet-session').topicId, 'logic-verification');
  assert.equal(supplementaryDocumentById('supp-sprague-grundy').topicId, 'combinatorics-games');
  assert.equal(supplementaryDocumentById('missing'), undefined);
});

test('all existing induction notes keep their original IDs and exactly one topic', () => {
  assert.deepEqual(supplementaryNotes.map(note => note.id), ['m1', 'm2', 'm3', 'm4']);
  for (const note of supplementaryNotes) {
    assert.equal(supplementaryTopics.filter(topic => topic.noteIds.includes(note.id)).length, 1);
    assert.equal(supplementaryTopicForNote(note.id).id, 'induction-proofs');
  }
});

test('Proof methods groups the four unchanged readings inside Mathematical Induction', () => {
  const topic = supplementaryTopics.find(item => item.id === 'induction-proofs');
  assert.equal(topic.title, 'Proof methods');
  const group = supplementaryNoteGroupById('mathematical-induction');
  assert.equal(group.title, 'Mathematical Induction');
  assert.equal(group.topicId, topic.id);
  assert.deepEqual(group.noteIds, ['m1', 'm2', 'm3', 'm4']);
  assert.equal(supplementaryNoteGroups.filter(item => item.topicId === topic.id).length, 1);
  for (const note of supplementaryNotes) assert.equal(supplementaryGroupForNote(note.id), group);
  assert.equal(supplementaryGroupForNote('supp-latex-proofwriting'), undefined);
  assert.equal(supplementaryNoteGroupById('missing'), undefined);
  assert.equal(supplementaryNoteGroupHref(topic.id, group.id), '/materials?collection=notes&topic=induction-proofs&group=mathematical-induction');
});

test('every PDF manifest entry is wired to an original PDF asset', () => {
  const assets = readFileSync(new URL('../../artifacts/coursebound/src/lib/supplementary-pdf-assets.ts', import.meta.url), 'utf8');
  for (const document of supplementaryDocuments) {
    assert.ok(assets.includes(document.filename));
    assert.ok(assets.includes(`'${document.id}'`));
  }
});

test('LaTeX proofwriting is a separate, preview-only video, not a PDF or tutor source', () => {
  assert.equal(supplementaryVideos.length, 1);
  const video = supplementaryVideoById('supp-latex-proofwriting');
  assert.equal(video.title, 'LaTeX Proofwriting Session');
  assert.equal(video.previewOnly, true);
  assert.ok(video.durationSeconds > 6600 && video.durationSeconds < 6700);
  assert.ok(supplementaryTopics.some(topic => topic.id === video.topicId));
  assert.ok(!supplementaryDocuments.some(document => document.id === video.id));
  assert.ok(existsSync(new URL(`../../attached_assets/${video.filename}`, import.meta.url)));
  assert.equal(supplementaryVideoById('missing'), undefined);
});

test('the large video is not imported into the frontend bundle or included in deployment files', () => {
  const player = readFileSync(new URL('../../artifacts/coursebound/src/components/supplementary-video.tsx', import.meta.url), 'utf8');
  assert.match(player, /import\.meta\.env\.DEV/);
  assert.doesNotMatch(player, /\.mp4\?url/);
  const exclusions = readFileSync(new URL('../../.replitignore', import.meta.url), 'utf8');
  assert.ok(exclusions.includes(supplementaryVideos[0].filename));
});

test('both documents have complete, source-bound native study pages', () => {
  const ids = new Set();
  for (const document of supplementaryDocuments) {
    const readings = supplementaryReadingsFor(document.id);
    const set = supplementaryReadingSets[document.id];
    assert.equal(readings.length, document.pageCount);
    assert.equal(set.model, 'claude-fable-5-1');
    const original = readFileSync(new URL(`../../attached_assets/${document.filename}`, import.meta.url));
    assert.equal(set.sourceSha256, createHash('sha256').update(original).digest('hex'));
    readings.forEach((reading, index) => {
      assert.equal(reading.number, index + 1);
      assert.equal(reading.title, document.contents[index].title);
      assert.deepEqual(reading.sourcePages, [index + 1]);
      assert.ok(reading.markdown.length > 250);
      assert.ok(!ids.has(reading.id));
      ids.add(reading.id);
      assert.equal(supplementaryReadingFor(document.id, index + 1), reading);
    });
    assert.equal(supplementaryReadingFor(document.id, 0), undefined);
    assert.equal(supplementaryReadingFor(document.id, readings.length + 1), undefined);
  }
  assert.deepEqual(supplementaryReadingsFor('missing'), []);
});

test('all math in the study pages and editorial notes passes strict LaTeX rendering', () => {
  let formulas = 0;
  for (const document of supplementaryDocuments) for (const reading of supplementaryReadingsFor(document.id)) {
    const text = [reading.markdown, ...reading.checks].join('\n').replace(/```[\s\S]*?```/g, '');
    assert.doesNotMatch(text, /<iframe|<embed|<object|!\[|\\\(|\\\[/i);
    for (const match of text.matchAll(/\$\$([\s\S]*?)\$\$|\$([^$\n]+?)\$/g)) {
      assert.doesNotThrow(() => katex.renderToString(match[1] ?? match[2], {
        displayMode: match[1] !== undefined, throwOnError: true, strict: 'error',
      }), `${reading.id}: ${match[0]}`);
      formulas++;
    }
  }
  assert.ok(formulas >= 40, `Expected substantive mathematics, found ${formulas} formulas`);
});

test('mathematical source corrections are disclosed and practice problems stay unsolved', () => {
  assert.ok(supplementaryReadingFor('supp-yeet-session', 2).checks.length > 0);
  assert.ok(supplementaryReadingFor('supp-yeet-session', 3).checks.length > 0);
  assert.ok(supplementaryReadingFor('supp-sprague-grundy', 1).checks.some(check => /terminat|loop|well-founded/i.test(check)));
  const practice = supplementaryReadingFor('supp-sprague-grundy', 8);
  assert.match(practice.markdown, /Kayles/);
  assert.match(practice.markdown, /Grundy/);
  assert.doesNotMatch(practice.markdown, /winning (?:pile |heap )?sizes? (?:are|:)|losing (?:pile |heap )?sizes? (?:are|:)/i);
});

test('the PDF reading surface is native, paginated and offers the original download below', () => {
  const library = readFileSync(new URL('../../artifacts/coursebound/src/components/supplementary-library.tsx', import.meta.url), 'utf8');
  const reader = readFileSync(new URL('../../artifacts/coursebound/src/components/supplementary-reading.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(`${library}\n${reader}`, /<iframe|<embed|<object/);
  assert.match(reader, /<MathMarkdown source=\{reading\.markdown\}/);
  assert.match(reader, /download=\{document\.filename\}/);
  assert.ok(reader.indexOf('download={document.filename}') > reader.indexOf('<MathMarkdown source={reading.markdown}'));
  assert.match(reader, /disabled=\{!previous\}/);
  assert.match(reader, /disabled=\{!next\}/);
});
