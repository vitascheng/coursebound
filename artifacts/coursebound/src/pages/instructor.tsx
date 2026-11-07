import { useRef, type KeyboardEvent } from 'react';
import { useLocation, useSearch } from 'wouter';
import { FileBarChart, FolderOpen, MessagesSquare } from 'lucide-react';
import { InstructorChat } from '@/components/instructor-chat';
import { InstructorFiles } from '@/components/instructor-files';
import { InstructorReport } from '@/components/instructor-report';
import { cn } from '@/lib/utils';

const TABS = [
  { id: 'chat', label: 'Chat', icon: MessagesSquare },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'report', label: 'Weekly report', icon: FileBarChart },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function InstructorPage() {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const raw = new URLSearchParams(search).get('tab');
  const tab: TabId = TABS.some((t) => t.id === raw) ? (raw as TabId) : 'chat';
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const go = (id: TabId) => { if (id !== tab) setLocation(`/instructor?tab=${id}`); };
  const onKey = (e: KeyboardEvent, i: number) => {
    let j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = TABS.length - 1;
    if (j < 0) return;
    e.preventDefault(); go(TABS[j].id); refs.current[j]?.focus();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Instructor demo view</p>
          <h1 className="font-display text-2xl font-semibold text-primary md:text-3xl">Course workspace</h1>
        </div>
        <p className="max-w-sm text-xs text-muted-foreground">Role switching is a demo, not authorization. Only privacy-filtered themes are shown.</p>
      </div>
      <div role="tablist" aria-label="Instructor sections" className="flex gap-1 overflow-x-auto rounded-lg border border-border bg-card p-1 shadow-sm">
        {TABS.map((t, i) => {
          const Icon = t.icon; const sel = tab === t.id;
          return (
            <button key={t.id} ref={(el) => { refs.current[i] = el; }} id={`tab-${t.id}`} role="tab" type="button" aria-selected={sel} aria-controls={`panel-${t.id}`} tabIndex={sel ? 0 : -1}
              data-testid={`tab-${t.id}`} onClick={() => go(t.id)} onKeyDown={(e) => onKey(e, i)}
              className={cn('inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-none', sel ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
              <Icon className="h-4 w-4" />{t.label}
            </button>
          );
        })}
      </div>
      {TABS.map((t) => (
        <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={tab !== t.id} tabIndex={0} className="focus-visible:outline-none">
          {t.id === 'chat' ? <InstructorChat /> : t.id === 'files' ? <InstructorFiles /> : <InstructorReport active={tab === 'report'} />}
        </div>
      ))}
    </div>
  );
}
