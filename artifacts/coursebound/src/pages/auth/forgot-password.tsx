import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearch } from 'wouter';
import { CheckCircle2, MailCheck } from 'lucide-react';
import { useAuth } from '@workspace/auth-web';
import { requestPasswordRecovery, verifyRecoveryCode, resetRecoveredPassword } from '@workspace/api-client-react';
import { useAppState } from '@/lib/app-state';
import { readReturnTo, withReturn } from '@/lib/return-to';
import { AuthFrame, Field, FormError, PasswordInput, SubmitButton, TextInput, andrewIdError } from '@/components/auth-frame';
import { cn } from '@/lib/utils';

const DOMAIN = 'andrew.cmu.edu';
const TIMEOUT_MS = 20000;
type Step = 'request' | 'code' | 'password' | 'done';

interface Failure { message: string; retryAfter: number | null; status: number | null }

/** Maps transport/API failures to honest copy. Never echoes request bodies. */
function describe(err: unknown, phase: 'request' | 'verify' | 'reset'): Failure {
  if (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
    return { message: 'The server did not answer in time. Nothing was confirmed; you can retry.', retryAfter: null, status: null };
  }
  const e = err as { status?: unknown; data?: unknown; headers?: unknown };
  const status = typeof e?.status === 'number' ? e.status : null;
  const serverMsg = e?.data && typeof e.data === 'object' && typeof (e.data as { error?: unknown }).error === 'string' ? (e.data as { error: string }).error.slice(0, 300) : null;
  let retryAfter: number | null = null;
  if (status === 429 && e.headers instanceof Headers) {
    const n = Number(e.headers.get('Retry-After'));
    retryAfter = Number.isFinite(n) && n > 0 ? Math.min(Math.ceil(n), 3600) : 60;
  }
  if (status === 429) return { message: serverMsg ?? 'Too many attempts. Please wait before trying again.', retryAfter: retryAfter ?? 60, status };
  if (status === 503) return { message: serverMsg ?? 'The mail service could not confirm delivery. Please retry later.', retryAfter: null, status };
  if (status === 403 && phase === 'reset') return { message: 'This reset authorization is no longer valid. Request a new code to continue.', retryAfter: null, status };
  if (status === 400 && phase === 'verify') return { message: serverMsg ?? 'That code is not valid or has expired.', retryAfter: null, status };
  if (status === null) return { message: 'Could not reach the server. Check your connection and retry.', retryAfter: null, status };
  return { message: serverMsg ?? 'Something went wrong. Please retry.', retryAfter: null, status };
}

function useTick(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);
  return now;
}

function secs(until: number | null, now: number) { return until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0; }
function mmss(s: number) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

export default function ForgotPasswordPage() {
  const auth = useAuth();
  const { mode } = useAppState();
  const returnTo = readReturnTo(useSearch());
  const offline = mode !== 'online';

  const [step, setStep] = useState<Step>('request');
  const [andrewId, setAndrewId] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [notice, setNotice] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [minLen, setMinLen] = useState<number>(8);
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [codeExpiresAt, setCodeExpiresAt] = useState<number | null>(null);
  const [tokenExpiresAt, setTokenExpiresAt] = useState<number | null>(null);
  const [blockedUntil, setBlockedUntil] = useState<number | null>(null);

  // Sensitive values held in refs only; never in URLs, storage, or query caches.
  const requestIdRef = useRef<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const epoch = useRef(0);
  const mounted = useRef(true);
  const ctrl = useRef<AbortController | null>(null);

  const abortInflight = () => { ctrl.current?.abort(); ctrl.current = null; };

  /** Drops the whole flow: aborts requests, invalidates stale responses, wipes secrets. */
  const wipe = useCallback((toStep: Step = 'request') => {
    epoch.current++;
    abortInflight();
    requestIdRef.current = null; tokenRef.current = null;
    setCode(''); setPw(''); setConfirm(''); setTouched(false); setPending(false);
    setCodeExpiresAt(null); setTokenExpiresAt(null); setCooldownUntil(null);
    setNotice(''); setSentTo('');
    setStep(toStep);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; epoch.current++; ctrl.current?.abort(); requestIdRef.current = null; tokenRef.current = null; };
  }, []);

  // Offline Demo: abort and clear everything.
  useEffect(() => { if (offline) { wipe('request'); setError(null); } }, [offline, wipe]);

  const now = useTick(step === 'code' || step === 'password' || !!blockedUntil);
  const cooldown = secs(cooldownUntil, now);
  const blocked = secs(blockedUntil, now);
  const codeLeft = secs(codeExpiresAt, now);
  const tokenLeft = secs(tokenExpiresAt, now);

  // Expiry clears secrets.
  useEffect(() => {
    if (step === 'code' && codeExpiresAt && codeLeft === 0) {
      epoch.current++; abortInflight(); requestIdRef.current = null; setCode(''); setPending(false);
      setError('This code has expired. Request a new one.');
    }
    if (step === 'password' && tokenExpiresAt && tokenLeft === 0) {
      wipe('request'); setError('The reset window expired. Request a new code to continue.');
    }
  }, [step, codeExpiresAt, codeLeft, tokenExpiresAt, tokenLeft, wipe]);
  useEffect(() => { if (blockedUntil && blocked === 0) setBlockedUntil(null); }, [blockedUntil, blocked]);

  const begin = () => {
    abortInflight();
    const c = new AbortController();
    ctrl.current = c;
    const timer = window.setTimeout(() => c.abort(new DOMException('Timed out', 'TimeoutError')), TIMEOUT_MS);
    const id = ++epoch.current;
    setPending(true); setError(null);
    const stale = () => !mounted.current || id !== epoch.current;
    const end = () => { window.clearTimeout(timer); if (ctrl.current === c) ctrl.current = null; };
    return { signal: c.signal, stale, end };
  };

  const fail = (f: Failure) => {
    setError(f.message);
    if (f.retryAfter) setBlockedUntil(Date.now() + f.retryAfter * 1000);
  };

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault(); setTouched(true);
    if (offline || pending || blocked > 0 || (step === 'code' && cooldown > 0) || andrewIdError(andrewId)) return;
    const id = andrewId.trim();
    // A new code invalidates any previous challenge and token.
    requestIdRef.current = null; tokenRef.current = null; setCode('');
    const r = begin();
    try {
      const ch = await requestPasswordRecovery({ andrewId: id }, { signal: r.signal });
      if (r.stale()) return;
      requestIdRef.current = ch.requestId;
      setSentTo(`${id.toLowerCase()}@${DOMAIN}`);
      setNotice(ch.message);
      setCodeExpiresAt(Date.now() + Math.max(0, ch.expiresInSeconds) * 1000);
      setCooldownUntil(Date.now() + Math.max(0, ch.resendAfterSeconds) * 1000);
      setTouched(false);
      setStep('code');
    } catch (err) {
      if (r.stale()) return;
      fail(describe(err, 'request'));
    } finally { r.end(); if (!r.stale()) setPending(false); }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true);
    const rid = requestIdRef.current;
    if (offline || pending || blocked > 0 || !rid || !/^[0-9]{6}$/.test(code)) return;
    const r = begin();
    try {
      const auth2 = await verifyRecoveryCode({ requestId: rid, code }, { signal: r.signal });
      if (r.stale() || requestIdRef.current !== rid) return;
      tokenRef.current = auth2.resetToken;
      setMinLen(auth2.passwordMinLength === 12 ? 12 : 8);
      setTokenExpiresAt(Date.now() + Math.max(0, auth2.expiresInSeconds) * 1000);
      setCode(''); setCodeExpiresAt(null); setTouched(false);
      setStep('password');
    } catch (err) {
      if (r.stale()) return;
      setCode('');
      fail(describe(err, 'verify'));
    } finally { r.end(); if (!r.stale()) setPending(false); }
  };

  const pwErr = !pw ? 'Enter a new password.' : pw.length < minLen ? `Use at least ${minLen} characters.` : pw.length > 128 ? 'Use at most 128 characters.' : null;
  const confirmErr = !confirm ? 'Repeat the new password.' : confirm !== pw ? 'The two passwords do not match.' : null;

  const reset = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true);
    const rid = requestIdRef.current; const tok = tokenRef.current;
    if (offline || pending || blocked > 0 || !rid || !tok || pwErr || confirmErr) return;
    const r = begin();
    try {
      await resetRecoveredPassword({ requestId: rid, resetToken: tok, newPassword: pw, confirmPassword: confirm }, { signal: r.signal });
      if (r.stale()) return;
      requestIdRef.current = null; tokenRef.current = null;
      setPw(''); setConfirm(''); setTokenExpiresAt(null);
      // Server revokes affected sessions; re-read our own session without signing out anyone else.
      try { await auth.refresh(); } catch { /* status shown below from auth state */ }
      if (r.stale()) return;
      setStep('done');
    } catch (err) {
      if (r.stale()) return;
      const f = describe(err, 'reset');
      setPw(''); setConfirm('');
      if (f.status === 403) { wipe('request'); }
      fail(f);
    } finally { r.end(); if (!r.stale()) setPending(false); }
  };

  const changeId = () => { wipe('request'); setError(null); };
  const locked = offline || pending;
  const idErr = touched && step === 'request' ? andrewIdError(andrewId) : null;
  const trimmedId = andrewId.trim();
  const stepIndex = step === 'request' ? 0 : step === 'code' ? 1 : 2;

  const titles: Record<Step, [string, string, string]> = {
    request: ['Recover access', 'Start from what you know.', 'Enter your Andrew ID. If an active CourseBound account matches, we email a six-digit code to its Andrew address.'],
    code: ['Recover access', 'Check your Andrew mail.', 'Enter the six-digit code from the email. It works once.'],
    password: ['Recover access', 'Choose a new password.', 'The code checked out. Set a password only you know.'],
    done: ['Recover access', 'Password replaced.', 'Sign in again with your new password. Other sessions for that account were signed out.'],
  };
  const [eyebrow, title, lede] = titles[step];

  return (
    <AuthFrame testId="page-forgot-password" eyebrow={eyebrow} title={title} lede={lede}
      margin={<>Suppose the password is lost. We construct a new one from a code only your inbox can witness. <em>Q.E.D.</em></>}
      footer={<>Remembered it? <Link href={withReturn('/login', returnTo)} data-testid="link-recovery-login" className="font-semibold text-primary underline-offset-4 hover:underline">Back to sign in</Link></>}>
      {step !== 'done' && (
        <ol aria-label="Recovery steps" className="mb-6 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
          {['Andrew ID', 'Code', 'Password'].map((l, i) => (
            <li key={l} data-testid={`status-recovery-step-${i + 1}`} aria-current={i === stepIndex ? 'step' : undefined} className={cn('flex items-center gap-2', i === stepIndex ? 'text-primary' : i < stepIndex ? 'text-[hsl(var(--sage))]' : 'text-muted-foreground/70')}>
              <span className={cn('inline-flex h-5 w-5 items-center justify-center rounded-full border text-[10px]', i === stepIndex ? 'border-primary bg-primary text-primary-foreground' : i < stepIndex ? 'border-[hsl(var(--sage))]' : 'border-border')}>{['i', 'ii', 'iii'][i]}</span>
              <span className="hidden sm:inline">{l}</span>
              {i < 2 && <span aria-hidden className="h-px w-5 bg-border" />}
            </li>
          ))}
        </ol>
      )}

      {step === 'request' && (
        <form onSubmit={sendCode} noValidate className="space-y-5">
          <Field id="recover-andrew" label="Andrew ID" error={idErr} hint="Codes go only to AndrewID@andrew.cmu.edu; no other email can be used.">
            <div className="flex items-stretch overflow-hidden rounded-md">
              <TextInput id="recover-andrew" data-testid="input-recovery-andrew-id" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={32}
                value={andrewId} invalid={!!idErr} disabled={locked} className="rounded-r-none"
                onChange={(e) => { setAndrewId(e.target.value); if (requestIdRef.current || tokenRef.current) wipe('request'); }} placeholder="e.g. mkhoury" />
              <span data-testid="text-recovery-domain" className="flex items-center rounded-r-md border border-l-0 border-input bg-muted px-3 font-mono text-xs text-muted-foreground">@{DOMAIN}</span>
            </div>
          </Field>
          <FormError message={error} />
          {blocked > 0 && <p data-testid="text-recovery-blocked" className="font-mono text-xs text-muted-foreground">Try again in {mmss(blocked)}.</p>}
          <SubmitButton testId="button-send-code" busy={pending} disabled={offline || blocked > 0}>Email me a code</SubmitButton>
          <p className="text-xs leading-relaxed text-muted-foreground">Active students and active instructors can both recover access here. Recovery cannot activate accounts or change roles: a reserved, inactive teacher account is not activated by this flow. Teacher accounts are set up by the course owner.</p>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={verify} noValidate className="space-y-5">
          <div data-testid="text-recovery-notice" className="flex gap-3 rounded-md border border-border bg-[hsl(var(--ink-soft))]/60 p-3 text-sm">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="space-y-1">
              <p>{notice || 'If an active account matches, a code is on its way.'}</p>
              <p className="text-xs text-muted-foreground">Address checked: <span className="font-mono text-foreground">{sentTo}</span>. Delivery is not guaranteed for unknown or inactive accounts.</p>
            </div>
          </div>
          <Field id="recover-code" label="Six-digit code" error={touched && !/^[0-9]{6}$/.test(code) ? 'Enter all six digits.' : null}
            hint={codeLeft > 0 ? `Expires in ${mmss(codeLeft)}.` : undefined}>
            <TextInput id="recover-code" data-testid="input-recovery-code" name="one-time-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]*" maxLength={6}
              value={code} disabled={locked || !requestIdRef.current} invalid={touched && !/^[0-9]{6}$/.test(code)}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="text-center font-mono text-2xl tracking-[0.6em]" placeholder="000000" />
          </Field>
          <FormError message={error} />
          {blocked > 0 && <p data-testid="text-code-blocked" className="font-mono text-xs text-muted-foreground">Try again in {mmss(blocked)}.</p>}
          <SubmitButton testId="button-verify-code" busy={pending} disabled={offline || blocked > 0 || !requestIdRef.current || code.length !== 6}>Verify code</SubmitButton>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button type="button" data-testid="button-resend-code" disabled={locked || cooldown > 0 || blocked > 0} onClick={() => void sendCode()}
              className="font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline">
              {cooldown > 0 ? `Send a new code in ${mmss(cooldown)}` : blocked > 0 ? `Wait ${mmss(blocked)}` : 'Send a new code'}
            </button>
            <button type="button" data-testid="button-change-andrew-id" disabled={pending} onClick={changeId} className="font-semibold text-muted-foreground hover:text-foreground hover:underline">
              Use a different Andrew ID
            </button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={reset} noValidate className="space-y-5">
          <input type="text" name="username" autoComplete="username" value={trimmedId} readOnly hidden />
          <Field id="recover-new" label="New password" error={touched ? pwErr : null} hint={`${minLen} to 128 characters.`}>
            <PasswordInput id="recover-new" data-testid="input-recovery-new-password" autoComplete="new-password" maxLength={128} value={pw} invalid={touched && !!pwErr} disabled={locked} onChange={(e) => setPw(e.target.value)} />
          </Field>
          <Field id="recover-confirm" label="Confirm new password" error={touched ? confirmErr : null}>
            <PasswordInput id="recover-confirm" data-testid="input-recovery-confirm-password" autoComplete="new-password" maxLength={128} value={confirm} invalid={touched && !!confirmErr} disabled={locked} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          {tokenLeft > 0 && <p data-testid="text-recovery-token-expiry" className="font-mono text-xs text-muted-foreground">Authorization valid for {mmss(tokenLeft)}.</p>}
          <FormError message={error} />
          {blocked > 0 && <p data-testid="text-password-blocked" className="font-mono text-xs text-muted-foreground">Try again in {mmss(blocked)}.</p>}
          <SubmitButton testId="button-reset-password" busy={pending} disabled={offline || blocked > 0}>Save new password</SubmitButton>
          <button type="button" data-testid="button-recovery-start-over" disabled={pending} onClick={changeId} className="w-full text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline">Start over</button>
        </form>
      )}

      {step === 'done' && (
        <div className="space-y-4 text-sm" data-testid="status-recovery-done">
          <p className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--sage))]" />The password was replaced. You were not signed in automatically.</p>
          {auth.isAuthenticated && auth.user ? (
            <div data-testid="notice-recovery-other-session" className="space-y-3 rounded-md border border-accent/40 bg-accent/10 p-3">
              <p>This browser is still signed in as <strong className="font-mono">{auth.user.andrewId}</strong>. That session is unchanged. To use the recovered account, sign out first.</p>
              <button type="button" data-testid="button-recovery-sign-out" disabled={auth.isBusy}
                onClick={() => { void auth.logout().then(() => { if (mounted.current) window.location.replace(`${import.meta.env.BASE_URL.replace(/\/$/, '')}${withReturn('/login', returnTo)}`); }); }}
                className="w-full rounded-md bg-primary px-4 py-2.5 font-semibold text-primary-foreground disabled:opacity-60">Sign out and sign in again</button>
            </div>
          ) : (
            <Link href={withReturn('/login', returnTo)} data-testid="link-recovery-sign-in" className="block w-full rounded-md bg-primary px-4 py-2.5 text-center font-semibold text-primary-foreground">Sign in</Link>
          )}
        </div>
      )}
    </AuthFrame>
  );
}
