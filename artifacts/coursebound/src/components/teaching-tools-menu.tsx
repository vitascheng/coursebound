import { ChevronDown, ClipboardList, FileBarChart, MessagesSquare, NotebookPen } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export const TEACHING_TOOLS = [
  { id: 'chat', label: 'Ask about your class', icon: MessagesSquare },
  { id: 'report', label: 'Weekly report', icon: FileBarChart },
  { id: 'recitation', label: 'Recitation plan', icon: ClipboardList },
  { id: 'quiz', label: 'Quiz', icon: NotebookPen },
] as const;
export type TeachingToolId = (typeof TEACHING_TOOLS)[number]['id'];

/** Shared presentation only; live tools and the fictional preview own their separate state. */
export function TeachingToolsMenu({ selected, onSelect, preview = false }: {
  selected: TeachingToolId; onSelect: (id: TeachingToolId) => void; preview?: boolean;
}) {
  const current = TEACHING_TOOLS.find((t) => t.id === selected)!;
  const prefix = preview ? 'tab-preview-' : 'tab-';
  return <nav aria-label={preview ? 'Sample workspace tools' : 'Workspace tools'} className="flex flex-wrap items-center gap-2 border-b border-border pb-4">
    <button type="button" aria-pressed={selected === 'chat'} data-testid={`${prefix}chat`} onClick={() => onSelect('chat')} className={cn('inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', selected === 'chat' ? 'bg-secondary text-primary' : 'text-muted-foreground')}>
      <MessagesSquare className="h-4 w-4" />Ask about your class
    </button>
    <DropdownMenu>
      <DropdownMenuTrigger data-testid={preview ? 'button-preview-teaching-tools' : 'button-teaching-tools'} className={cn('inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', selected !== 'chat' ? 'bg-secondary text-primary' : 'text-muted-foreground')}>
        Teaching tools{selected !== 'chat' && <span className="font-normal">· {current.label}</span>}<ChevronDown className="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56 rounded-xl p-1.5">
        {TEACHING_TOOLS.slice(1).map(({ id, label, icon: Icon }) => <DropdownMenuItem key={id} data-testid={`${prefix}${id}`} onSelect={() => onSelect(id)} className="min-h-10 gap-2 px-3 text-sm"><Icon className="h-4 w-4" />{label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  </nav>;
}
