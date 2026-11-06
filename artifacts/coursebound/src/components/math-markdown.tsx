import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { cn } from '@/lib/utils';

const remarkPlugins = [remarkGfm, remarkMath];
const rehypePlugins = [[rehypeKatex, { strict: false, throwOnError: false, output: 'html' }] as const];

/** Inline Markdown/math for headings, study objectives and navigation labels. */
export function MathText({ source, className }: { source: string; className?: string }) {
  return (
    <span className={cn('math-prose', className)}>
      <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins as never}
        components={{ p: ({ children }) => <span>{children}</span> }}>{source}</ReactMarkdown>
    </span>
  );
}

/** Renders Markdown with inline ($..$) and display ($$..$$) LaTeX. Used for formatted sources and tutor replies. */
export function MathMarkdown({ source, className, compact = false }: { source: string; className?: string; compact?: boolean }) {
  return (
    <div className={cn('math-prose prose prose-neutral max-w-none break-words', compact ? 'prose-sm' : 'prose-base md:prose-lg', className)}>
      <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins as never}>{source}</ReactMarkdown>
    </div>
  );
}
