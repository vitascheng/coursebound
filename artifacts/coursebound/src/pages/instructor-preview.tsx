import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, ClipboardList, Eye, FileBarChart, FolderOpen, LogIn, MessagesSquare, NotebookPen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SampleChat, SampleFiles, SampleQuiz, SampleRecitation, SampleReport } from '@/components/instructor-preview-samples';

const TABS = [
  { id: 'chat', label: 'Chat', icon: MessagesSquare },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'report', label: 'Weekly report', icon: FileBarChart },
  { id: 'recitation', label: 'Recitation', icon: ClipboardList },
  { id: 'quiz', label: 'Quiz', icon: NotebookPen },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** Public read-only preview. Static fixtures only: not an account, not authorization. */
export default function InstructorPreviewPage() {
  const [tab, setTab] = useState<TabId>('chat');
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    let j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = TABS.length - 1;
    if (j < 0) return;
    e.preventDefault(); setTab(TABS[j].id); refs.current[j]?.focus();
  };

  return (
    <div className="space-y-4">
      <div role="note" data-testid="banner-preview-disclosure" className="flex gap-3 rounded-lg border border-accent/50 bg-accent/10 px-4 py-3 text-sm">
        <Eye className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p><strong className="uppercase tracking-wider text-accent">Read-only · Sample data.</strong> Every example below is fictional and static. This preview is not a teacher account and grants no permissions. It never loads real classroom records or teaching history, or sends teaching requests. Normal account and connectivity checks may still run.</p>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Instructor preview</p>
          <h1 className="font-display text-2xl font-semibold text-primary md:text-3xl">What the course workspace looks like</h1>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <Link href="/" data-testid="link-preview-workspace" className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1.5 font-semibold text-foreground hover:border-primary"><ArrowLeft className="h-3.5 w-3.5" />Back to workspace</Link>
          <Link href="/instructor" data-testid="link-preview-signin" className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground"><LogIn className="h-3.5 w-3.5" />Real teacher sign-in</Link>
        </div>
      </div>
      <div role="tablist" aria-label="Instructor preview sections" className="flex gap-1 overflow-x-auto rounded-lg border border-border bg-card p-1 shadow-sm">
        {TABS.map((t, i) => {
          const Icon = t.icon; const sel = tab === t.id;
          return (
            <button key={t.id} ref={(el) => { refs.current[i] = el; }} id={`ptab-${t.id}`} role="tab" type="button" aria-selected={sel} aria-controls={`ppanel-${t.id}`} tabIndex={sel ? 0 : -1}
              data-testid={`tab-preview-${t.id}`} onClick={() => setTab(t.id)} onKeyDown={(e) => onKey(e, i)}
              className={cn('inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-none', sel ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
              <Icon className="h-4 w-4" />{t.label}
            </button>
          );
        })}
      </div>
      {TABS.map((t) => (
        <div key={t.id} id={`ppanel-${t.id}`} role="tabpanel" aria-labelledby={`ptab-${t.id}`} hidden={tab !== t.id} tabIndex={0} className="focus-visible:outline-none">
          {tab === t.id && (t.id === 'chat' ? <SampleChat /> : t.id === 'files' ? <SampleFiles /> : t.id === 'report' ? <SampleReport /> : t.id === 'recitation' ? <SampleRecitation /> : <SampleQuiz />)}
        </div>
      ))}
    </div>
  );
}
