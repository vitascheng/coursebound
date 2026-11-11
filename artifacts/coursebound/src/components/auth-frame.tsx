import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'wouter';
import { AlertTriangle, Eye, EyeOff, WifiOff } from 'lucide-react';
import { useAppState } from '@/lib/app-state';
import { cn } from '@/lib/utils';
import authPortrait from '@/assets/auth-portrait.png';

export function AuthFrame({ eyebrow, title, lede, margin, children, footer, testId }: {
  eyebrow: string; title: string; lede: string; margin: ReactNode; children: ReactNode; footer?: ReactNode; testId: string;
}) {
  return (
    <div data-testid={testId} className="grain paper-grid min-h-[100dvh] bg-background">
      <div className="mx-auto grid min-h-[100dvh] max-w-6xl md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <aside className="relative hidden overflow-hidden bg-primary px-10 py-12 text-primary-foreground md:flex md:flex-col">
          <Link href="/" data-testid="link-auth-home" className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-semibold">CourseBound</span>
            <span className="text-[11px] uppercase tracking-[0.2em] text-[hsl(var(--accent))] brightness-125">Socratic Edition</span>
          </Link>
          <figure className="relative my-8 aspect-[19/20] w-full max-w-[22rem] shrink-0 self-center overflow-hidden rounded-sm xl:mt-[clamp(3.5rem,8dvh,6rem)] xl:mb-2">
            {/* This narrower crop preserves the source's full height; only the
                sides are cropped, with the person kept in the right-hand frame. */}
            <img
              src={authPortrait}
              alt="Portrait on a university lawn"
              width={360}
              height={240}
              fetchPriority="high"
              decoding="async"
              className="h-full w-full object-cover object-right"
              data-testid="image-auth-portrait"
            />
          </figure>
          <div className="relative mt-auto space-y-6">
            <span aria-hidden className="absolute -left-6 -top-24 font-display text-[11rem] leading-none text-primary-foreground/[0.06] select-none">&#8704;</span>
            <div className="relative border-l-2 border-[hsl(var(--accent))] pl-5 font-display text-lg leading-relaxed text-primary-foreground/90">{margin}</div>
            <p className="text-xs leading-relaxed text-primary-foreground/60">Your tutor conversations stay private. Only questions you deliberately post reach the class discussion.</p>
          </div>
        </aside>
        <main className="flex flex-col justify-center px-5 py-10 md:px-14">
          <Link href="/" className="mb-8 font-display text-2xl font-semibold text-primary md:hidden">CourseBound</Link>
          <div className="w-full max-w-md animate-in fade-in slide-in-from-bottom-2 duration-500">
            <p className="text-[11px] uppercase tracking-[0.22em] text-accent">{eyebrow}</p>
            <h1 className="mt-1 font-display text-4xl font-semibold leading-tight text-primary">{title}</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{lede}</p>
            <OfflineNotice />
            <div className="mt-7 rounded-xl border border-card-border bg-card p-6 shadow-[var(--shadow-md)] margin-rule">{children}</div>
            {footer && <div className="mt-6 text-sm text-muted-foreground">{footer}</div>}
          </div>
        </main>
      </div>
    </div>
  );
}

function OfflineNotice() {
  const { mode, setMode, clearFallback } = useAppState();
  if (mode !== 'offline') return null;
  return (
    <div data-testid="notice-auth-offline" className="mt-5 flex flex-wrap items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm">
      <WifiOff className="h-4 w-4 text-accent" />
      <span className="flex-1">Offline Demo sends nothing to the server, so accounts are unavailable.</span>
      <button data-testid="button-auth-go-online" onClick={() => { setMode('online'); clearFallback(); }} className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Switch to Online</button>
    </div>
  );
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-semibold uppercase tracking-[0.14em] text-foreground/80">{label}</label>
      {children}
      {error ? <p id={`${id}-error`} className="text-xs text-destructive">{error}</p> : hint ? <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

const inputCls = 'w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/25 disabled:opacity-60';

export function TextInput(props: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const { invalid, className, ...rest } = props;
  return <input {...rest} aria-invalid={invalid || undefined} className={cn(inputCls, invalid && 'border-destructive', className)} />;
}

export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const [show, setShow] = useState(false);
  const { invalid, className, ...rest } = props;
  return (
    <div className="relative">
      <input {...rest} type={show ? 'text' : 'password'} aria-invalid={invalid || undefined} className={cn(inputCls, 'pr-10', invalid && 'border-destructive', className)} />
      <button type="button" tabIndex={-1} onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="alert" data-testid="text-auth-error" className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/[0.06] p-3 text-sm text-destructive"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{message}</p>;
}

export function SubmitButton({ busy, children, disabled, testId }: { busy: boolean; children: ReactNode; disabled?: boolean; testId: string }) {
  return (
    <button type="submit" data-testid={testId} disabled={busy || disabled} className="relative w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition active:scale-[0.98] disabled:opacity-60">
      {busy ? <span className="inline-flex items-center gap-1">Working<span className="dot-pulse">.</span><span className="dot-pulse [animation-delay:150ms]">.</span><span className="dot-pulse [animation-delay:300ms]">.</span></span> : children}
    </button>
  );
}

export const ANDREW_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
export function andrewIdError(v: string): string | null {
  const t = v.trim();
  if (!t) return 'Enter your Andrew ID.';
  if (t.length > 32) return 'Andrew IDs are at most 32 characters.';
  if (!ANDREW_RE.test(t)) return 'Use letters, digits, dot, underscore or hyphen, starting with a letter or digit.';
  return null;
}
