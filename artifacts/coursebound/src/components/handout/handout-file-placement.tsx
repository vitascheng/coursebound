import { useState } from 'react';
import type { CourseFileResource, HandoutDocument } from '@workspace/api-client-react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { activeVersion } from '@/lib/course-files';
import { isContainer } from '@/lib/handout-tree';

export function HandoutFilePlacement({ resource, doc, loading, error, onPlace, onClose }: {
  resource?: CourseFileResource; doc: HandoutDocument; loading: boolean; error: boolean;
  onPlace: (resource: CourseFileResource, parentId: string | null) => void; onClose: () => void;
}) {
  const [parent, setParent] = useState('');
  const ready = !!resource && !resource.deleted && !!activeVersion(resource);
  const existing = doc.nodes.some((n) => n.type === 'file' && n.resourceId === resource?.id);
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-w-lg bg-card" data-testid="dialog-handout-file-placement">
      <DialogHeader>
        <DialogTitle className="font-display text-2xl text-primary">Add to Handout draft</DialogTitle>
        <DialogDescription>Choose where students will find this file. This adds a link to your unsaved draft, not to the published page.</DialogDescription>
      </DialogHeader>
      {loading ? <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Loading file…</p>
        : error ? <p role="alert" className="text-sm text-destructive">Could not verify this file. Close this dialog and try again from Files.</p>
        : !ready ? <p role="alert" className="text-sm text-destructive">This file is missing, removed or not yet published. Prepare and publish it in Files first.</p>
        : <div className="space-y-4">
          <p className="font-medium">{resource.title}</p>
          {existing && <p className="text-sm text-muted-foreground">This file already has a Handout link. Continuing adds another placement.</p>}
          <label className="block space-y-2 text-sm font-medium">Place in
            <select value={parent} onChange={(e) => setParent(e.target.value)} data-testid="select-handout-file-parent" className="block w-full rounded-lg border border-input bg-background px-3 py-2 font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="">Create a new section</option>
              {doc.nodes.filter((n) => isContainer(n.type)).map((n) => <option key={n.id} value={n.id}>{n.type === 'chapter' ? 'Chapter: ' : 'Section: '}{n.title}</option>)}
            </select>
          </label>
          <p className="text-sm text-muted-foreground">Then save the draft and choose Publish page changes when the page is ready for students.</p>
        </div>}
      <DialogFooter>
        <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm font-medium">Cancel</button>
        <button type="button" disabled={loading || error || !ready} onClick={() => { if (resource) onPlace(resource, parent || null); }} data-testid="button-place-handout-file" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-40">Add link to draft</button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
