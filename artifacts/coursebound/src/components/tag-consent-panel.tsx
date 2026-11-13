import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSetContribution, getGetInsightsQueryKey } from '@workspace/api-client-react';
import { Eye, Lock } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useAppState, errorText } from '@/lib/app-state';
import { TAGS } from '@/lib/offline-data';
import { useFullChatSharing } from '@/lib/chat-sharing';

/** Legacy browser-bound concept-tag consent. Never enables or implies full-chat sharing. */
export function TagConsentPanel({ sessionTags }: { sessionTags: string[] }) {
  const { local, mode, simulated, setSimulated, onlineShared, setOnlineShared } = useAppState();
  const sharing = useFullChatSharing();
  const awaitingReview = !local && sharing.eligible && sharing.data?.needsConfirmation === true;
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const [pendingChange, setPendingChange] = useState<{ enabled: boolean; local: boolean } | null>(null);
  const checkboxRef = useRef<HTMLButtonElement>(null);
  const savingRef = useRef(false);
  const contrib = useSetContribution();
  const current = local ? simulated : onlineShared;
  const dialogOpen = pendingChange !== null && pendingChange.local === local;
  const enabling = pendingChange?.enabled === true;
  const preview = useMemo(() => [...new Set([...(current.enabled ? current.tags : []), ...sessionTags])].filter((t) => (TAGS as readonly string[]).includes(t)).slice(0, 4), [current, sessionTags]);

  useEffect(() => { setPendingChange(null); }, [local]);

  const save = (enabled: boolean, tags: string[]) => {
    if (savingRef.current) return;
    setErr(null);
    if (local) {
      setSimulated({ enabled, tags: enabled ? tags : [] });
      setServerMsg(enabled ? 'Simulated in this browser only. Nothing was sent to a server.' : 'Simulated contribution deleted from this browser.');
      return;
    }
    savingRef.current = true;
    contrib.mutate({ data: { enabled, tags: enabled ? tags : [] } }, {
      onSuccess: (s) => {
        setOnlineShared({ enabled: s.enabled, tags: s.tags });
        setServerMsg(s.message);
        qc.invalidateQueries({ queryKey: getGetInsightsQueryKey() });
      },
      onError: (e) => setErr(errorText(e)),
      onSettled: () => { savingRef.current = false; },
    });
  };
  // Background aggregation lives in ConceptTagSync on the workspace, not in
  // the settings page. Opening Privacy must not itself submit any new labels.

  return (
    <section className="rounded-xl border border-card-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Lock className="h-4 w-4 text-primary" />
        <h2 className="font-display text-lg font-semibold">Concept tags only</h2>
        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Legacy, this browser</span>
        {local && <span data-testid="badge-simulated" className="ml-auto rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent">Simulated</span>}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{local ? 'Sharing here is simulated only in this browser; nothing is sent to an instructor.' : 'On by default; you can turn it off at any time. Only these concept labels enter the tag aggregate. This setting is separate from full-chat sharing and never shares your words.'} Online questions are separately sent to the AI service.</p>
      <div className="mt-4 rounded-lg border border-dashed border-border bg-background/60 p-3">
        <p className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"><Eye className="h-3 w-3" />Exact preview of what would be shared</p>
        <div data-testid="text-consent-preview" className="flex min-h-[28px] flex-wrap gap-1.5">
          {preview.length === 0 ? <span className="text-xs italic text-muted-foreground">No concept tags yet. Ask a question first.</span> :
            preview.map((t) => <span key={t} className="rounded-md bg-primary/10 px-2 py-1 font-mono text-xs text-primary">{t}</span>)}
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">Not included by this setting: transcript, name, email, timestamps.</p>
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-3">
        <Checkbox ref={checkboxRef} data-testid="checkbox-consent" checked={current.enabled} disabled={contrib.isPending || awaitingReview}
          onCheckedChange={(v) => {
            if (typeof v === 'boolean' && v !== current.enabled && !savingRef.current) setPendingChange({ enabled: v, local });
          }} className="mt-0.5" />
        <span className="text-sm">
          {local ? 'Simulate sharing these tags in this browser (never sent)' : 'Share these concept tags with the instructor aggregate'}
          <span className="block text-xs text-muted-foreground">Unchecking withdraws and deletes this browser's contribution.</span>
        </span>
      </label>
      <div aria-live="polite" className="mt-3 text-xs">
        {awaitingReview && <p className="font-medium text-primary">Awaiting your welcome confirmation. Your choice is not active yet.</p>}
        {current.message && <p role="status" className="text-muted-foreground">{current.message}</p>}
        {contrib.isPending && <p className="text-muted-foreground">Saving...</p>}
        {err && <p data-testid="text-consent-error" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-destructive">Could not save: {err}. Your saved setting is unchanged.</p>}
        {!err && serverMsg && <p data-testid="text-consent-status" className="text-[hsl(var(--sage))]">{serverMsg}</p>}
        {!err && !serverMsg && current.enabled && !awaitingReview && <p data-testid="text-consent-status" className="text-muted-foreground">
          {current.tags.length > 0
            ? `${local ? 'Currently simulating' : 'Last shared tags'}: ${current.tags.join(', ')}${mode === 'online' && !local ? ' (last confirmed by server)' : ''}`
            : local ? 'Simulation is on. Concept tags will stay in this browser.' : 'Sharing is on. Concept tags will be sent when available.'}
        </p>}
      </div>
      <AlertDialog open={dialogOpen} onOpenChange={(open) => { if (!open) setPendingChange(null); }}>
        <AlertDialogContent data-testid="dialog-consent-confirmation" className="w-[calc(100%_-_2rem)] rounded-xl border-card-border bg-card"
          onCloseAutoFocus={(e) => { e.preventDefault(); checkboxRef.current?.focus(); }}>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-xl">{enabling ? 'Turn on concept-tag sharing?' : 'Turn off concept-tag sharing?'}</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">
              {local
                ? enabling
                  ? 'Are you sure you want to turn on the browser-only sharing simulation? Concept tags stay on this device and are not sent to an instructor.'
                  : 'Are you sure you want to turn off this simulation? The simulated contribution will be deleted from this browser. Nothing is sent to an instructor.'
                : enabling
                  ? 'Are you sure you want to share concept tags with the instructor aggregate? Only concept labels are shared, not your chat transcript, name, or email. New tags will also be included while sharing is on.'
                  : "Are you sure you want to stop sharing? This withdraws and deletes this browser's contribution from the current instructor aggregate and stops future tag sharing. Your private chat will not be deleted."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-consent-cancel" className="border-border bg-secondary text-secondary-foreground hover:bg-secondary/80">Cancel</AlertDialogCancel>
            <AlertDialogAction data-testid="button-consent-confirm" disabled={contrib.isPending}
              className={enabling ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-destructive text-destructive-foreground hover:bg-destructive/90'}
              onClick={() => {
                if (!pendingChange || pendingChange.local !== local || savingRef.current || contrib.isPending) return;
                const enabled = pendingChange.enabled;
                setPendingChange(null);
                save(enabled, preview);
              }}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
