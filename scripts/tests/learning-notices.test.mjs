import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = path => readFileSync(new URL(`../../artifacts/coursebound/src/${path}`, import.meta.url), 'utf8');
const views = [
  'pages/materials.tsx',
  'components/supplementary-library.tsx',
  'components/supplementary-reading.tsx',
  'components/supplementary-video.tsx',
  'components/lecture-library.tsx',
  'components/textbook-library.tsx',
  'components/course-file-reader.tsx',
  'components/shell.tsx',
];

test('learning screens do not repeat browsing, demo, licensing or AI-preparation boilerplate', () => {
  for (const view of views) {
    assert.doesNotMatch(source(view), /Browse by mathematical topic|Each lecture is broken into|Read by chapter, then by section|Try it on paper first|Tip: use the arrow keys|not endorsed|not instructor-endorsed|not author-approved|not approved by real faculty|approved by real faculty|adapted for this demo|AI-organized study notes|Summarized and re-typeset|Written by AI in the style|Prepared by AI using|Showing the original bundled sources/i, view);
  }
});

test('complete attribution and preparation details remain accessible through Privacy', () => {
  const privacy = source('pages/privacy.tsx');
  const notices = source('components/material-source-notice.tsx');
  assert.match(privacy, /id: 'sources'/);
  assert.match(privacy, /body: <MaterialSourceNotice \/>/);
  for (const field of ['TEXTBOOK.author', 'TEXTBOOK.website', 'TEXTBOOK.licenseUrl', 'SLIDES.instructors', 'entry.sourceIds']) {
    assert.ok(notices.includes(field), field);
  }
  assert.match(notices, /Lecture slide preparation details/);
  assert.match(notices, /not endorsed by the instructors/);
});

test('reader content, downloads and factual answer labels remain intact', () => {
  const lecture = source('components/lecture-library.tsx');
  const book = source('components/textbook-library.tsx');
  const reading = source('components/supplementary-reading.tsx');
  assert.match(lecture, /<MathMarkdown source=\{solution\}/);
  assert.match(lecture, /AI reference solution/);
  assert.match(book, /SolutionTag/);
  assert.match(book, /problem\.solutionKind/);
  assert.match(reading, /<MathMarkdown source=\{reading\.markdown\}/);
  assert.match(reading, /download=\{document\.filename\}/);
  assert.match(reading, /data-testid="button-supplementary-next"/);
  assert.match(source('components/course-file-reader.tsx'), /<DownloadOriginal version=\{v\}/);
});

test('availability, offline operation and explicit sharing review are not removed as boilerplate', () => {
  const shell = source('components/shell.tsx');
  assert.match(shell, /data-testid="banner-offline"/);
  assert.match(shell, /data-testid="button-prepare-offline"/);
  assert.match(shell, /<SharingWelcome \/>/);
  assert.match(source('components/supplementary-reading.tsx'), /status-original-unavailable/);
  assert.match(source('components/supplementary-video.tsx'), /role="alert"/);
});
