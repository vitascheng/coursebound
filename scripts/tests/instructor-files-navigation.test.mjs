import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../artifacts/coursebound/src/${path}`, import.meta.url), 'utf8');

test('Files is a main navigation destination for instructors, not students', () => {
  const shell = read('components/shell.tsx');
  const nav = shell.slice(shell.indexOf('function getNav'), shell.indexOf('function AccountButton'));
  const [teacher, student] = nav.split('    : [');
  assert.match(teacher, /href: '\/files', label: 'Files'/);
  assert.ok(teacher.indexOf("label: 'Workspace'") < teacher.indexOf("label: 'Files'"));
  assert.ok(teacher.indexOf("label: 'Student questions'") < teacher.indexOf("label: 'Files'"));
  assert.doesNotMatch(student, /href: '\/files'/);
});

test('Files has a dedicated page and old workspace links redirect there', () => {
  assert.match(read('App.tsx'), /<Route path="\/files" component=\{FilesPage\}/);
  const workspace = read('pages/instructor.tsx');
  assert.doesNotMatch(workspace, /id: 'files'|<InstructorFiles/);
  assert.match(workspace, /if \(raw === 'files'\) return <Redirect to="\/files" replace/);
  const files = read('pages/files.tsx');
  assert.match(files, /<InstructorFiles \/>/);
  assert.match(files, /!access\.online/);
  assert.match(files, /!auth\.isAuthenticated/);
  assert.match(read('components/instructor-files.tsx'), /!access\.isInstructor \|\| !access\.userId/);
});

test('Handout file-management links use the standalone Files page', () => {
  const editor = read('components/handout/handout-editor.tsx');
  assert.doesNotMatch(editor, /\/instructor\?tab=files/);
  assert.equal((editor.match(/<Link href="\/files"/g) ?? []).length, 2);
});

test('Files no longer includes the redundant Handout arrangement card', () => {
  const files = read('components/instructor-files.tsx');
  assert.doesNotMatch(files, /Arrange the Handout|Open Handout editor|handout-link-h/);
  assert.match(files, /Upload file/);
  assert.match(files, /Resources and versions/);
});
