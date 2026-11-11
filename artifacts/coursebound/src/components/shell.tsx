import { type ReactNode } from 'react';
import { Link, useLocation } from 'wouter';
import { useHealthCheck, getHealthCheckQueryKey } from '@workspace/api-client-react';
import { useAuth } from '@workspace/auth-web';
import { useClassroomAccess } from '@/lib/classroom-access';
import { BookOpen, GraduationCap, LogIn, LogOut, MessagesSquare, Presentation, ShieldCheck, Wifi, WifiOff, AlertTriangle, RotateCcw, Download, CheckCircle2 } from 'lucide-react';
import { useAppState } from '@/lib/app-state';
import { cn } from '@/lib/utils';

function useNav() {
  const { isInstructor } = useClassroomAccess();
  return isInstructor
    ? [
        { href: '/instructor', label: 'Instructor', icon: Presentation, id: 'instructor' },
        { href: '/classroom', label: 'Student questions', icon: MessagesSquare, id: 'classroom' },
        { href: '/', label: 'Workspace', icon: GraduationCap, id: 'workspace' },
        { href: '/materials', label: 'Handout', icon: BookOpen, id: 'materials' },
        { href: '/privacy', label: 'Privacy', icon: ShieldCheck, id: 'privacy' },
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

function HealthDot() {
  const { mode, local } = useAppState();
  const health = useHealthCheck({ query: { queryKey: getHealthCheckQueryKey(), refetchInterval: 15000, retry: false, enabled: mode === 'online' } });
  let label = 'Checking server';
  let tone = 'bg-[hsl(var(--chart-4))]';
  if (mode === 'offline') { label = 'Server not used'; tone = 'bg-muted-foreground/50'; }
  else if (health.isError) { label = 'Server unreachable'; tone = 'bg-destructive'; }
  else if (health.data) { label = local ? 'Server reachable, in fallback' : 'Server connected'; tone = local ? 'bg-[hsl(var(--chart-4))]' : 'bg-[hsl(var(--sage))]'; }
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

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const { mode, fallbackReason, clearFallback, setMode, offlineReady, prepareOffline, preparing } = useAppState();
  const NAV = useNav();
  return (
    <div className="grain min-h-[100dvh] bg-background paper-grid">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 md:px-8">
          <Link href="/" data-testid="link-home" className="group flex items-baseline gap-2">
            <span className="font-display text-2xl font-semibold text-primary">CourseBound</span>
            <span className="text-[11px] uppercase tracking-[0.2em] text-accent transition-transform group-hover:translate-x-0.5">Socratic Edition</span>
          </Link>
          <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-x-3 gap-y-2">
            <HealthDot />
            <ModeSwitch />
            <AccountButton />
          </div>
          <nav aria-label="Main navigation" className="order-3 grid w-full min-w-0 auto-rows-fr grid-cols-2 gap-1 overflow-visible sm:flex sm:flex-wrap sm:items-center">
            {NAV.map((n) => {
              const active = n.href === '/' ? loc === '/' : loc.startsWith(n.href);
              return (
                <Link key={n.id} href={n.href} data-testid={`link-nav-${n.id}`} aria-current={active ? 'page' : undefined}
                  className={cn('relative flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm transition-colors sm:justify-start sm:whitespace-nowrap', active ? 'text-primary font-semibold' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60')}>
                  <n.icon className="h-4 w-4 shrink-0" />{n.label}
                  {active && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" />}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="border-t border-border/60 bg-secondary/40">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5 text-xs text-muted-foreground md:px-8">
            <span className="ml-auto flex items-center gap-2">
              {offlineReady ? (
                <span data-testid="status-offline-ready" className="inline-flex items-center gap-1 text-[hsl(var(--sage))]"><CheckCircle2 className="h-3.5 w-3.5" />Offline ready ({offlineReady.ok} files, {offlineReady.at})</span>
              ) : (
                <span data-testid="status-offline-ready">Not yet prepared for reload without network</span>
              )}
              <button data-testid="button-prepare-offline" onClick={prepareOffline} disabled={preparing}
                className="inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-0.5 font-medium text-foreground transition hover:border-primary disabled:opacity-60">
                <Download className="h-3 w-3" />{preparing ? 'Caching...' : offlineReady ? 'Refresh cache' : 'Prepare offline'}
              </button>
            </span>
          </div>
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
            <div className="mx-auto max-w-7xl px-4 py-1.5 text-xs text-foreground/80 md:px-8">
              <strong className="text-accent">Offline Demo.</strong> Bundled handout and prewritten Socratic replies only. Nothing is sent to the server; any sharing is simulated in this browser.
            </div>
          </div>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-10">{children}</main>
      <footer className="mx-auto max-w-7xl px-4 pb-10 text-xs text-muted-foreground md:px-8">
        CourseBound only includes materials approved by real faculty.
      </footer>
    </div>
  );
}
