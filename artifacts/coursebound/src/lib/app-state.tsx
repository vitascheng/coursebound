import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Guidance } from '@workspace/api-client-react';

export type Mode = 'online' | 'offline';
export type ReplySource = 'live' | 'server-fallback' | 'offline' | 'local-fallback';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  guidance?: Guidance;
  source?: ReplySource;
}

export interface Contribution {
  enabled: boolean;
  tags: string[];
  message?: string;
}

interface Ctx {
  mode: Mode;
  setMode: (m: Mode) => void;
  fallbackReason: string | null;
  enterFallback: (reason: string) => void;
  clearFallback: () => void;
  local: boolean;
  messages: ChatMessage[];
  setMessages: (fn: (m: ChatMessage[]) => ChatMessage[]) => void;
  simulated: Contribution;
  setSimulated: (c: Contribution) => void;
  onlineShared: Contribution;
  setOnlineShared: (c: Contribution) => void;
  offlineReady: { ok: number; at: string } | null;
  prepareOffline: () => Promise<void>;
  preparing: boolean;
}

const AppCtx = createContext<Ctx | null>(null);
const MODE_KEY = 'coursebound-mode';
const READY_KEY = 'coursebound-textbook-offline-ready-v3';
const SIM_KEY = 'coursebound-simulated-consent';
const SHARE_KEY = 'coursebound-server-consent';

export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message || 'Unknown error';
  return String(e);
}

export function loadContribution(key: string, defaultEnabled = false): Contribution {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { enabled: defaultEnabled, tags: [] };
    const v = JSON.parse(raw);
    if (v && typeof v.enabled === 'boolean' && Array.isArray(v.tags)) return { enabled: v.enabled, tags: v.tags.filter((t: unknown) => typeof t === 'string') };
  } catch { /* Never enable sharing when a saved choice cannot be read. */ }
  return { enabled: false, tags: [], message: 'Your saved sharing preference could not be read. Sharing is off; choose a setting to continue.' };
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<Mode>(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
    return (localStorage.getItem(MODE_KEY) as Mode) || 'online';
  });
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [messages, setMessagesState] = useState<ChatMessage[]>([]);
  const [simulated, setSimulatedState] = useState<Contribution>(() => loadContribution(SIM_KEY));
  const [onlineShared, setOnlineSharedState] = useState<Contribution>(() => loadContribution(SHARE_KEY, true));
  const setSimulated = useCallback((c: Contribution) => {
    setSimulatedState(c);
    localStorage.setItem(SIM_KEY, JSON.stringify({ enabled: c.enabled, tags: c.tags }));
  }, []);
  const setOnlineShared = useCallback((c: Contribution) => {
    setOnlineSharedState(c);
    localStorage.setItem(SHARE_KEY, JSON.stringify({ enabled: c.enabled, tags: c.tags }));
  }, []);
  const [offlineReady, setOfflineReady] = useState<{ ok: number; at: string } | null>(() => {
    try { return JSON.parse(localStorage.getItem(READY_KEY) || 'null'); } catch { return null; }
  });
  const [preparing, setPreparing] = useState(false);

  const setMode = useCallback((m: Mode) => {
    setModeState(m);
    localStorage.setItem(MODE_KEY, m);
    if (m === 'offline') setFallbackReason(null);
  }, []);
  const enterFallback = useCallback((r: string) => setFallbackReason(r), []);
  const clearFallback = useCallback(() => setFallbackReason(null), []);
  const setMessages = useCallback((fn: (m: ChatMessage[]) => ChatMessage[]) => setMessagesState(fn), []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const base = import.meta.env.BASE_URL;
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base, updateViaCache: 'none' }).catch(() => undefined);
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'PRECACHE_DONE' && e.data.ok === e.data.total && e.data.ok > 0) {
        const v = { ok: e.data.ok as number, at: new Date().toLocaleString() };
        localStorage.setItem(READY_KEY, JSON.stringify(v));
        setOfflineReady(v);
        setPreparing(false);
      }
      if (e.data?.type === 'PRECACHE_DONE' && e.data.ok !== e.data.total) {
        localStorage.removeItem(READY_KEY);
        setOfflineReady(null);
        setPreparing(false);
        setFallbackReason('Offline preparation was incomplete. Reconnect and prepare again before presenting.');
      }
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onMsg);
  }, []);

  const prepareOffline = useCallback(async () => {
    if (!('serviceWorker' in navigator)) return;
    setPreparing(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const origin = location.origin;
      const base = new URL(import.meta.env.BASE_URL, origin).href;
      const urls = new Set<string>([base, `${base}sw.js`]);
      for (const e of performance.getEntriesByType('resource')) {
        const u = new URL(e.name);
        if (u.origin === origin && !/\.(mp4|webm|mov|m4v|mp3|m4a|ogg|wav)$/i.test(u.pathname) && !u.pathname.includes('/api/') && !u.pathname.includes('@vite/client') && !u.search.includes('t=')) urls.add(u.href);
      }
      document.querySelectorAll('script[src],link[rel="stylesheet"]').forEach((el) => {
        const href = (el as HTMLScriptElement).src || (el as HTMLLinkElement).href;
        if (href && href.startsWith(origin)) urls.add(href);
      });
      (reg.active || navigator.serviceWorker.controller)?.postMessage({ type: 'PRECACHE', urls: [...urls] });
      setTimeout(() => setPreparing(false), 15000);
    } catch {
      setPreparing(false);
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      mode, setMode, fallbackReason, enterFallback, clearFallback,
      local: mode === 'offline' || fallbackReason !== null,
      messages, setMessages, simulated, setSimulated, onlineShared, setOnlineShared,
      offlineReady, prepareOffline, preparing,
    }),
    [mode, setMode, fallbackReason, enterFallback, clearFallback, messages, setMessages, simulated, setSimulated, onlineShared, setOnlineShared, offlineReady, prepareOffline, preparing],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useAppState() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useAppState outside provider');
  return c;
}
