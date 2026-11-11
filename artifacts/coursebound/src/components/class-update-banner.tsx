import type { ReactNode } from 'react';
import { Megaphone, RotateCcw } from 'lucide-react';
import { Link } from 'wouter';
import { ClassUpdateMarkdown } from '@/components/class-update-markdown';
import { useClassUpdateQuery } from '@/lib/class-update';

/** Small read-only announcement strip shown above the student question panel. */
export function ClassUpdateBanner() {
  const { q, gate, data } = useClassUpdateQuery(true);
  let body: ReactNode;
  if (gate === 'offline') body = <span className="text-muted-foreground">Class updates are not available in Offline Demo.</span>;
  else if (gate === 'signed-out') body = <span className="text-muted-foreground"><Link href="/login" data-testid="link-update-signin" className="font-medium text-primary underline underline-offset-2">Sign in</Link> to see your instructor's latest update.</span>;
  else if (gate === 'password') body = <span className="text-muted-foreground">Change your password to see class updates.</span>;
  else if (gate === 'unverified') body = <span className="text-muted-foreground">Your account could not be verified, so class updates are hidden.</span>;
  else if (gate !== 'ready' || q.isLoading) body = <span aria-label="Loading update" className="inline-block h-3.5 w-48 max-w-full animate-pulse rounded bg-muted align-middle" />;
  else if (q.isError && !data) body = (
    <span className="text-muted-foreground">Could not load the class update.{' '}
      <button type="button" data-testid="button-retry-update" onClick={() => void q.refetch()} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><RotateCcw className="h-3 w-3" />Retry</button>
    </span>
  );
  else if (!data?.body.trim()) body = <span className="text-muted-foreground">No update from your instructor right now.</span>;
  else body = <ClassUpdateMarkdown source={data.body} className="text-foreground" />;

  return (
    <section data-testid="banner-class-update" aria-label="Class update" aria-live="polite"
      className="margin-rule mb-4 flex items-start gap-3 rounded-xl border border-card-border bg-card/80 px-4 py-3 text-sm shadow-sm">
      <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
      <div className="min-w-0 flex-1">
        <span className="mr-1.5 float-left font-semibold text-accent">Update:</span>
        <div data-testid="text-class-update" className="min-w-0 [&_.prose>:first-child]:mt-0">{body}</div>
      </div>
    </section>
  );
}
