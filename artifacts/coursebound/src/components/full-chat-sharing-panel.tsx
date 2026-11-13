import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { useSetChatSharing, getGetChatSharingQueryKey } from '@workspace/api-client-react';
import { BookOpenText, MessageSquareShare } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useAppState, errorText } from '@/lib/app-state';
import { useFullChatSharing, isConflict } from '@/lib/chat-sharing';

/** Account-bound permission, never implied by recommended choices or legacy tag consent. */
export function FullChatSharingPanel() {
  const { local } = useAppState();
  const sharing = useFullChatSharing();
  const qc = useQueryClient();
  const set = useSetChatSharing();
  const [pending, setPending] = useState<{ enabled: boolean; userId: string; version: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const boxRef = useRef<HTMLButtonElement>(null);
  const actorRef = useRef(sharing.userId);
  actorRef.current = sharing.userId;
  const d = sharing.data;
  const enabling = pending?.enabled === true;
  const dialogOpen = pending !== null && sharing.eligible && pending.userId === sharing.userId;
  useEffect(() => { setPending(null); setErr(null); setMsg(null); }, [sharing.userId, sharing.eligible]);

  const confirm = () => {
    if (!pending || !d || !sharing.eligible || pending.userId !== sharing.userId || set.isPending) return;
    const { enabled, userId, version } = pending;
    setPending(null); setErr(null); setMsg(null);
    set.mutate({ data: { enabled, expectedVersion: version, expectedAccountId: userId } }, {
      onSuccess: (r) => {
        if (actorRef.current !== userId) return;
        qc.setQueryData([...getGetChatSharingQueryKey(), userId ?? 'signed-out'], r);
        qc.removeQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && (q.queryKey[0] as string).startsWith('/api/sharing/chat/conversations') });
        setMsg(r.enabled ? 'Teaching analysis is on for future questions and AI replies. Instructors cannot browse your original chats.' : 'Teaching analysis is off. Your contributions were withdrawn from future analysis.');
      },
      onError: (e) => {
        if (actorRef.current !== userId) return;
        if (isConflict(e)) {
          void sharing.query.refetch();
          setErr('Your account or sharing setting changed elsewhere. Refreshing the setting; review your signed-in account and confirm again. Nothing is re-enabled automatically.');
        } else setErr(`Could not confirm the change: ${errorText(e)}. Refresh your setting before retrying.`);
      },
    });
  };

  return (
    <section data-testid="panel-full-chat-sharing" className="rounded-xl border border-card-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <MessageSquareShare className="h-4 w-4 text-primary" />
        <h2 className="font-display text-lg font-semibold">Share your chat</h2>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Let AI help instructors understand learning difficulties. Future questions and AI replies are stored for teaching analysis and weekly reports, not for instructors to browse. Earlier private messages are never added, and your existing choice stays unchanged.</p>

      {local || !sharing.eligible ? (
        <p data-testid="text-full-sharing-unavailable" className="mt-3 rounded-lg border border-dashed border-border bg-background/60 p-3 text-xs text-muted-foreground">
          {local ? 'Unavailable offline or in fallback mode. Nothing typed here is uploaded for sharing.' : 'Only a signed-in, verified student account can turn this on. Your chat stays private.'}
        </p>
      ) : sharing.query.isLoading ? (
        <div className="mt-3 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-8" /></div>
      ) : sharing.query.isError || !d ? (
        <div role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
          Could not read your sharing setting. Questions are not shared until it loads.
          <button type="button" data-testid="button-retry-full-sharing" onClick={() => void sharing.query.refetch()} className="ml-2 font-semibold underline">Retry</button>
        </div>
      ) : d.needsConfirmation ? (
        <div className="mt-4 space-y-3 rounded-lg bg-secondary/60 p-4 text-sm">
          <label className="flex items-center gap-3">
            <Checkbox checked disabled aria-label="Recommended full-chat sharing, awaiting confirmation" />
            <span>Recommended on · not active yet</span>
          </label>
          <p className="text-xs text-muted-foreground">No full chats are shared until you review and confirm your choices.</p>
          <Link href="/" data-testid="link-review-sharing-welcome" className="inline-flex font-semibold text-primary underline">Review recommended choices</Link>
        </div>
      ) : (
        <>
          <ul className="mt-3 space-y-1 rounded-lg border border-dashed border-border bg-background/60 p-3 text-[11px] leading-relaxed text-muted-foreground">
            <li>Stored for AI analysis: your full question and AI reply, including anything personal you type.</li>
            <li>Instructors receive paraphrased learning insights and teaching suggestions, not original chats or identity details.</li>
            <li>Your account name or email is not attached automatically. Avoid typing personal information; AI filtering is not a guarantee of anonymity.</li>
            <li>Shared follow-ups do not use earlier private messages. Restate your question if needed.</li>
            <li>Instructors may save or download reports built from these chats; those copies cannot be recalled.</li>
          </ul>
          <label className="mt-4 flex cursor-pointer items-start gap-3">
            <Checkbox ref={boxRef} data-testid="checkbox-full-sharing" checked={d.enabled} disabled={set.isPending}
              onCheckedChange={(v) => { if (typeof v === 'boolean' && v !== d.enabled && sharing.userId) setPending({ enabled: v, userId: sharing.userId, version: d.version }); }} className="mt-0.5" />
            <span className="text-sm">Use my future questions and AI replies for teaching analysis
              <span className="block text-xs text-muted-foreground">Turning off withdraws every conversation this account shared. Your private on-screen chat is not deleted.</span>
            </span>
          </label>
          <div aria-live="polite" className="mt-3 space-y-1 text-xs">
            <p data-testid="text-full-sharing-status" className="text-muted-foreground">
              {d.enabled ? `On. ${d.sharedConversations} conversation${d.sharedConversations === 1 ? '' : 's'}, ${d.sharedExchanges} exchange${d.sharedExchanges === 1 ? '' : 's'} currently shared.` : 'Off. Your questions are private to you and the AI service.'}
            </p>
            {set.isPending && <p className="text-muted-foreground">Saving...</p>}
            {err && <p data-testid="text-full-sharing-error" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-destructive">{err}</p>}
            {!err && msg && <p className="text-[hsl(var(--sage))]">{msg}</p>}
          </div>
          {(d.sharedConversations > 0 || d.enabled) && (
            <Link href="/shared-chats" data-testid="link-review-shared-chats" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary underline-offset-2 hover:underline">
              <BookOpenText className="h-3.5 w-3.5" />Review my analysis contributions
            </Link>
          )}
        </>
      )}

      <AlertDialog open={dialogOpen} onOpenChange={(o) => { if (!o) setPending(null); }}>
        <AlertDialogContent data-testid="dialog-full-sharing-confirmation" className="w-[calc(100%_-_2rem)] rounded-xl border-card-border bg-card"
          onCloseAutoFocus={(e) => { e.preventDefault(); boxRef.current?.focus(); }}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-xl">{enabling ? 'Contribute chats to teaching analysis?' : 'Stop contributing chats?'}</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">
              {enabling
                ? 'From now on, each online question and AI reply will be stored for AI-assisted teaching analysis. Instructors can ask AI about learning difficulties and generate weekly reports, but cannot browse or open your original chats. AI outputs must paraphrase learning issues without personal details or original messages. Earlier private messages are not added. The AI processes anything personal you type, so avoid including it. Previously saved or downloaded reports cannot be recalled.'
                : 'The server will withdraw every original conversation this account has shared, and future questions stay private. Reports instructors already saved or downloaded cannot be recalled. Your on-screen private chat is not deleted.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-full-sharing-cancel" className="border-border bg-secondary text-secondary-foreground hover:bg-secondary/80">Cancel</AlertDialogCancel>
            <AlertDialogAction data-testid="button-full-sharing-confirm" disabled={set.isPending} onClick={confirm}
              className={enabling ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-destructive text-destructive-foreground hover:bg-destructive/90'}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
