import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AccountCredentials, AuthUser, PasswordChange, StudentRegistration } from '@workspace/api-client-react';

type AuthState = {
  user: AuthUser | null; isLoading: boolean; isAuthenticated: boolean; isBusy: boolean; error: string | null;
  refresh(): Promise<void>; login(): void; logout(): Promise<void>;
  signIn(input: AccountCredentials): Promise<AuthUser>;
  register(input: StudentRegistration): Promise<AuthUser>;
  changePassword(input: Omit<PasswordChange, 'expectedAccountId'>): Promise<AuthUser>;
};
const Context = createContext<AuthState | null>(null);
export class AuthRequestError extends Error {
  constructor(message: string, public status: number, public retryAfterSeconds: number | null) { super(message); }
}
function userFrom(data: unknown): AuthUser | null {
  if (!data || typeof data !== 'object' || !('user' in data)) throw new Error('Invalid sign-in response.');
  const user = data.user;
  if (user === null) return null;
  if (!user || typeof user !== 'object' || !('id' in user) || typeof user.id !== 'string'
    || !('andrewId' in user) || typeof user.andrewId !== 'string'
    || !('role' in user) || !['student', 'instructor'].includes(String(user.role))
    || !('mustChangePassword' in user) || typeof user.mustChangePassword !== 'boolean') throw new Error('Invalid sign-in response.');
  return user as AuthUser;
}

export function AuthProvider({ children, enabled = true, basePath = '/' }: { children: ReactNode; enabled?: boolean; basePath?: string }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [verified, setVerified] = useState(false);
  const [isLoading, setLoading] = useState(true);
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0), writing = useRef(false), mounted = useRef(true);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const refresh = useCallback(async () => {
    if (!enabled || writing.current) return;
    const id = ++request.current;
    controller.current?.abort();
    const current = new AbortController(); controller.current = current;
    const timeout = setTimeout(() => current.abort(), 12000);
    try {
      const res = await fetch('/api/auth/user', { credentials: 'include', cache: 'no-store', signal: current.signal });
      if (!res.ok) throw new Error();
      const currentUser = userFrom(await res.json());
      if (id === request.current && mounted.current) { setUser(currentUser); setVerified(true); setError(null); }
    } catch {
      // Keep only the last identity/drafts, never access rights, on a failed check.
      if (id === request.current && mounted.current) setError('Unable to check sign-in. Please retry.');
    } finally { clearTimeout(timeout); if (id === request.current && mounted.current) setLoading(false); }
  }, [enabled]);
  useEffect(() => {
    if (!enabled) { request.current++; controller.current?.abort(); setVerified(false); setLoading(false); return; }
    setLoading(true); void refresh();
    const focus = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', focus);
    const timer = setInterval(focus, 60000);
    return () => { request.current++; controller.current?.abort(); clearInterval(timer); window.removeEventListener('focus', focus); };
  }, [enabled, refresh]);
  const mutate = useCallback(async (path: string, body?: object): Promise<AuthUser | null> => {
    if (!enabled) throw new Error('Switch to Online mode to manage your account.');
    if (writing.current) throw new Error('Please wait for the current sign-in request.');
    writing.current = true; setBusy(true);
    const id = ++request.current;
    controller.current?.abort();
    const current = new AbortController(); controller.current = current;
    const timeout = setTimeout(() => current.abort(), 20000);
    try {
      const res = await fetch(`/api/auth/${path}`, { method: 'POST', credentials: 'include', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}), signal: current.signal });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const retry = Number(res.headers.get('Retry-After'));
        throw new AuthRequestError(typeof data?.error === 'string' ? data.error : 'This account request could not be completed.', res.status, Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : null);
      }
      const currentUser = res.status === 204 ? null : userFrom(await res.json());
      if (id !== request.current || !mounted.current) throw new Error('Sign-in was interrupted. Please retry.');
      setUser(currentUser); setVerified(true); setError(null); setLoading(false);
      return currentUser;
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') throw new Error('Could not confirm this account request. Please try signing in again.');
      throw e;
    } finally { clearTimeout(timeout); writing.current = false; if (mounted.current) setBusy(false); }
  }, [enabled]);
  const signIn = useCallback(async (input: AccountCredentials) => {
    const account = await mutate('login', input); if (!account) throw new Error('Sign-in could not be confirmed.'); return account;
  }, [mutate]);
  const register = useCallback(async (input: StudentRegistration) => {
    const account = await mutate('register', input); if (!account) throw new Error('Registration could not be confirmed.'); return account;
  }, [mutate]);
  const changePassword = useCallback(async (input: Omit<PasswordChange, 'expectedAccountId'>) => {
    if (!user?.id) throw new Error('Please sign in again before changing your password.');
    const account = await mutate('password', { ...input, expectedAccountId: user.id });
    if (!account) throw new Error('Password change could not be confirmed.'); return account;
  }, [mutate, user?.id]);
  const login = useCallback(() => {
    if (!enabled) { setError('Switch to Online mode to log in.'); return; }
    window.location.assign(`${basePath.replace(/\/$/, '')}/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [enabled, basePath]);
  const logout = useCallback(async () => {
    try { await mutate('logout'); }
    catch { if (mounted.current) setError('Could not confirm logout. Please reconnect and try again.'); }
  }, [mutate]);
  return createElement(Context.Provider, { value: { user, isLoading, isBusy, isAuthenticated: enabled && verified && !!user && !error, error, refresh, login, logout, signIn, register, changePassword } }, children);
}
export function useAuth(): AuthState {
  const value = useContext(Context);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
