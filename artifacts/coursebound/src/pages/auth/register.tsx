import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearch } from 'wouter';
import { MailCheck } from 'lucide-react';
import { useAuth } from '@workspace/auth-web';
import { requestRegistrationCode, verifyRegistrationCode } from '@workspace/api-client-react';
import { useAppState } from '@/lib/app-state';
import { goTo, readReturnTo, withReturn } from '@/lib/return-to';
import { AuthFrame, Field, FormError, PasswordInput, SubmitButton, TextInput, andrewIdError } from '@/components/auth-frame';
import { cn } from '@/lib/utils';

const DOMAIN = 'andrew.cmu.edu';
const TIMEOUT_MS = 20000;
type Step = 'request' | 'code' | 'password';
type Phase = 'request' | 'verify' | 'register';
interface Failure { message: string; retryAfter: number | null; status: number | null; kind: 'grant' | 'exists' | 'plain' | 'unconfirmed' }

/** Maps failures to honest copy. Never echoes request bodies or secrets. */
function describe(err: unknown, phase: Phase): Failure {
  if (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
    return { message: 'The server did not answer in time. Nothing was confirmed; you can retry.', retryAfter: null, status: null, kind: 'plain' };
  }
  const e = err as { status?: unknown; data?: unknown; headers?: unknown; retryAfterSeconds?: unknown; message?: unknown };
  const status = typeof e?.status === 'number' ? e.status : null;
  const dataMsg = e?.data && typeof e.data === 'object' && typeof (e.data as { error?: unknown }).error === 'string' ? (e.data as { error: string }).error.slice(0, 300) : null;
  const errMsg = phase === 'register' && typeof e?.message === 'string' ? e.message.slice(0, 300) : null;
  const serverMsg = dataMsg ?? (status !== null ? errMsg : null);
  let retryAfter: number | null = null;
  if (status === 429) {
    const raw = typeof e.retryAfterSeconds === 'number' ? e.retryAfterSeconds : e.headers instanceof Headers ? Number(e.headers.get('Retry-After')) : NaN;
    retryAfter = Number.isFinite(raw) && raw > 0 ? Math.min(Math.ceil(raw), 3600) : 60;
    return { message: serverMsg ?? 'Too many attempts. Please wait before trying again.', retryAfter, status, kind: 'plain' };
  }
  if (status === 503) return { message: serverMsg ?? 'The mail service could not confirm delivery. Nothing was sent that we can vouch for; please retry later.', retryAfter: null, status, kind: 'plain' };
  if (status === 409) return { message: serverMsg ?? 'This Andrew ID already has an account or is reserved. Sign in, or recover access if you forgot the password.', retryAfter: null, status, kind: 'exists' };
  if (status === 403) return { message: 'This verification is no longer valid. Start over to get a new code.', retryAfter: null, status, kind: 'grant' };
  if (status === 400 && phase === 'verify') return { message: serverMsg ?? 'That code is not valid or has expired.', retryAfter: null, status, kind: 'plain' };
  if (phase === 'register' && status === null) {
    return { message: 'We could not confirm whether the account was created. Try signing in with the password you just chose before registering again.', retryAfter: null, status, kind: 'unconfirmed' };
  }
  if (status === null) return { message: 'Could not reach the server. Check your connection and retry.', retryAfter: null, status, kind: 'plain' };
  return { message: serverMsg ?? 'Something went wrong. Please retry.', retryAfter: null, status, kind: 'plain' };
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

export default function RegisterPage() {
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
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<Failure['kind']>('plain');
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [codeExpiresAt, setCodeExpiresAt] = useState<number | null>(null);
  const [grantExpiresAt, setGrantExpiresAt] = useState<number | null>(null);
  const [blockedUntil, setBlockedUntil] = useState<number | null>(null);

  // Secrets live only in refs: never URL, storage, query cache or logs.
  const requestIdRef = useRef<string | null>(null);
  const grantRef = useRef<string | null>(null);
  const epoch = useRef(0);
  const mounted = useRef(true);
  const ctrl = useRef<AbortController | null>(null);

  const abortInflight = () => { ctrl.current?.abort(); ctrl.current = null; };

  const wipe = useCallback(() => {
    epoch.current++;
    abortInflight();
    requestIdRef.current = null; grantRef.current = null;
    setCode(''); setPw(''); setConfirm(''); setTouched(false); setPending(false);
    setCodeExpiresAt(null); setGrantExpiresAt(null); setCooldownUntil(null);
    setNotice(''); setSentTo('');
    setStep('request');
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; epoch.current++; ctrl.current?.abort(); requestIdRef.current = null; grantRef.current = null; };
  }, []);

  useEffect(() => { if (offline) { wipe(); setError(null); } }, [offline, wipe]);

  const now = useTick(step !== 'request' || !!blockedUntil);
  const cooldown = secs(cooldownUntil, now);
  const blocked = secs(blockedUntil, now);
  const codeLeft = secs(codeExpiresAt, now);
  const grantLeft = secs(grantExpiresAt, now);

  useEffect(() => {
    if (step === 'code' && codeExpiresAt && codeLeft === 0) {
      epoch.current++; abortInflight(); requestIdRef.current = null; setCode(''); setPending(false); setCodeExpiresAt(null);
      setErrorKind('plain'); setError('This code has expired. Send a new one.');
    }
    if (step === 'password' && grantExpiresAt && grantLeft === 0 && !auth.isBusy) {
      wipe(); setErrorKind('grant'); setError('The five-minute window to set a password ran out. Start again with a new code.');
    }
  }, [step, codeExpiresAt, codeLeft, grantExpiresAt, grantLeft, wipe, auth.isBusy]);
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
    setErrorKind(f.kind);
    setError(f.message);
    if (f.retryAfter) setBlockedUntil(Date.now() + f.retryAfter * 1000);
  };

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault(); setTouched(true);
    if (offline || pending || blocked > 0 || (step === 'code' && cooldown > 0) || andrewIdError(andrewId)) return;
    const id = andrewId.trim();
    requestIdRef.current = null; grantRef.current = null; setCode('');
    const r = begin();
    try {
      const ch = await requestRegistrationCode({ andrewId: id }, { signal: r.signal });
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
      const g = await verifyRegistrationCode({ requestId: rid, code }, { signal: r.signal });
      if (r.stale() || requestIdRef.current !== rid) return;
      grantRef.current = g.registrationToken;
      setGrantExpiresAt(Date.now() + Math.max(0, g.expiresInSeconds) * 1000);
      setCode(''); setCodeExpiresAt(null); setTouched(false);
      setStep('password');
    } catch (err) {
      if (r.stale()) return;
      setCode('');
      const f = describe(err, 'verify');
      if (f.kind === 'grant' || f.kind === 'exists') wipe();
      fail(f);
    } finally { r.end(); if (!r.stale()) setPending(false); }
  };

  const pwErr = !pw ? 'Choose a password.' : pw.length < 8 ? 'Use at least 8 characters.' : pw.length > 128 ? 'Use at most 128 characters.' : null;
  const confirmErr = !confirm ? 'Repeat the password.' : confirm !== pw ? 'The two passwords do not match.' : null;

  const create = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true);
    const rid = requestIdRef.current; const tok = grantRef.current;
    if (offline || pending || auth.isBusy || blocked > 0 || !rid || !tok || pwErr || confirmErr) return;
    const id = ++epoch.current;
    setPending(true); setError(null);
    try {
      await auth.register({ andrewId: andrewId.trim(), password: pw, confirmPassword: confirm, requestId: rid, registrationToken: tok });
      requestIdRef.current = null; grantRef.current = null;
      if (!mounted.current || id !== epoch.current) return;
      setPw(''); setConfirm('');
      goTo(returnTo);
    } catch (err) {
      if (!mounted.current || id !== epoch.current) return;
      const f = describe(err, 'register');
      setPw(''); setConfirm(''); setTouched(false);
      // Grant is single use; never retry account creation blindly.
      if (f.kind !== 'plain' || f.status === null) wipe();
      fail(f);
    } finally { if (mounted.current && id === epoch.current) setPending(false); }
  };

  const changeId = () => { wipe(); setError(null); };
  const busy = pending || auth.isBusy;
  const locked = offline || busy;
  const idErr = touched && step === 'request' ? andrewIdError(andrewId) : null;
  const stepIndex = step === 'request' ? 0 : step === 'code' ? 1 : 2;
  const codeInvalid = touched && !/^[0-9]{6}$/.test(code);

  const titles: Record<Step, [string, string]> = {
    request: ['Start a fresh page.', 'Three short steps: your Andrew ID, a six-digit code from your Andrew mail, then a password. New accounts are always student accounts.'],
    code: ['Check your Andrew mail.', 'Enter the six-digit code we sent. It proves you can read that mailbox, nothing more.'],
    password: ['Choose a password.', 'Mailbox confirmed. Type the password twice to create your student account.'],
  };
  const [title, lede] = titles[step];

  const recoveryLinks = errorKind === 'exists' || errorKind === 'unconfirmed';

  return (
    <AuthFrame testId="page-register" eyebrow="Student signup" title={title} lede={lede}
      margin={<>Claim. Every proof starts with a blank page and one honest question. First, show the inbox is yours.</>}
      footer={<>Already registered? <Link href={withReturn('/login', returnTo)} data-testid="link-login" className="font-semibold text-primary underline-offset-4 hover:underline">Sign in</Link></>}>
      <ol aria-label="Signup steps" className="mb-6 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]">
        {['Andrew ID', 'Code', 'Password'].map((l, i) => (
          <li key={l} data-testid={`status-register-step-${i + 1}`} aria-current={i === stepIndex ? 'step' : undefined} className={cn('flex items-center gap-2 transition-colors', i === stepIndex ? 'text-primary' : i < stepIndex ? 'text-[hsl(var(--sage))]' : 'text-muted-foreground/70')}>
            <span className={cn('inline-flex h-5 w-5 items-center justify-center rounded-full border text-[10px]', i === stepIndex ? 'border-primary bg-primary text-primary-foreground' : i < stepIndex ? 'border-[hsl(var(--sage))]' : 'border-border')}>{['i', 'ii', 'iii'][i]}</span>
            <span className="hidden sm:inline">{l}</span>
            {i < 2 && <span aria-hidden className="h-px w-5 bg-border" />}
          </li>
        ))}
      </ol>

      <div key={step} className="animate-in fade-in slide-in-from-bottom-1 duration-300">
        {step === 'request' && (
          <form onSubmit={sendCode} noValidate className="space-y-5">
            <Field id="register-andrew" label="Andrew ID" error={idErr} hint="The code goes only to AndrewID@andrew.cmu.edu. Stored in lowercase.">
              <div className="flex items-stretch overflow-hidden rounded-md">
                <TextInput id="register-andrew" data-testid="input-andrew-id" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={32}
                  value={andrewId} invalid={!!idErr} disabled={locked || blocked > 0} className="rounded-r-none"
                  onChange={(e) => { setAndrewId(e.target.value); if (requestIdRef.current || grantRef.current) wipe(); }} placeholder="e.g. mkhoury" />
                <span data-testid="text-register-domain" className="flex items-center rounded-r-md border border-l-0 border-input bg-muted px-3 font-mono text-xs text-muted-foreground">@{DOMAIN}</span>
              </div>
            </Field>
            <FormError message={error} />
            {recoveryLinks && <RecoveryLinks returnTo={returnTo} />}
            {blocked > 0 && <p data-testid="text-register-blocked" className="font-mono text-xs text-muted-foreground">Try again in {mmss(blocked)}.</p>}
            <SubmitButton testId="button-send-code" busy={busy} disabled={offline || blocked > 0}>Email me a code</SubmitButton>
            <p className="text-xs leading-relaxed text-muted-foreground">The code confirms you can read this Andrew mailbox. It does not confirm enrollment or grant teacher access. Questions you post to Class Q&amp;A show your Andrew ID to every signed-in app user. <Link href="/privacy" data-testid="link-register-privacy" className="underline underline-offset-2">Privacy</Link></p>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={verify} noValidate className="space-y-5">
            <div data-testid="text-register-notice" className="flex gap-3 rounded-md border border-border bg-[hsl(var(--ink-soft))]/60 p-3 text-sm">
              <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <div className="space-y-1">
                <p>{notice || 'A code is on its way.'}</p>
                <p className="text-xs text-muted-foreground">Sent to <span data-testid="text-register-sent-to" className="font-mono text-foreground">{sentTo}</span>.</p>
              </div>
            </div>
            <Field id="register-code" label="Six-digit code" error={codeInvalid ? 'Enter all six digits.' : null}
              hint={codeLeft > 0 ? `Expires in ${mmss(codeLeft)}. Five wrong tries ends this code.` : undefined}>
              <TextInput id="register-code" data-testid="input-register-code" name="one-time-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]*" maxLength={6}
                value={code} disabled={locked || blocked > 0 || !requestIdRef.current} invalid={codeInvalid}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="text-center font-mono text-2xl tracking-[0.6em]" placeholder="000000" />
            </Field>
            <FormError message={error} />
            {blocked > 0 && <p data-testid="text-code-blocked" className="font-mono text-xs text-muted-foreground">Try again in {mmss(blocked)}.</p>}
            <SubmitButton testId="button-verify-code" busy={busy} disabled={offline || blocked > 0 || !requestIdRef.current || code.length !== 6}>Verify code</SubmitButton>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button type="button" data-testid="button-resend-code" disabled={locked || cooldown > 0 || blocked > 0} onClick={() => void sendCode()}
                className="font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline">
                {cooldown > 0 ? `Send a new code in ${mmss(cooldown)}` : blocked > 0 ? `Wait ${mmss(blocked)}` : 'Send a new code'}
              </button>
              <button type="button" data-testid="button-change-andrew-id" disabled={busy} onClick={changeId} className="font-semibold text-muted-foreground hover:text-foreground hover:underline disabled:opacity-60">
                Use a different Andrew ID
              </button>
            </div>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={create} noValidate className="space-y-5">
            <input type="text" name="username" autoComplete="username" value={andrewId.trim().toLowerCase()} readOnly hidden />
            <p data-testid="text-register-account" className="text-sm text-muted-foreground">Student account for <span className="font-mono text-foreground">{sentTo}</span></p>
            <Field id="register-password" label="Password" error={touched ? pwErr : null} hint="8 to 128 characters.">
              <PasswordInput id="register-password" data-testid="input-password" name="new-password" autoComplete="new-password" maxLength={128} value={pw} invalid={touched && !!pwErr} disabled={locked || blocked > 0} onChange={(e) => setPw(e.target.value)} />
            </Field>
            <Field id="register-confirm" label="Confirm password" error={touched ? confirmErr : null}>
              <PasswordInput id="register-confirm" data-testid="input-confirm-password" autoComplete="new-password" maxLength={128} value={confirm} invalid={touched && !!confirmErr} disabled={locked || blocked > 0} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            {grantLeft > 0 && <p data-testid="text-register-grant-expiry" className="font-mono text-xs text-muted-foreground">Verification valid for {mmss(grantLeft)}.</p>}
            <FormError message={error} />
            {blocked > 0 && <p data-testid="text-password-blocked" className="font-mono text-xs text-muted-foreground">Try again in {mmss(blocked)}.</p>}
            <SubmitButton testId="button-register" busy={busy} disabled={offline || blocked > 0}>Create student account</SubmitButton>
            <button type="button" data-testid="button-register-start-over" disabled={busy} onClick={changeId} className="w-full text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline disabled:opacity-60">Start over</button>
          </form>
        )}
      </div>
    </AuthFrame>
  );
}

function RecoveryLinks({ returnTo }: { returnTo: string }) {
  return (
    <div data-testid="notice-register-existing" className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      <Link href={withReturn('/login', returnTo)} data-testid="link-register-sign-in" className="font-semibold text-primary hover:underline">Sign in</Link>
      <Link href={withReturn('/forgot-password', returnTo)} data-testid="link-register-recover" className="font-semibold text-primary hover:underline">Recover access</Link>
    </div>
  );
}
