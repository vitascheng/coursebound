import type { ChatCapture } from '@workspace/api-client-react';
import { AlertTriangle, Share2, Lock } from 'lucide-react';
import { CAPTURE_LABEL } from '@/lib/chat-sharing';
import { cn } from '@/lib/utils';

/** Honest per-reply capture status from the server. The answer itself may succeed even if archiving fails. */
export function SharingStatus({ sharing, testId }: { sharing?: ChatCapture; testId: string }) {
  if (!sharing) return null;
  const s = sharing.status;
  const Icon = s === 'shared' ? Share2 : s === 'not_shared' ? Lock : AlertTriangle;
  return (
    <p data-testid={testId} className={cn('mt-3 flex items-start gap-1.5 rounded-md border px-2 py-1.5 text-[11px] leading-snug',
      s === 'shared' ? 'border-primary/25 bg-primary/5 text-primary' : s === 'not_shared' ? 'border-border bg-secondary/50 text-muted-foreground' : 'border-destructive/40 bg-destructive/5 text-destructive')}>
      <Icon className="mt-0.5 h-3 w-3 shrink-0" />
      <span><span className="font-semibold">{CAPTURE_LABEL[s]}.</span> {sharing.message}</span>
    </p>
  );
}
