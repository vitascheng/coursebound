import type { InstructorReply } from '@workspace/api-client-react';
import type { TeachingHistoryDraft } from './teaching-history-types';

export type InstructorPdfDocument = {
  title: string;
  filename: string;
  markdown: string;
  details: string[];
  historyDraft?: TeachingHistoryDraft;
};

/** Export one response, with its own snapshot, never the current UI selection
 * or the rest of the private conversation. */
export function instructorReplyPdf(reply: InstructorReply, request: string): InstructorPdfDocument {
  const report = /weekly|report|周报|报告/i.test(request);
  const plan = /plan|recitation|lesson|备课|教案|计划/i.test(request);
  const title = report ? 'Weekly report' : plan ? 'Teaching plan' : 'Instructor analysis';
  const name = report ? 'weekly-report' : plan ? 'teaching-plan' : 'instructor-analysis';
  const s = reply.snapshot;
  const date = /^\d{4}-\d{2}-\d{2}/.exec(s.generatedAt)?.[0] ?? 'export';
  return {
    title, filename: `coursebound-${name}-${date}.pdf`, markdown: reply.content,
    historyDraft: { kind: 'report', title, summary: `Instructor response | ${s.periodLabel}`, payload: reply },
    details: [
      reply.mode === 'live' ? 'Live AI-generated response; review before use.' : 'Rule-based summary, not a live AI-generated response.',
      s.scope === 'demo' ? 'Simulated, undated sample. Not actual weekly student activity.'
        : 'Opt-in shared conversations: student questions and AI replies. Counts are not verified distinct students; missing evidence does not imply no confusion.',
      `Selected period: ${s.periodLabel}${s.scope === 'demo' ? ' (illustrative only)' : ' (UTC)'}.`,
      s.scope === 'demo' ? 'Observed date range: none; the sample is undated.'
        : `Data window: ${s.start ?? 'all available records'} to ${s.end}.`,
      `Snapshot generated: ${s.generatedAt}. Privacy threshold: ${s.threshold} contributions.`,
      s.note,
      'For instructor review. Not published to students.',
    ].filter(Boolean),
  };
}

export type PdfProtectedRange = { start: number; end: number };
/** Page boundaries move above text lines, math, and headings. Oversized ranges
 * may split, but must never cause missing content or an infinite loop. */
export function pdfPageSlices(total: number, pageHeight: number, ranges: PdfProtectedRange[]) {
  if (!Number.isFinite(total) || total <= 0 || !Number.isFinite(pageHeight) || pageHeight < 1) {
    throw new Error('Invalid PDF page dimensions.');
  }
  const height = Math.ceil(total);
  const limit = Math.floor(pageHeight);
  const merged: PdfProtectedRange[] = [];
  for (const range of ranges.filter(r => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end > r.start)
    .map(r => ({ start: Math.max(0, r.start), end: Math.min(height, r.end) })).sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  const pages: { top: number; height: number }[] = [];
  for (let top = 0; top < height;) {
    const target = Math.min(top + limit, height);
    const crossing = target < height ? merged.find(r => r.start < target && r.end > target) : undefined;
    const safe = crossing ? Math.floor(crossing.start) : target;
    const end = safe > top ? safe : target;
    pages.push({ top, height: end - top });
    top = end;
  }
  return pages;
}
