import type { SavedTutorChat } from '@workspace/api-client-react';
import { AlertTriangle, Check, History, Share2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Honest per-reply save and context disclosure. Never claims "saved" unless the server confirmed it. */
export function SavedChatStatus({ saved, testId }: { saved?: SavedTutorChat; testId: string }) {
  if (!saved) return null;
  const ok = saved.status === 'saved';
  const c = saved.context;
  const contextText = c.scope === 'shared'
    ? `Shared reply: used only earlier shared turns in this topic${c.earlierExchanges ? ` (${c.earlierExchanges})` : ''}, never your private ones.`
    : c.earlierExchanges === 0
      ? 'First turn: no earlier context.'
      : `Used ${c.earlierExchanges} earlier turn${c.earlierExchanges === 1 ? '' : 's'} from this topic.`;
  return (
    <div data-testid={testId} className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] leading-snug text-muted-foreground">
      <span className={cn('inline-flex items-center gap-1 font-semibold', ok ? 'text-[hsl(var(--sage))]' : 'text-accent')}>
        {ok ? <Check className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
        {ok ? 'Saved to your account' : 'Save not confirmed'}
      </span>
      <span className="inline-flex items-center gap-1">
        {c.scope === 'shared' ? <Share2 className="h-3 w-3" /> : <History className="h-3 w-3" />}{contextText}
      </span>
      {c.summaryUsed && <span data-testid={`${testId}-summary`}>Older turns{c.summaryThroughSequence ? ` through #${c.summaryThroughSequence}` : ''} were condensed into a summary for this reply.</span>}
      {!c.completeContext && <span data-testid={`${testId}-incomplete`} className="text-accent">Not all earlier context is represented in this reply. Every original turn is still saved in this topic.</span>}
      {!ok && <span className="basis-full">{saved.message}</span>}
    </div>
  );
}
