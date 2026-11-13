import { ChevronDown, Megaphone, RotateCcw } from 'lucide-react';
import { ClassUpdateMarkdown } from '@/components/class-update-markdown';
import { useClassUpdateQuery } from '@/lib/class-update';

/** Small read-only announcement strip shown above the student question panel. */
export function ClassUpdateBanner() {
  const { q, gate, data } = useClassUpdateQuery(true);
  // No announcement space is reserved for signed-out, offline, or empty states.
  // Account/network warnings remain available in their existing global controls.
  if (gate !== 'ready' || q.isLoading) return null;
  if (q.isError && !data) return (
    <p role="status" className="mb-3 text-xs text-muted-foreground">
      Class update unavailable.{' '}
      <button type="button" data-testid="button-retry-update" onClick={() => void q.refetch()} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><RotateCcw className="h-3 w-3" />Retry</button>
    </p>
  );
  if (!data?.body.trim()) return null;

  return (
    <details data-testid="banner-class-update" aria-label="Class update"
      className="group mb-4 rounded-xl border border-border bg-card/70 text-[13px]">
      <summary data-testid="button-expand-class-update" className="flex cursor-pointer list-none items-center gap-2.5 rounded-xl px-3.5 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <Megaphone className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
        <span className="shrink-0 font-semibold text-foreground">Course update</span>
        <span className="hidden min-w-0 flex-1 truncate text-muted-foreground sm:block">A note from your instructor</span>
        <ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div data-testid="text-class-update" className="min-w-0 border-t border-border px-4 py-3 [&_.prose>:first-child]:mt-0">
        <ClassUpdateMarkdown source={data.body} className="text-foreground" />
      </div>
    </details>
  );
}
