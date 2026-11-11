export type ClassUpdateDraft = { body: string; baseBody: string; baseVersion: number };
type Published = { body: string; version: number };

/** A slow reload must never replace text typed after the reload was requested. */
export function rebaseUpdateDraft(current: ClassUpdateDraft, requested: ClassUpdateDraft, latest: Published, replace: boolean): ClassUpdateDraft | null {
  if (replace && current.body !== requested.body) return null;
  return { body: replace ? latest.body : current.body, baseBody: latest.body, baseVersion: latest.version };
}
