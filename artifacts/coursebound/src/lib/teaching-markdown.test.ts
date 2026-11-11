import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { normalizeDisplayMath } from '@workspace/course-content';

test('multiline aligned equations do not consume later teaching headings or prose', () => {
  const raw = String.raw`## Worked example

Induction step:

$$\begin{aligned}
a_{n+1} &= 2a_n+3a_{n-1}\\
&=3^{n+1}+(-1)^{n+1}
\end{aligned}$$

Hence the induction step holds.

## Guided practice

Explain why two base cases are necessary.`;
  const source = normalizeDisplayMath(raw);
  assert.equal(normalizeDisplayMath(source), source);
  const html = renderToStaticMarkup(createElement(ReactMarkdown, {
    children: source, remarkPlugins: [remarkMath], rehypePlugins: [rehypeKatex],
  }));
  assert.doesNotMatch(html, /katex-error/);
  assert.match(html, /<h2>Guided practice<\/h2>/);
  assert.match(html, /Hence the induction step holds/);
  assert.match(html, /katex-display/);
});
