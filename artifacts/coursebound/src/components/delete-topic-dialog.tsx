import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getTutorConversation, useDeleteTutorConversation, type TutorConversation } from '@workspace/api-client-react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { errorText } from '@/lib/app-state';
import { deletedTopics, statusOf, topicKeys } from '@/lib/tutor-topics';
import { useTutorAccess } from '@/lib/tutor-topics';

type Bound = { actor: string; id: string; version: number; title: string; exchanges: number };

/**
 * Destructive confirmation bound to the actor, topic and version captured when it opened.
 * A 409 refreshes the topic and requires a fresh confirmation; nothing is silently rebased.
 */
export function DeleteTopicDialog({ topic, actor, open, onOpenChange, onDeleted }: {
  topic: TutorConversation | null; actor: string; open: boolean; onOpenChange: (o: boolean) => void; onDeleted: (id: string) => void;
}) {
  const qc = useQueryClient();
  const del = useDeleteTutorConversation();
  const { actor: liveActor } = useTutorAccess();
  const [bound, setBound] = useState<Bound | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && topic) { setBound({ actor, id: topic.id, version: topic.version, title: topic.title, exchanges: topic.exchangeCount }); setNotice(null); setError(null); }
    if (!open) setBound(null);
    // Bind only when opening; later prop changes must not rebase the confirmation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const accountChanged = !!bound && bound.actor !== liveActor;

  const confirm = () => {
    if (!bound || accountChanged || del.isPending) return;
    const b = bound;
    setError(null);
    del.mutate({ id: b.id, data: { expectedAccountId: b.actor, expectedVersion: b.version } }, {
      onSuccess: () => {
        deletedTopics.add(b.id);
        qc.removeQueries({ queryKey: topicKeys.topic(b.actor, b.id) });
        qc.removeQueries({ predicate: (q) => q.queryKey[0] === topicKeys.exchangesPrefix() && (q.queryKey[1] as { conversationId?: string } | undefined)?.conversationId === b.id });
        void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === topicKeys.listPrefix() });
        onOpenChange(false);
        onDeleted(b.id);
      },
      onError: async (e) => {
        const s = statusOf(e);
        if (s === 404) {
          deletedTopics.add(b.id);
          void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === topicKeys.listPrefix() });
          onOpenChange(false); onDeleted(b.id); return;
        }
        if (s === 409) {
          try {
            const fresh = await getTutorConversation(b.id);
            qc.setQueryData(topicKeys.topic(b.actor, b.id), fresh);
            setBound((cur) => cur && cur.id === b.id && cur.actor === b.actor ? { ...cur, version: fresh.version, title: fresh.title, exchanges: fresh.exchangeCount } : cur);
            setNotice(`This topic changed since you opened this dialog. It is now "${fresh.title}" with ${fresh.exchangeCount} turn${fresh.exchangeCount === 1 ? '' : 's'}. Review and confirm again.`);
          } catch (inner) { setError(`The topic changed and could not be reloaded: ${errorText(inner)}`); }
          return;
        }
        setError(errorText(e));
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!del.isPending) onOpenChange(o); }}>
      <DialogContent data-testid="dialog-delete-topic" className="max-w-md border-destructive/30 bg-card">
        <div className="flex gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive"><Trash2 className="h-4 w-4" /></span>
          <div className="min-w-0">
            <DialogTitle className="font-display text-xl">Delete this topic permanently?</DialogTitle>
            <DialogDescription asChild>
              <div className="mt-2 space-y-2 text-sm text-muted-foreground">
                <p><span className="font-semibold text-foreground" data-testid="text-delete-topic-title">{bound?.title}</span>{bound ? ` · ${bound.exchanges} turn${bound.exchanges === 1 ? '' : 's'}` : ''}</p>
                <p>Your saved questions and replies in this topic are removed from your account. Any contributions from this topic are also withdrawn from future teaching analysis.</p>
                <p>Reports instructors already saved or downloaded cannot be recalled. This cannot be undone.</p>
              </div>
            </DialogDescription>
          </div>
        </div>
        {notice && <p data-testid="status-delete-conflict" className="flex gap-2 rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-foreground"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />{notice}</p>}
        {accountChanged && <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">The signed-in account changed. Close this dialog; nothing was deleted.</p>}
        {error && <p data-testid="status-delete-error" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive">Could not delete: {error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" data-testid="button-cancel-delete-topic" onClick={() => onOpenChange(false)} disabled={del.isPending}
            className="rounded-md border border-border bg-secondary px-4 py-2 text-sm font-medium transition hover:bg-secondary/70 active:scale-95">Keep topic</button>
          <button type="button" data-testid="button-confirm-delete-topic" onClick={confirm} disabled={!bound || accountChanged || del.isPending}
            className="rounded-md bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground transition hover:brightness-110 active:scale-95 disabled:opacity-50">
            {del.isPending ? 'Deleting...' : notice ? 'Confirm again and delete' : 'Delete permanently'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
