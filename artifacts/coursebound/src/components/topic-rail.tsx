import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  getTutorConversation, useListTutorConversations, useRenameTutorConversation,
  type ListTutorConversationsKind, type TutorConversation,
} from '@workspace/api-client-react';
import { BookOpenCheck, Check, ChevronLeft, ChevronRight, Lock, MessagesSquare, Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { DeleteTopicDialog } from '@/components/delete-topic-dialog';
import { useToast } from '@/hooks/use-toast';
import { errorText } from '@/lib/app-state';
import { statusOf, topicKeys } from '@/lib/tutor-topics';
import { cn } from '@/lib/utils';

const PAGE = 30;
const KINDS: { id: 'all' | ListTutorConversationsKind; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'workspace', label: 'Workspace' }, { id: 'problem', label: 'Exercises' },
];

export const ago = (iso: string) => { try { return formatDistanceToNowStrict(new Date(iso), { addSuffix: true }); } catch { return ''; } };

export function TopicRail({ actor, activeId, onSelect, onNew, onDeleted }: {
  actor: string; activeId: string | null; onSelect: (id: string) => void; onNew: () => void; onDeleted: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [kind, setKind] = useState<'all' | ListTutorConversationsKind>('all');
  const [offset, setOffset] = useState(0);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TutorConversation | null>(null);

  useEffect(() => { const t = setTimeout(() => { setDebounced(search.trim().slice(0, 200)); setOffset(0); }, 250); return () => clearTimeout(t); }, [search]);

  const params = { offset, limit: PAGE, ...(debounced ? { search: debounced } : {}), ...(kind !== 'all' ? { kind } : {}) };
  const list = useListTutorConversations(params, { query: { queryKey: topicKeys.list(actor, params), staleTime: 10000, placeholderData: (prev) => prev, refetchOnWindowFocus: true } });
  const data = list.isError ? undefined : list.data;
  const filtered = !!debounced || kind !== 'all';

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="panel-topic-rail">
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Your topics</p>
        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground" title="Only your account can list and open these. Only turns you explicitly share reach teachers."><Lock className="h-3 w-3" />Saved to your account</span>
      </div>
      <button type="button" data-testid="button-new-topic" onClick={onNew}
        className={cn('mt-2 flex w-full items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm font-medium transition active:scale-[0.98]',
          activeId === null ? 'border-primary bg-primary/5 text-primary' : 'border-border hover:border-primary hover:text-primary')}>
        <Plus className="h-4 w-4" />New topic
      </button>
      <label className="mt-2 flex items-center gap-2 rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm focus-within:border-primary">
        <Search className="h-3.5 w-3.5 text-muted-foreground" />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search titles and messages" aria-label="Search your topics"
          data-testid="input-search-topics" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground/70" />
        {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear search" data-testid="button-clear-topic-search"><X className="h-3.5 w-3.5 text-muted-foreground" /></button>}
      </label>
      <div className="mt-2 flex gap-1" role="tablist" aria-label="Filter topics">
        {KINDS.map((k) => (
          <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} data-testid={`button-topic-filter-${k.id}`}
            onClick={() => { setKind(k.id); setOffset(0); }}
            className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-medium transition', kind === k.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary')}>{k.label}</button>
        ))}
      </div>

      <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {list.isLoading ? (
          <div className="space-y-2 pt-1" data-testid="status-topics-loading">
            {[0, 1, 2, 3, 4].map((i) => <div key={i} className="rounded-lg bg-secondary/60 p-2.5"><div className="h-3 w-4/5 animate-pulse rounded bg-muted-foreground/15" /><div className="mt-2 h-2 w-1/3 animate-pulse rounded bg-muted-foreground/10" /></div>)}
          </div>
        ) : list.isError ? (
          <div data-testid="status-topics-error" className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            <p>Could not load your topics. {statusOf(list.error) === 401 || statusOf(list.error) === 403 ? 'Your sign-in could not be verified.' : 'The server did not respond.'}</p>
            <button type="button" onClick={() => void list.refetch()} data-testid="button-retry-topics" className="mt-2 inline-flex items-center gap-1 font-semibold underline"><RotateCcw className="h-3 w-3" />Try again</button>
          </div>
        ) : data && data.conversations.length === 0 ? (
          <div data-testid="status-topics-empty" className="mt-3 rounded-lg border border-border bg-background/60 p-4 text-center">
            <MessagesSquare className="mx-auto h-5 w-5 text-muted-foreground" />
            <p className="mt-2 font-display text-base">{filtered ? 'No matching topics' : 'No saved topics yet'}</p>
            <p className="mt-1 text-xs text-muted-foreground">{filtered ? 'Try a different word or filter.' : 'Your first question starts one. It stays here when you come back.'}</p>
          </div>
        ) : (
          <ul className={cn('space-y-0.5 transition-opacity', list.isFetching && list.isPlaceholderData && 'opacity-60')}>
            {data?.conversations.map((t) => renaming === t.id
              ? <RenameRow key={t.id} topic={t} actor={actor} onDone={() => setRenaming(null)} />
              : (
                <li key={t.id} className="group relative">
                  <button type="button" onClick={() => onSelect(t.id)} data-testid={`button-open-topic-${t.id}`} aria-current={activeId === t.id ? 'true' : undefined}
                    className={cn('w-full rounded-lg px-2.5 py-2 pr-14 text-left transition', activeId === t.id ? 'bg-card shadow-sm margin-rule' : 'hover:bg-card/70')}>
                    <span className="flex items-center gap-1.5">
                      {t.kind === 'problem' && <BookOpenCheck className="h-3 w-3 shrink-0 text-accent" aria-label="Exercise topic" />}
                      <span className={cn('truncate text-sm', activeId === t.id ? 'font-semibold text-primary' : 'text-foreground')}>{t.title}</span>
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">{t.exchangeCount} turn{t.exchangeCount === 1 ? '' : 's'} · {ago(t.updatedAt)}</span>
                  </button>
                  <span className="absolute right-1.5 top-1.5 flex gap-0.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <button type="button" aria-label={`Rename ${t.title}`} data-testid={`button-rename-topic-${t.id}`} onClick={() => setRenaming(t.id)} className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-secondary hover:text-primary"><Pencil className="h-3 w-3" /></button>
                    <button type="button" aria-label={`Delete ${t.title}`} data-testid={`button-delete-topic-${t.id}`} onClick={() => setDeleting(t)} className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3 w-3" /></button>
                  </span>
                </li>
              ))}
          </ul>
        )}
      </div>

      {data && data.total > PAGE && (
        <div className="flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted-foreground">
          <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))} data-testid="button-topics-prev" className="inline-flex items-center rounded px-1 py-0.5 hover:text-primary disabled:opacity-30"><ChevronLeft className="h-3 w-3" />Newer</button>
          <span>{offset + 1}–{Math.min(offset + PAGE, data.total)} of {data.total}</span>
          <button type="button" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)} data-testid="button-topics-next" className="inline-flex items-center rounded px-1 py-0.5 hover:text-primary disabled:opacity-30">Older<ChevronRight className="h-3 w-3" /></button>
        </div>
      )}

      <DeleteTopicDialog topic={deleting} actor={actor} open={!!deleting} onOpenChange={(o) => { if (!o) setDeleting(null); }} onDeleted={onDeleted} />
    </div>
  );
}

/** Inline rename bound to the version it started from; a conflict reloads and asks again. */
export function RenameRow({ topic, actor, onDone, heading = false }: { topic: TutorConversation; actor: string; onDone: () => void; heading?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const rename = useRenameTutorConversation();
  const [title, setTitle] = useState(topic.title);
  const bound = useRef({ id: topic.id, version: topic.version, actor });
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.select(); }, []);

  const save = () => {
    if (rename.isPending) return;
    const next = title.trim().slice(0, 120);
    if (!next || next === topic.title) { onDone(); return; }
    const b = bound.current;
    rename.mutate({ id: b.id, data: { expectedAccountId: b.actor, expectedVersion: b.version, title: next } }, {
      onSuccess: (t) => {
        qc.setQueryData(topicKeys.topic(b.actor, t.id), t);
        void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === topicKeys.listPrefix() });
        onDone();
      },
      onError: async (e) => {
        if (statusOf(e) === 409) {
          try {
            const fresh = await getTutorConversation(b.id);
            bound.current = { ...b, version: fresh.version };
            qc.setQueryData(topicKeys.topic(b.actor, b.id), fresh);
            void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === topicKeys.listPrefix() });
            toast({ title: 'Topic changed elsewhere', description: `It is now titled "${fresh.title}". Press Enter again to apply your new title.` });
          } catch (inner) { toast({ title: 'Rename failed', description: errorText(inner), variant: 'destructive' }); onDone(); }
          return;
        }
        toast({ title: 'Rename failed', description: errorText(e), variant: 'destructive' });
      },
    });
  };

  return (
    <li className={cn('flex items-center gap-1 rounded-lg', heading ? 'max-w-2xl py-1' : 'bg-card px-1.5 py-1.5 shadow-sm')}>
      <input ref={inputRef} value={title} maxLength={120} disabled={rename.isPending} onChange={(e) => setTitle(e.target.value)} aria-label="Topic title" data-testid={`input-rename-topic-${topic.id}`}
        onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); save(); } if (e.key === 'Escape') onDone(); }}
        className={cn('min-w-0 flex-1 rounded border border-primary bg-background px-2 py-1 outline-none disabled:opacity-60', heading ? 'font-display text-2xl font-semibold leading-tight md:text-[2rem]' : 'text-sm')} />
      <button type="button" onClick={save} disabled={rename.isPending} aria-label="Save title" data-testid={`button-save-rename-${topic.id}`} className="grid h-7 w-7 place-items-center rounded bg-primary text-primary-foreground disabled:opacity-50"><Check className="h-3.5 w-3.5" /></button>
      <button type="button" onClick={onDone} disabled={rename.isPending} aria-label="Cancel rename" data-testid={`button-cancel-rename-${topic.id}`} className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:bg-secondary disabled:opacity-50"><X className="h-3.5 w-3.5" /></button>
    </li>
  );
}
