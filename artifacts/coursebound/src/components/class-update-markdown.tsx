import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { safeLink } from '@/lib/class-update-links';
import { cn } from '@/lib/utils';

const plugins = [remarkGfm];
const DISALLOWED = ['img', 'iframe', 'script', 'style', 'video', 'audio', 'object', 'embed', 'input'];

/** Announcement Markdown: no raw HTML, no images or embeds, links filtered through safeLink. */
export function ClassUpdateMarkdown({ source, className }: { source: string; className?: string }) {
  return (
    <div className={cn('prose prose-sm prose-neutral max-w-none break-words prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-headings:font-display prose-headings:my-2', className)}>
      <ReactMarkdown remarkPlugins={plugins} skipHtml disallowedElements={DISALLOWED} unwrapDisallowed={false}
        urlTransform={(url) => url}
        components={{
          a: ({ href, children }) => {
            const link = safeLink(href, import.meta.env?.BASE_URL ?? '/');
            if (!link) return <span className="text-muted-foreground" title="Link removed: unsupported address">{children}</span>;
            // Checking a resource must not reload away an unsent question or
            // the instructor's in-memory announcement draft in Preview.
            return <a href={link.href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">{children}<span className="sr-only"> (opens in a new tab)</span></a>;
          },
        }}>{source}</ReactMarkdown>
    </div>
  );
}
