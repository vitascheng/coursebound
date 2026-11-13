import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'wouter';
import { getGetChatSharingQueryKey, getGetInsightsQueryKey, useSetChatSharing, useSetContribution } from '@workspace/api-client-react';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useFullChatSharing, isConflict } from '@/lib/chat-sharing';
import { useAppState, errorText } from '@/lib/app-state';

/** Only registrations created after this feature require this account-bound review. */
export function SharingWelcome() {
  const [location] = useLocation();
  const sharing = useFullChatSharing();
  const { onlineShared, setOnlineShared } = useAppState();
  const qc = useQueryClient();
  const chat = useSetChatSharing();
  const tags = useSetContribution();
  const [fullChoice, setFullChoice] = useState(true);
  const [tagChoice, setTagChoice] = useState(onlineShared.enabled);
  const [error, setError] = useState<string | null>(null);
  const saving = useRef(false);
  const actor = useRef(sharing.userId);
  actor.current = sharing.userId;
  const busy = chat.isPending || tags.isPending;
  // The policy and settings remain readable before a choice is made.
  const open = location !== '/privacy' && sharing.eligible && sharing.data?.needsConfirmation === true;
  useEffect(() => {
    setFullChoice(true);
    setTagChoice(onlineShared.enabled);
    setError(null);
    // Existing choices are read again on account switch, not on every checkbox click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharing.userId]);

  const confirm = async (privateOnly = false) => {
    const accountId = sharing.userId;
    const state = sharing.data;
    if (!open || !accountId || !state || saving.current) return;
    saving.current = true;
    setError(null);
    let tagSaved = false;
    try {
      // The browser preference and the account-bound full-chat permission stay
      // separate. A partial failure cannot silently authorize chat sharing.
      const preference = await tags.mutateAsync({ data: {
        enabled: privateOnly ? false : tagChoice,
        tags: privateOnly || !tagChoice ? [] : onlineShared.tags,
      } });
      if (actor.current !== accountId) return;
      setOnlineShared({ enabled: preference.enabled, tags: preference.tags });
      tagSaved = true;
      const result = await chat.mutateAsync({ data: {
        enabled: privateOnly ? false : fullChoice,
        expectedVersion: state.version,
        expectedAccountId: accountId,
      } });
      if (actor.current !== accountId) return;
      qc.setQueryData([...getGetChatSharingQueryKey(), accountId], result);
      void qc.invalidateQueries({ queryKey: getGetInsightsQueryKey() });
    } catch (e) {
      if (actor.current !== accountId) return;
      if (isConflict(e)) void sharing.query.refetch();
      setError(`${tagSaved ? 'Your concept-tag choice was saved, but the chat choice could not be confirmed. ' : ''}${errorText(e)} Please review and retry.`);
    } finally { saving.current = false; }
  };

  return (
    <AlertDialog open={open}>
      <AlertDialogContent data-testid="dialog-sharing-welcome" className="max-h-[90dvh] overflow-y-auto rounded-2xl"
        onEscapeKeyDown={(e) => e.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl">Choose how you help your class learn.</AlertDialogTitle>
          <AlertDialogDescription>
            These recommended choices are preselected, not yet active. Review them before your first conversation. You can change either later in Privacy.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-4 py-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4">
            <Checkbox data-testid="checkbox-welcome-full-sharing" checked={fullChoice} disabled={busy}
              onCheckedChange={(value) => setFullChoice(value === true)} className="mt-0.5" />
            <span className="text-sm"><strong className="block">Share your chat</strong>
              <span className="mt-1 block text-muted-foreground">Store future questions and AI replies for AI-assisted teaching insights and weekly reports. Instructors cannot browse the originals. The AI processes anything personal you type; avoid including it. Your account name and email are not attached automatically.</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4">
            <Checkbox data-testid="checkbox-welcome-concept-tags" checked={tagChoice} disabled={busy}
              onCheckedChange={(value) => setTagChoice(value === true)} className="mt-0.5" />
            <span className="text-sm"><strong className="block">Share concept tags</strong>
              <span className="mt-1 block text-muted-foreground">Share short mathematical concept labels, separately from full chats. This preference belongs to the current browser.</span>
            </span>
          </label>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Earlier private messages are never shared. Offline conversations are not uploaded.
            Turning off chat sharing withdraws the originals, but cannot recall reports instructors already saved.{' '}
            <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">Read the privacy details in a new tab</Link>.
          </p>
          {error && <p role="alert" data-testid="text-sharing-welcome-error" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" data-testid="button-welcome-private" disabled={busy} onClick={() => void confirm(true)}
            className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-50">Keep both off</button>
          <button type="button" data-testid="button-welcome-confirm" disabled={busy} onClick={() => void confirm()}
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">{busy ? 'Saving choices…' : 'Confirm choices'}</button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
