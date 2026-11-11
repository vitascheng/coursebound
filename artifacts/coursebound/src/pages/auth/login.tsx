import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearch } from 'wouter';
import { useAuth } from '@workspace/auth-web';
import { useAppState } from '@/lib/app-state';
import { goTo, goToPasswordChange, readReturnTo, withReturn } from '@/lib/return-to';
import { AuthFrame, Field, FormError, PasswordInput, SubmitButton, TextInput, andrewIdError } from '@/components/auth-frame';

export default function LoginPage() {
  const auth = useAuth();
  const { mode } = useAppState();
  const returnTo = readReturnTo(useSearch());
  const [andrewId, setAndrewId] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  const reqId = useRef(0);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; reqId.current++; setPassword(''); }; }, []);

  const offline = mode !== 'online';
  const locked = offline || auth.isBusy;
  const idErr = touched ? andrewIdError(andrewId) : null;
  const pwErr = touched ? (!password ? 'Enter your password.' : password.length > 128 ? 'Passwords are at most 128 characters.' : null) : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true); setError(null);
    if (offline || auth.isBusy || andrewIdError(andrewId) || !password || password.length > 128) return;
    const id = ++reqId.current;
    try {
      const user = await auth.signIn({ andrewId: andrewId.trim(), password });
      if (!mounted.current || id !== reqId.current) return;
      setPassword('');
      if (user.mustChangePassword) goToPasswordChange(returnTo); else goTo(returnTo);
    } catch (err) {
      if (!mounted.current || id !== reqId.current) return;
      setPassword('');
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please retry.');
    }
  };

  const signedIn = auth.isAuthenticated && auth.user;
  return (
    <AuthFrame testId="page-login" eyebrow="Sign in" title="Open your notebook." lede="Use your Andrew ID and the password you chose for CourseBound."
      margin={<>Claim. Every proof starts with a blank page and one honest question. First, show the inbox is yours.</>}
      footer={<>New here? <Link href={withReturn('/register', returnTo)} data-testid="link-register" className="font-semibold text-primary underline-offset-4 hover:underline">Create a student account</Link></>}>
      {signedIn ? (
        <div className="space-y-4 text-sm">
          <p>You are signed in as <strong data-testid="text-signed-in-as" className="font-mono">{auth.user!.andrewId}</strong>.</p>
          <button data-testid="button-continue" onClick={() => { if (auth.user!.mustChangePassword) goToPasswordChange(returnTo); else goTo(returnTo); }} className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Continue</button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5" autoComplete="on">
          <Field id="andrewId" label="Andrew ID" error={idErr}>
            <TextInput id="andrewId" data-testid="input-andrew-id" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={32} value={andrewId} invalid={!!idErr} disabled={locked} onChange={(e) => setAndrewId(e.target.value)} placeholder="e.g. mkhoury" />
          </Field>
          <Field id="password" label="Password" error={pwErr}>
            <PasswordInput id="password" data-testid="input-password" name="password" autoComplete="current-password" maxLength={128} value={password} invalid={!!pwErr} disabled={locked} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <FormError message={error} />
          <SubmitButton testId="button-sign-in" busy={auth.isBusy} disabled={offline}>Sign in</SubmitButton>
          <div className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
            <p><Link href={withReturn('/forgot-password', returnTo)} data-testid="link-forgot-password" className="font-semibold text-primary underline-offset-4 hover:underline">Forgot password?</Link> We email a one-time code to your Andrew address.</p>
            <p>Teacher accounts are set up by the course owner.</p>
          </div>
        </form>
      )}
    </AuthFrame>
  );
}
