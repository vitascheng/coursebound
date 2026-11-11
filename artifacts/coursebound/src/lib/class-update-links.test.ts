import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { safeLink, unsafeLinks } from './class-update-links';
import { ClassUpdateMarkdown } from '../components/class-update-markdown';

test('internal course links respect base paths without duplicate prefixes', () => {
  assert.deepEqual(safeLink('/materials?collection=textbook', '/app/'), { href: '/app/materials?collection=textbook', external: false });
  for (const url of ['/app', '/app/materials', '/app?section=1', '/app#note']) assert.equal(safeLink(url, '/app/')?.href, url);
  assert.deepEqual(safeLink('/', '/'), { href: '/', external: false });
});
test('external document URLs work while unsafe protocols, traversal and disguised addresses fail closed', () => {
  assert.equal(safeLink('https://example.test/handout.pdf')?.external, true);
  for (const url of ['javascript:alert(1)', 'JaVaScRiPt:x', 'data:text/html,x', 'file:///secret', 'blob:https://x/a', '//evil.test', '/%2f%2fevil.test', '/%5cevil', '/a/../outside', '/%2e%2e/outside', '/app/%2e%2e%2foutside', '/x\\y', 'https://x.test/a\nb', '%6Aavascript:x', 'http:/x', 'relative.pdf']) assert.equal(safeLink(url, '/app'), null, url);
  assert.ok(unsafeLinks('[bad](javascript:evil) [good](https://example.test)').includes('javascript:evil'));
});
test('the actual announcement renderer keeps course/file links but strips executable targets and remote embeds', () => {
  const source = '[Course](/materials?collection=textbook) [PDF](<https://example.test/a(1).pdf>) [bad](javascript:evil) [encoded](&#106;avascript:evil)\n\n![tracker](https://tracker.test/pixel)\n\n<img src=x onerror=alert(1)><script>alert(1)</script>';
  const html = renderToStaticMarkup(createElement(ClassUpdateMarkdown, { source }));
  assert.match(html, /href="\/materials\?collection=textbook"/);
  assert.match(html, /href="https:\/\/example\.test\/a\(1\)\.pdf"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.equal((html.match(/target="_blank"/g) ?? []).length, 2);
  assert.doesNotMatch(html, /href="(?:javascript|data|blob|file):|<img|<script|onerror=|tracker\.test/);
  assert.match(html, />bad<\/span>/);
});
