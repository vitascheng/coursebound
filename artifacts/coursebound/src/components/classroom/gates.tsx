import { type ReactNode } from 'react';
import { Link } from 'wouter';
import { Eye, KeyRound, LogIn, RotateCcw, WifiOff } from 'lucide-react';
import { useAuth } from '@workspace/auth-web';
import { useAppState } from '@/lib/app-state';
import { useClassroomAccess } from '@/lib/classroom-access';

export function GateCard({ eyebrow, title, children, testId }: { eyebrow: string; title: string; children: ReactNode; testId: string }) {
  return (
    <div data-testid={testId} className="mx-auto max-w-xl rounded-xl border border-card-border bg-card p-8 shadow-sm margin-rule">
      <p className="text-[11px] uppercase tracking-[0.2em] text-accent">{eyebrow}</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-primary">{title}</h1>
      <div className="mt-4 space-y-4 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </div>
  );
}

/** Discoverable link to the public, static, read-only preview. Not a permission. */
export function PreviewLink() {
  return <Link href="/instructor-preview" data-testid="link-instructor-preview" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"><Eye className="h-3.5 w-3.5" />Read-only instructor preview (sample data)</Link>;
}

export function GateSkeleton() {
  return (
    <div data-testid="status-access-loading" className="mx-auto max-w-xl space-y-3 rounded-xl border border-card-border bg-card p-8">
      <div className="h-3 w-24 animate-pulse rounded bg-muted" />
      <div className="h-8 w-2/3 animate-pulse rounded bg-muted" />
      <div className="h-3 w-full animate-pulse rounded bg-muted" />
      <div className="h-3 w-5/6 animate-pulse rounded bg-muted" />
    </div>
  );
}

export function LoginGate({ title, reason, preview = false }: { title: string; reason: string; preview?: boolean }) {
  const { login, error, refresh } = useAuth();
  return (
    <GateCard eyebrow="Sign-in required" title={title} testId="gate-login">
      <p>{reason}</p>
      {error && <p className="text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button data-testid="button-login" onClick={login} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition active:scale-95"><LogIn className="h-4 w-4" />Sign in with Andrew ID</button>
        {error && <button data-testid="button-retry-auth" onClick={() => void refresh()} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground"><RotateCcw className="h-4 w-4" />Retry</button>}
      </div>
      {preview && <PreviewLink />}
    </GateCard>
  );
}

export function OfflineGate({ title, preview = false }: { title: string; preview?: boolean }) {
  const { setMode, clearFallback } = useAppState();
  return (
    <GateCard eyebrow="Offline Demo" title={title} testId="gate-offline">
      <p className="flex gap-2"><WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" />This page needs the server. Offline Demo never loads shared records and cannot post anything. Your offline handout and private tutor remain available.</p>
      <button data-testid="button-go-online" onClick={() => { setMode('online'); clearFallback(); }} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition active:scale-95">Switch to Online</button>
      {preview && <div><PreviewLink /></div>}
    </GateCard>
  );
}

export function AccessErrorGate({ preview = false }: { preview?: boolean }) {
  const { retry } = useClassroomAccess();
  return (
    <GateCard eyebrow="Could not verify" title="Your course role could not be checked." testId="gate-access-error">
      <p>Nothing shared is shown until the server confirms who you are. This does not affect your private study workspace.</p>
      <button data-testid="button-retry-access" onClick={retry} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><RotateCcw className="h-4 w-4" />Retry</button>
      {preview && <div><PreviewLink /></div>}
    </GateCard>
  );
}

export function AccountIdCard({ compact = false }: { compact?: boolean }) {
  const { userId, role, displayName } = useClassroomAccess();
  if (!userId) return null;
  return (
    <div data-testid="card-account" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
      <KeyRound className="h-3.5 w-3.5 shrink-0 text-accent" />
      <span>Signed in as <strong data-testid="text-display-name" className="font-mono text-foreground">{displayName ?? '...'}</strong></span>
      {role && <span data-testid="text-account-role" className="rounded-full bg-secondary px-2 py-0.5 font-medium text-foreground">{role === 'instructor' ? 'Professor' : 'Student'}</span>}
      {!compact && <Link href="/account/password" data-testid="link-change-password" className="ml-auto font-medium text-primary hover:underline">Change password</Link>}
    </div>
  );
}
