type SeenStorage = Pick<Storage, 'getItem' | 'setItem'>;
const PREFIX = 'coursebound:class-update:seen:';
const validVersion = (value: number) => Number.isSafeInteger(value) && value >= 0;

/** Store only the seen publication version, scoped to this account; never the announcement text. */
export function createClassUpdateSeenStore(storage: () => SeenStorage | null) {
  const memory = new Map<string, number>();
  const read = (actor: string): number => {
    let seen = memory.get(actor) ?? 0;
    try {
      const raw = storage()?.getItem(PREFIX + actor);
      const stored = raw ? Number(raw) : 0;
      if (validVersion(stored)) seen = Math.max(seen, stored);
    } catch { /* Keep the preference for this session when browser storage is unavailable. */ }
    memory.set(actor, seen);
    return seen;
  };
  return {
    read,
    mark: (actor: string, version: number) => {
      if (!validVersion(version)) throw new RangeError('Invalid class update version');
      const seen = Math.max(read(actor), version);
      memory.set(actor, seen);
      try { storage()?.setItem(PREFIX + actor, String(seen)); } catch { /* Session memory remains available. */ }
    },
  };
}

export function shouldAutoExpandClassUpdate(version: number, seen: number) {
  return validVersion(version) && version > seen;
}

export const seenClassUpdates = createClassUpdateSeenStore(() => typeof window === 'undefined' ? null : window.localStorage);
