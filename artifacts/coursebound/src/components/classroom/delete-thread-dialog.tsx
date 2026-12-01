import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useDeleteClassroomThread, type ClassroomThread } from '@workspace/api-client-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { canDeleteClassroomThread, forgetDeletedClassroomThread, type ClassroomDeleteBinding } from '@/lib/classroom-moderation';

type BoundThread = ClassroomDeleteBinding & { body: string };
type Props = {
  thread: ClassroomThread;
  actor: string;
  active: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: (threadId: string, actor: string) => void;
};

export function DeleteClassroomThreadDialog({ thread, actor, active, open, onOpenChange, onDeleted }: Props) {
  const client = useQueryClient();
  const mutation = useDeleteClassroomThread({ mutation: { retry: false } });
  const [bound, setBound] = useState<BoundThread | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const submitting = useRef(false);
  const current = useRef({ threadId: thread.id, actor, active });
  current.current = { threadId: thread.id, actor, active };
  const allowed = canDeleteClassroomThread(bound, current.current, active);

  const begin = () => {
    if (!active || submitting.current) return;
    setBound({ threadId: thread.id, actor, body: thread.body });
    setError(null);
    onOpenChange(true);
  };
  const confirm = async () => {
    const binding = bound;
    if (!canDeleteClassroomThread(binding, current.current, current.current.active) || !binding || submitting.current) return;
    submitting.current = true;
    setDeleting(true);
    setError(null);
    let removed = false;
    try {
      await mutation.mutateAsync({ threadId: binding.threadId });
      removed = true;
    } catch (cause) {
      if ((cause as { status?: number })?.status === 404) removed = true;
      else setError('Deletion could not be confirmed. Try again, or reload the question to check its current status.');
    }
    try {
      if (removed) {
        await forgetDeletedClassroomThread(client, binding.threadId);
        onDeleted(binding.threadId, binding.actor);
        onOpenChange(false);
      }
    } finally {
      submitting.current = false;
      setDeleting(false);
    }
  };

  return (
    <>
      <button type="button" data-testid="button-delete-classroom-topic" disabled={!active || deleting} onClick={begin}
        className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
        <Trash2 className="h-4 w-4" />Delete topic
      </button>
      <Dialog open={open} onOpenChange={(next) => { if (!submitting.current) onOpenChange(next); }}>
        <DialogContent data-testid="dialog-delete-classroom-topic" className="max-w-md border-destructive/30 bg-card">
          <DialogTitle className="font-display text-xl">Delete this topic?</DialogTitle>
          <DialogDescription>
            This permanently deletes the question and all its replies for everyone in this course. This cannot be undone.
          </DialogDescription>
          <p data-testid="text-delete-classroom-question" className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-secondary/60 p-3 text-sm">{bound?.body}</p>
          {!allowed && <p role="alert" className="text-sm text-destructive">Your instructor access or account changed. Close this dialog and verify your account before deleting.</p>}
          {error && <p role="alert" data-testid="status-delete-classroom-error" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" data-testid="button-cancel-delete-classroom-topic" disabled={deleting} onClick={() => { if (!submitting.current) onOpenChange(false); }}
              className="min-h-10 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-50">Keep topic</button>
            <button type="button" data-testid="button-confirm-delete-classroom-topic" disabled={!allowed || deleting} onClick={() => void confirm()}
              className="min-h-10 rounded-full bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground hover:brightness-110 disabled:opacity-50">
              {deleting ? 'Deleting…' : 'Delete topic'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
