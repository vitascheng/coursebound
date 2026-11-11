import { Link } from 'wouter';
import type { InstructorSnapshot } from '@workspace/api-client-react';
import { ShieldCheck } from 'lucide-react';

const fmt = (s: string) => { const d = new Date(s); return isNaN(d.getTime()) ? s : d.toLocaleString('en-US', { timeZone: 'UTC', timeZoneName: 'short' }); };

export const sourceLabel = (s: InstructorSnapshot) => s.scope === 'demo' ? 'Simulated sample' : s.chatEvidence ? 'Shared conversations' : 'Shared concept tags (legacy)';

export function snapshotRange(s: InstructorSnapshot) {
  return s.scope === 'demo' ? 'Undated sample, no observed date range' : s.start ? `${fmt(s.start)} to ${fmt(s.end)}` : `Up to ${fmt(s.end)}`;
}

/** Plain-text provenance line used in markdown exports and history summaries. */
export function provenanceText(s: InstructorSnapshot) {
  const e = s.chatEvidence;
  if (e) return `Shared conversations | ${s.periodLabel} | ${snapshotRange(s)} | snapshot ${fmt(s.generatedAt)} | ${e.exchangeCount} exchanges in ${e.conversationCount} conversations (${e.readExchanges} read, ${e.batchCount} batch${e.batchCount === 1 ? '' : 'es'}, ${e.characterCount} characters) | ${e.groups.length} dynamic groups. Counts are exchanges, not unique students; absent data does not mean no confusion.`;
  const n = s.themes.filter((t) => t.count >= s.threshold).length;
  return `${s.scope === 'demo' ? 'Simulated sample (not actual weekly student data)' : 'Shared concept tags (legacy, tag-based)'} | ${s.periodLabel} | ${snapshotRange(s)} | snapshot ${fmt(s.generatedAt)} | threshold ${s.threshold} | ${n} visible themes`;
}

/** Provenance footer. Shared-chat snapshots show exact coverage and source links; legacy snapshots keep tag threshold language. */
export function SnapshotProvenance({ snapshot: s, testId }: { snapshot: InstructorSnapshot; testId: string }) {
  const e = s.chatEvidence;
  const conv = new Map((e?.sources ?? []).map((x) => [x.exchangeId, x.conversationId]));
  return (
    <footer data-testid={testId} className="mt-3 border-t border-dashed border-border pt-2 text-xs text-muted-foreground">
      <p className="flex items-start gap-1.5"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />{s.note}</p>
      {e ? (
        <>
          <p className="mt-1 font-mono">{snapshotRange(s)} | snapshot {fmt(s.generatedAt)}</p>
          <p className="mt-1 font-mono">{e.exchangeCount} exchanges in {e.conversationCount} conversations | {e.readExchanges} read in {e.batchCount} batch{e.batchCount === 1 ? '' : 'es'} | {e.characterCount.toLocaleString('en-US')} characters</p>
          {e.readExchanges < e.exchangeCount && <p className="mt-1 text-accent">Coverage is partial: {e.readExchanges} of {e.exchangeCount} exchanges were read.</p>}
          <p className="mt-1">Counts are exact shared exchanges, not unique students. Only opted-in students are represented; absent data does not mean no confusion. Student text is unverified evidence, not a course source.</p>
          {e.groups.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {e.groups.map((g, gi) => (
                <li key={`${g.title}-${gi}`} data-testid={`evidence-group-${gi}`} className="rounded-md border border-border bg-card/60 px-2 py-1.5">
                  <p className="font-semibold text-foreground">{g.title} <span className="font-mono font-normal text-muted-foreground">({g.count} exchange{g.count === 1 ? '' : 's'})</span></p>
                  <p>{g.summary}</p>
                  <p className="mt-1 flex flex-wrap gap-1.5">
                    {g.exchangeIds.slice(0, 12).map((x, xi) => {
                      const c = conv.get(x);
                      return c ? <Link key={x} href={`/instructor?tab=shared-chats&conversation=${encodeURIComponent(c)}&exchange=${encodeURIComponent(x)}`} data-testid={`link-evidence-${gi}-${xi}`}
                        className="rounded border border-border px-1.5 font-mono text-[10px] text-primary hover:border-primary">source {xi + 1}</Link> : null;
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          <p className="mt-1 font-mono">{snapshotRange(s)} | snapshot {fmt(s.generatedAt)} | threshold {s.threshold} | {s.themes.filter((t) => t.count >= s.threshold).length} visible themes</p>
          {s.scope === 'demo' ? <p className="mt-1">Undated demo sample: not actual weekly student data. Counts may overlap across themes.</p>
            : <p className="mt-1">Legacy tag-based snapshot: concept-tag counts only, themes below the threshold hidden.</p>}
        </>
      )}
    </footer>
  );
}
