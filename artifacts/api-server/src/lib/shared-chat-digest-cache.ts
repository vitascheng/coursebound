// Derived notes only, never an authorization source. Withdrawal invalidates all
// entries and prevents already-running analyses from repopulating an old epoch.
let generation = 0;
const cache = new Map<string, { value: unknown; expires: number }>();
export const digestGeneration = () => generation;
export function cachedDigest(key: string): unknown {
  const entry = cache.get(key);
  if (!entry || entry.expires < Date.now()) { cache.delete(key); return undefined; }
  return entry.value;
}
export function cacheDigest(key: string, value: unknown, expectedGeneration: number) {
  if (expectedGeneration !== generation) return;
  if (cache.size >= 64) cache.delete(cache.keys().next().value!);
  cache.set(key, { value, expires: Date.now() + 300_000 });
}
export function clearChatDigests() { generation++; cache.clear(); }
