/**
 * Markdown math fences need their own lines. Models often emit
 * $$\begin{aligned} ... \end{aligned}$$; remark-math otherwise treats
 * the opening environment as fence metadata and can swallow later prose.
 */
export function normalizeDisplayMath(source: string) {
  return source.replace(/(?<!\\)\$\$([\s\S]*?)(?<!\\)\$\$/g,
    (_match, math: string) => `\n\n$$\n${math.trim()}\n$$\n\n`,
  ).replace(/\n{3,}/g, '\n\n');
}
