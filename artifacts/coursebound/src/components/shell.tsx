import { type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useHealthCheck, getHealthCheckQueryKey } from '@workspace/api-client-react';
import { useAuth } from '@workspace/auth-web';
import { useClassroomAccess } from '@/lib/classroom-access';
import { BookOpen, FolderOpen, GraduationCap, LogIn, LogOut, MessagesSquare, ShieldCheck, Wifi, WifiOff, AlertTriangle, RotateCcw, Download, CheckCircle2, ChevronDown, CircleHelp, Eye, History, KeyRound, UserRound } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAppState } from '@/lib/app-state';
import { cn } from '@/lib/utils';
import { SharingWelcome } from '@/components/sharing-welcome';

function getNav(isInstructor: boolean) {
  return isInstructor
    ? [
        { href: '/', label: 'Workspace', icon: GraduationCap, id: 'workspace' },
        { href: '/classroom', label: 'Student questions', icon: MessagesSquare, id: 'classroom' },
        { href: '/files', label: 'Files', icon: FolderOpen, id: 'files' },
        { href: '/materials', label: 'Handout', icon: BookOpen, id: 'materials' },
      ]
    : [
        { href: '/', label: 'Workspace', icon: GraduationCap, id: 'workspace' },
        { href: '/materials', label: 'Handout', icon: BookOpen, id: 'materials' },
        { href: '/classroom', label: 'Class Q&A', icon: MessagesSquare, id: 'classroom' },
        { href: '/privacy', label: 'Privacy', icon: ShieldCheck, id: 'privacy' },
      ];
}

function AccountButton() {
  const { isAuthenticated, isLoading, login, logout, user, error, isBusy } = useAuth();
  const { mode } = useAppState();
  const { role } = useClassroomAccess();
  if (mode !== 'online') return null;
  if (isLoading) return <span className="h-7 w-16 animate-pulse rounded-md bg-muted" />;
  if (!isAuthenticated || !user) {
    return (
      <span className="inline-flex items-center gap-2 text-xs">
        {error && user && <span data-testid="text-auth-error" className="max-w-[16rem] text-destructive">{error}</span>}
        <button data-testid="button-header-login" onClick={login} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 font-semibold text-foreground hover:border-primary"><LogIn className="h-3.5 w-3.5" />Sign in</button>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <Link href="/account/password" data-testid="text-header-user" title="Change password" className="hidden items-center gap-1.5 rounded-md px-1.5 py-1 text-muted-foreground hover:text-foreground lg:inline-flex">
        <span className="font-mono text-foreground">{user.andrewId}</span>{role && <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] uppercase tracking-wider">{role === 'instructor' ? 'Professor' : 'Student'}</span>}
      </Link>
      {error && <span role="alert" data-testid="text-logout-error" className="max-w-[16rem] text-destructive">{error}</span>}
      <button data-testid="button-logout" disabled={isBusy} onClick={() => void logout()} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 font-semibold text-foreground hover:border-primary disabled:opacity-60"><LogOut className="h-3.5 w-3.5" />Log out</button>
    </span>
  );
}

function HealthDot({ quiet = false }: { quiet?: boolean }) {
  const { mode, local } = useAppState();
  const health = useHealthCheck({ query: { queryKey: getHealthCheckQueryKey(), refetchInterval: 15000, retry: false, enabled: mode === 'online' } });
  let label = 'Checking server';
  let tone = 'bg-[hsl(var(--chart-4))]';
  if (mode === 'offline') { label = 'Server not used'; tone = 'bg-muted-foreground/50'; }
  else if (health.isError) { label = 'Server unreachable'; tone = 'bg-destructive'; }
  else if (health.data) { label = local ? 'Server reachable, in fallback' : 'Server connected'; tone = local ? 'bg-[hsl(var(--chart-4))]' : 'bg-[hsl(var(--sage))]'; }
  // Teachers only need to notice connectivity when something is wrong.
  if (quiet && mode === 'online' && !health.isError && !(health.data && local)) {
    return <span data-testid="status-health" className="sr-only">{label}</span>;
  }
  return (
    <span data-testid="status-health" className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <span className="relative flex h-2 w-2">
        {mode === 'online' && !health.isError && <span className={cn('absolute inline-flex h-full w-full rounded-full opacity-50 animate-ping', tone)} />}
        <span className={cn('relative inline-flex h-2 w-2 rounded-full', tone)} />
      </span>
      {label}
    </span>
  );
}

function ModeSwitch() {
  const { mode, setMode, clearFallback } = useAppState();
  return (
    <div role="radiogroup" aria-label="Data mode" className="relative grid grid-cols-2 rounded-full border border-border bg-card p-1 text-xs font-semibold">
      <span
        aria-hidden
        className={cn('absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full bg-primary transition-transform duration-300 ease-out', mode === 'offline' ? 'translate-x-[calc(100%+0px)] left-1 bg-accent' : 'left-1')}
      />
      <button data-testid="button-mode-online" role="radio" aria-checked={mode === 'online'} onClick={() => { setMode('online'); clearFallback(); }}
        className={cn('relative z-10 flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 transition-colors', mode === 'online' ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
        <Wifi className="h-3.5 w-3.5" /> Online
      </button>
      <button data-testid="button-mode-offline" role="radio" aria-checked={mode === 'offline'} onClick={() => setMode('offline')}
        className={cn('relative z-10 flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 transition-colors', mode === 'offline' ? 'text-accent-foreground' : 'text-muted-foreground hover:text-foreground')}>
        <WifiOff className="h-3.5 w-3.5" /> Offline Demo
      </button>
    </div>
  );
}

const menuTrigger = 'inline-flex min-h-9 items-center gap-1.5 rounded-full border border-transparent px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:border-border hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:border-border data-[state=open]:bg-card data-[state=open]:text-foreground';
const menuItem = 'cursor-pointer gap-2 rounded-md px-2.5 py-2 text-sm';

/** Teacher-only: Offline Demo, the read-only sample and privacy grouped behind one labelled entry. */
function HelpMenu() {
  const { mode, setMode, clearFallback } = useAppState();
  const [, setLocation] = useLocation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger data-testid="button-help-menu" className={menuTrigger}>
        <CircleHelp className="h-4 w-4" />Help &amp; demo<ChevronDown className="h-3.5 w-3.5 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 rounded-xl p-1.5">
        <DropdownMenuLabel className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-muted-foreground">Data mode</DropdownMenuLabel>
        <DropdownMenuItem data-testid="button-mode-online" className={menuItem} disabled={mode === 'online'} onSelect={() => { setMode('online'); clearFallback(); }}>
          <Wifi className="h-4 w-4" /><span className="flex-1">Online, real course data</span>{mode === 'online' && <CheckCircle2 className="h-4 w-4 text-primary" />}
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="button-mode-offline" className={menuItem} onSelect={() => setMode('offline')}>
          <WifiOff className="h-4 w-4" />
          <span className="flex-1"><span className="block">Switch to Offline Demo</span><span className="block text-xs text-muted-foreground">Bundled handout only. Teacher tools pause.</span></span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem data-testid="link-menu-instructor-preview" className={menuItem} onSelect={() => setLocation('/instructor-preview')}>
          <Eye className="h-4 w-4" />Read-only sample tour
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="link-nav-privacy" className={menuItem} onSelect={() => setLocation('/privacy')}>
          <ShieldCheck className="h-4 w-4" />Privacy and student data
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Teacher-only account menu: identity, password, own private topics, logout. */
function AccountMenu() {
  const { isAuthenticated, isLoading, logout, user, error, isBusy } = useAuth();
  const [, setLocation] = useLocation();
  if (isLoading) return <span className="h-8 w-24 animate-pulse rounded-full bg-muted" />;
  if (!isAuthenticated || !user) return <AccountButton />;
  return (
    <span className="inline-flex items-center gap-2">
      {error && <span role="alert" data-testid="text-logout-error" className="max-w-[16rem] text-xs text-destructive">{error}</span>}
      <DropdownMenu>
        <DropdownMenuTrigger data-testid="button-account-menu" className={menuTrigger}>
          <UserRound className="h-4 w-4" /><span data-testid="text-header-user" className="font-mono text-foreground">{user.andrewId}</span><ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72 rounded-xl p-1.5">
          <DropdownMenuLabel className="px-2.5 py-2 font-normal">
            <span className="block text-sm font-semibold text-foreground">{user.andrewId}</span>
            <span className="block text-xs text-muted-foreground">Professor account</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem data-testid="link-change-password" className={menuItem} onSelect={() => setLocation('/account/password')}>
            <KeyRound className="h-4 w-4" />Change password
          </DropdownMenuItem>
          <DropdownMenuItem data-testid="link-own-tutor-topics" className={menuItem} onSelect={() => setLocation('/?topics=1')}>
            <History className="h-4 w-4" /><span className="flex-1"><span className="block">My private tutor topics</span><span className="block text-xs text-muted-foreground">Your own study chats, not student data</span></span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem data-testid="button-logout" className={menuItem} disabled={isBusy} onSelect={() => void logout()}>
            <LogOut className="h-4 w-4" />Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const { isInstructor } = useClassroomAccess();
  const { mode, fallbackReason, clearFallback, setMode, offlineReady, prepareOffline, preparing } = useAppState();
  const NAV = getNav(isInstructor);
  // Role is fail-closed and disappears offline, so offline always falls back to the full mode switch.
  const teacher = isInstructor && mode === 'online';
  return (
    <div className="min-h-[100dvh] bg-background">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 md:px-8">
          <Link href="/" data-testid="link-home" className="group flex items-baseline gap-2">
            <span aria-hidden className="grid h-7 w-7 place-items-center self-center rounded-lg bg-primary font-display text-sm font-semibold text-primary-foreground transition-transform group-hover:-rotate-6">C</span>
            <span className="font-display text-xl font-semibold text-foreground">CourseBound</span>
          </Link>
          <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-x-3 gap-y-2">
            {teacher ? (
              <>
                <HealthDot quiet />
                <HelpMenu />
                <AccountMenu />
              </>
            ) : (
              <>
                <HealthDot />
                <ModeSwitch />
                <AccountButton />
              </>
            )}
          </div>
          <nav aria-label="Main navigation" className="order-3 grid w-full lg:order-none lg:w-auto min-w-0 auto-rows-fr grid-cols-2 gap-1 overflow-visible sm:flex sm:flex-wrap sm:items-center">
            {NAV.map((n) => {
              const active = n.href === '/' ? loc === '/' || (isInstructor && loc === '/instructor') : loc.startsWith(n.href);
              const nc = teacher
                ? cn('relative flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-full px-3.5 py-2 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:justify-start sm:whitespace-nowrap', active ? 'bg-primary text-primary-foreground font-semibold shadow-sm' : 'text-foreground/75 hover:bg-secondary hover:text-foreground')
                : null;
              return (
                <Link key={n.id} href={n.href} data-testid={`link-nav-${n.id}`} aria-current={active ? 'page' : undefined}
                  className={nc ?? cn('relative flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm transition-colors sm:justify-start sm:whitespace-nowrap sm:rounded-full sm:min-h-9 sm:py-1.5', active ? 'bg-secondary text-primary font-semibold' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60')}>
                  <n.icon className="h-4 w-4 shrink-0" />{n.label}
                                  </Link>
              );
            })}
          </nav>
        </div>
        {mode === 'online' && fallbackReason && (
          <div data-testid="banner-fallback" className="border-t border-accent/40 bg-accent/10">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2 text-sm md:px-8">
              <AlertTriangle className="h-4 w-4 text-accent" />
              <span><strong>Fallback mode.</strong> The server request failed ({fallbackReason}). You are now using the bundled offline handout and prewritten replies, not AI.</span>
              <div className="ml-auto flex gap-2">
                <button data-testid="button-retry-online" onClick={clearFallback} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground transition active:scale-95"><RotateCcw className="h-3 w-3" />Retry online</button>
                <button data-testid="button-stay-offline" onClick={() => setMode('offline')} className="rounded-md border border-border bg-card px-3 py-1 text-xs font-semibold transition active:scale-95">Switch to Offline Demo</button>
              </div>
            </div>
          </div>
        )}
        {mode === 'offline' && (
          <div data-testid="banner-offline" className="border-t border-accent/30 bg-accent/[0.07]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2 text-sm text-foreground/85 md:px-8">
              <WifiOff className="h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1"><strong className="text-accent">Offline Demo.</strong> Bundled handout and prewritten Socratic replies only. Nothing is sent to the server; any sharing is simulated in this browser.</span>
              <button data-testid="button-banner-go-online" onClick={() => { setMode('online'); clearFallback(); }} className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-3 py-1 text-xs font-semibold transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"><Wifi className="h-3.5 w-3.5" />Return to Online</button>
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-10">{children}</main>
      <SharingWelcome />
      <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-3 border-t border-border/70 px-4 pb-10 pt-5 text-xs text-muted-foreground md:px-8">
        <span className="flex items-center gap-2">
              {offlineReady && (
                <span data-testid="status-offline-ready" className="inline-flex items-center gap-1 text-[hsl(var(--sage))]"><CheckCircle2 className="h-3.5 w-3.5" />Offline ready ({offlineReady.ok} files, {offlineReady.at})</span>
              )}
              <button data-testid="button-prepare-offline" onClick={prepareOffline} disabled={preparing}
                className="inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-0.5 font-medium text-foreground transition hover:border-primary disabled:opacity-60">
                <Download className="h-3 w-3" />{preparing ? 'Caching...' : offlineReady ? 'Refresh cache' : 'Prepare offline'}
              </button>
            </span>
      </footer>
    </div>
  );
}
