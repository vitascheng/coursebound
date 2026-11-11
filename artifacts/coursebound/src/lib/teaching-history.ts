import { createTeachingHistoryStore, type HistoryFileInput } from './teaching-history-store';
import type { TeachingHistoryDraft } from './teaching-history-types';
export * from './teaching-history-types';

const store = createTeachingHistoryStore();
const listeners = new Set<() => void>();
let channel: BroadcastChannel | undefined;
function notify() { listeners.forEach(listener => listener()); }
function changed() {
  notify();
  // Optional cross-tab notification; focus refresh remains available without BroadcastChannel.
  try { channel?.postMessage('changed'); } catch { /* The browser may be closing this tab. */ }
}

export function subscribeTeachingHistory(listener: () => void) {
  listeners.add(listener);
  if (!channel && typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel('coursebound-teaching-history');
      channel.onmessage = () => notify();
    } catch { /* Focus refresh also covers browsers without this feature. */ }
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) { channel?.close(); channel = undefined; }
  };
}

export async function saveTeachingDraft(draft: TeachingHistoryDraft, historyId?: string | null) {
  const record = await store.saveDraft(draft, historyId);
  changed(); return record;
}
export async function saveTeachingFile(input: HistoryFileInput) {
  const record = await store.saveFile(input);
  changed(); return record;
}
export const listTeachingHistory = store.list;
export const getTeachingFile = store.getFile;
