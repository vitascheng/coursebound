import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, BookOpen, Eye, FolderOpen, GraduationCap, LogIn, MessagesSquare } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SampleChat, SampleFiles, SampleHandout, SampleQuestions, SampleQuiz, SampleRecitation, SampleReport } from '@/components/instructor-preview-samples';
import { TEACHING_TOOLS as TOOLS, TeachingToolsMenu, type TeachingToolId as ToolId } from '@/components/teaching-tools-menu';

/* Mirrors the real teacher structure: Workspace (chat + Teaching tools) and Files as a separate area. */
const VIEWS = [
  { id: 'workspace', label: 'Workspace', icon: GraduationCap },
  { id: 'questions', label: 'Student questions', icon: MessagesSquare },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'handout', label: 'Handout', icon: BookOpen },
] as const;
type ViewId = (typeof VIEWS)[number]['id'];

function useRoving<T extends string>(ids: readonly T[], set: (id: T) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    let j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % ids.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + ids.length) % ids.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = ids.length - 1;
    if (j < 0) return;
    e.preventDefault(); set(ids[j]); refs.current[j]?.focus();
  };
  return { refs, onKey };
}

/** Public read-only preview. Static fixtures only: not an account, not authorization. */
export default function InstructorPreviewPage() {
  const [view, setView] = useState<ViewId>('workspace');
  const [tool, setTool] = useState<ToolId>('chat');
  const v = useRoving<ViewId>(VIEWS.map((x) => x.id), setView);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div role="note" data-testid="banner-preview-disclosure" className="flex gap-3 rounded-lg border border-accent/50 bg-accent/10 px-4 py-3 text-sm leading-relaxed">
        <Eye className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p><strong className="text-accent">Read-only sample tour with fictional data.</strong> Every example below is invented and static. This preview is not a teacher account and grants no permissions. It never loads real classroom records or teaching history, sends teaching requests, or exports anything. Normal account and connectivity checks may still run.</p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-primary md:text-4xl">What teachers see</h1>
          <p className="mt-2 max-w-2xl text-base text-muted-foreground">Explore the four teaching areas using fictional samples. No changes made here can reach students.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href="/" data-testid="link-preview-workspace" className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 font-medium text-foreground transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><ArrowLeft className="h-4 w-4" />Back to workspace</Link>
          <Link href="/instructor" data-testid="link-preview-signin" className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><LogIn className="h-4 w-4" />Real teacher sign-in</Link>
        </div>
      </div>

      <div role="tablist" aria-label="Sample areas" className="flex flex-wrap gap-1 rounded-2xl border border-border bg-card p-1 sm:rounded-full">
        {VIEWS.map((x, i) => {
          const Icon = x.icon; const sel = view === x.id;
          return (
            <button key={x.id} ref={(el) => { v.refs.current[i] = el; }} id={`pview-${x.id}`} role="tab" type="button" aria-selected={sel} aria-controls={`pviewpanel-${x.id}`} tabIndex={sel ? 0 : -1}
              data-testid={`tab-preview-view-${x.id}`} onClick={() => setView(x.id)} onKeyDown={(e) => v.onKey(e, i)}
              className={cn('inline-flex min-h-9 items-center gap-2 rounded-full px-4 py-1.5 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', sel ? 'bg-primary font-semibold text-primary-foreground' : 'text-foreground/70 hover:text-foreground')}>
              <Icon className="h-4 w-4" />{x.label}
            </button>
          );
        })}
      </div>

      <div id="pviewpanel-workspace" role="tabpanel" aria-labelledby="pview-workspace" hidden={view !== 'workspace'} className="space-y-5">
        <TeachingToolsMenu preview selected={tool} onSelect={setTool} />
        {TOOLS.map((x) => (
          <section key={x.id} id={`ppanel-${x.id}`} aria-label={`Sample ${x.label}`} hidden={tool !== x.id} className="fade-up focus-visible:outline-none">
            {view === 'workspace' && tool === x.id && (x.id === 'chat' ? <SampleChat /> : x.id === 'report' ? <SampleReport /> : x.id === 'recitation' ? <SampleRecitation /> : <SampleQuiz />)}
          </section>
        ))}
      </div>

      <div id="pviewpanel-files" role="tabpanel" aria-labelledby="pview-files" hidden={view !== 'files'} data-testid="tab-preview-files-panel" className="fade-up">
        {view === 'files' && <SampleFiles />}
      </div>
      <div id="pviewpanel-questions" role="tabpanel" aria-labelledby="pview-questions" hidden={view !== 'questions'} className="fade-up">{view === 'questions' && <SampleQuestions />}</div>
      <div id="pviewpanel-handout" role="tabpanel" aria-labelledby="pview-handout" hidden={view !== 'handout'} className="fade-up">{view === 'handout' && <SampleHandout />}</div>
    </div>
  );
}
