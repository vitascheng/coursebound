import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearch } from 'wouter';
import { LogOut } from 'lucide-react';
import { useAuth } from '@workspace/auth-web';
import { useAppState } from '@/lib/app-state';
import { goTo, readReturnTo, withReturn } from '@/lib/return-to';
import { AuthFrame, Field, FormError, PasswordInput, SubmitButton } from '@/components/auth-frame';

export default function ChangePasswordPage() {
  const auth = useAuth();
  const { mode } = useAppState();
  const returnTo = readReturnTo(useSearch());
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const reqId = useRef(0);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; reqId.current++; setCurrent(''); setNext(''); setConfirm(''); }; }, []);

  const user = auth.user;
  const userId = user?.id ?? null;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  // A different (or no) signed-in identity invalidates typed secrets and any in-flight response.
  useEffect(() => {
    reqId.current++;
    setCurrent(''); setNext(''); setConfirm(''); setTouched(false); setError(null);
  }, [userId]);
  const forced = !!user?.mustChangePassword;
  const min = user?.role === 'instructor' ? 12 : 8;
  const offline = mode !== 'online';
  const locked = offline || auth.isBusy;

  if (auth.isLoading && !user) {
    return <AuthFrame testId="page-password" eyebrow="Account" title="Change password" lede="Checking your sign-in." margin={<>Hold on.</>}><div className="space-y-3"><div className="h-9 animate-pulse rounded bg-muted" /><div className="h-9 animate-pulse rounded bg-muted" /></div></AuthFrame>;
  }
  if (!user || !auth.isAuthenticated) {
    return (
      <AuthFrame testId="page-password" eyebrow="Account" title="Sign in first." lede="Changing a password needs a confirmed sign-in." margin={<>Assume nothing that has not been shown.</>}>
        <div className="space-y-3 text-sm">
          {auth.error && <FormError message={auth.error} />}
          <Link href={withReturn('/login', '/account/password')} data-testid="link-password-login" className="block w-full rounded-md bg-primary px-4 py-2.5 text-center font-semibold text-primary-foreground">Sign in</Link>
          {auth.error && <button data-testid="button-retry-auth" onClick={() => void auth.refresh()} className="w-full rounded-md border border-border px-4 py-2 font-semibold">Retry</button>}
        </div>
      </AuthFrame>
    );
  }

  const nextErr = !next ? 'Enter a new password.' : next.length < min ? `Use at least ${min} characters.` : next.length > 128 ? 'Use at most 128 characters.' : next === current ? 'Choose a password different from the current one.' : null;
  const confirmErr = confirm !== next ? 'The two new passwords do not match.' : null;
  const curErr = !current ? 'Enter your current password.' : current.length > 128 ? 'At most 128 characters.' : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true); setError(null);
    if (offline || auth.isBusy || curErr || nextErr || confirmErr) return;
    const id = ++reqId.current;
    const startedFor = user.id;
    const stale = () => !mounted.current || id !== reqId.current || userIdRef.current !== startedFor;
    try {
      const updated = await auth.changePassword({ currentPassword: current, newPassword: next });
      if (stale() || updated.id !== startedFor) return;
      setCurrent(''); setNext(''); setConfirm('');
      if (updated.mustChangePassword) { setError('The server still requires a password change. Please retry.'); return; }
      goTo(returnTo);
    } catch (err) {
      if (stale()) return;
      setCurrent(''); setNext(''); setConfirm('');
      setError(err instanceof Error ? err.message : 'Password change failed. Please retry.');
    }
  };

  return (
    <AuthFrame testId="page-password" eyebrow={forced ? 'Required before continuing' : 'Account'}
      title={forced ? 'Replace your initial password.' : 'Change password'}
      lede={forced ? 'This account was set up for you. Choose your own password before opening the course.' : `Signed in as ${user.andrewId}.`}
      margin={<>Replace the given with something only you know. Then proceed.</>}
      footer={forced
        ? <button data-testid="button-password-logout" onClick={() => void auth.logout()} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"><LogOut className="h-4 w-4" />Sign out instead</button>
        : <Link href={returnTo} data-testid="link-password-cancel" className="font-semibold text-primary hover:underline">Back to the course</Link>}>
      <form onSubmit={submit} noValidate className="space-y-5">
        <input type="text" name="username" autoComplete="username" value={user.andrewId} readOnly hidden />
        <Field id="current" label="Current password" error={touched ? curErr : null}>
          <PasswordInput id="current" data-testid="input-current-password" autoComplete="current-password" maxLength={128} value={current} invalid={touched && !!curErr} disabled={locked} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field id="next" label="New password" error={touched ? nextErr : null} hint={`${min} to 128 characters, different from the current one.`}>
          <PasswordInput id="next" data-testid="input-new-password" autoComplete="new-password" maxLength={128} value={next} invalid={touched && !!nextErr} disabled={locked} onChange={(e) => setNext(e.target.value)} />
        </Field>
        <Field id="confirm" label="Confirm new password" error={touched ? confirmErr : null}>
          <PasswordInput id="confirm" data-testid="input-confirm-password" autoComplete="new-password" maxLength={128} value={confirm} invalid={touched && !!confirmErr} disabled={locked} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <FormError message={error ?? auth.error} />
        <SubmitButton testId="button-change-password" busy={auth.isBusy} disabled={offline}>Save new password</SubmitButton>
      </form>
    </AuthFrame>
  );
}
