import { useEffect, useId, useRef, useState } from 'react';
import { Megaphone, RotateCcw, Triangle } from 'lucide-react';
import { ClassUpdateMarkdown } from '@/components/class-update-markdown';
import { useClassUpdateQuery } from '@/lib/class-update';
import { seenClassUpdates, shouldAutoExpandClassUpdate } from '@/lib/class-update-visibility';

/** Icon-only disclosure in the workspace header. Each unseen publication opens once per account/browser. */
export function ClassUpdateBanner() {
  const { q, gate, data, userId } = useClassUpdateQuery(true);
  // No announcement space is reserved for signed-out, offline, or empty states.
  // Account/network warnings remain available in their existing global controls.
  if (gate !== 'ready' || q.isLoading || !userId) return null;
  if (q.isError) return <UpdateDisclosure key={`${userId}:error`} actor={userId} error retry={() => void q.refetch()} />;
  if (!data?.body.trim()) return null;
  return <UpdateDisclosure key={`${userId}:${data.version}`} actor={userId} body={data.body} version={data.version} />;
}

function UpdateDisclosure({ actor, body, version, error, retry }: { actor: string; body?: string; version?: number; error?: boolean; retry?: () => void }) {
  const [open, setOpen] = useState(() => version !== undefined && shouldAutoExpandClassUpdate(version, seenClassUpdates.read(actor)));
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open || version === undefined) return;
    const markVisible = () => {
      if (document.visibilityState === 'visible') seenClassUpdates.mark(actor, version);
    };
    markVisible();
    document.addEventListener('visibilitychange', markVisible);
    return () => document.removeEventListener('visibilitychange', markVisible);
  }, [actor, version, open]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  return (
    <div ref={root} data-testid="banner-class-update" className="relative shrink-0"
      onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); trigger.current?.focus(); } }}>
      <button ref={trigger} type="button" aria-label="Course update" aria-expanded={open} aria-controls={panelId}
        title={open ? 'Hide course update' : 'Show course update'} data-testid="button-expand-class-update"
        onClick={() => setOpen((value) => !value)}
        className="grid h-8 w-8 place-items-center rounded-md text-primary/70 transition hover:bg-secondary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Triangle aria-hidden className={`h-2.5 w-2.5 fill-current transition-transform ${open ? '' : 'rotate-180'}`} />
      </button>
      {open && (
        <section id={panelId} aria-label="Course update" data-testid="panel-class-update"
          className="absolute right-0 top-full z-30 mt-2 max-h-[min(60dvh,32rem)] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-xl border border-border bg-card p-4 text-[13px] shadow-lg [overflow-wrap:anywhere]">
          <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold text-primary"><Megaphone aria-hidden className="h-4 w-4 shrink-0 text-accent" />Course update</h2>
          {error ? (
            <p role="status" className="text-xs text-muted-foreground">
              Class update unavailable.{' '}
              <button type="button" data-testid="button-retry-update" onClick={retry} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><RotateCcw className="h-3 w-3" />Retry</button>
            </p>
          ) : (
            <div data-testid="text-class-update" className="min-w-0 [&_.prose>:first-child]:mt-0">
              <ClassUpdateMarkdown source={body ?? ''} className="text-foreground" />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
