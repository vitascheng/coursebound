import type { InstructorPeriod, InstructorScope, InstructorSnapshot } from "@workspace/api-zod";
import { themes } from "./course";

export const PRIVACY_THRESHOLD = 5;

export function reportingWindow(period: InstructorPeriod, now = new Date()) {
  let start: Date | null = null;
  if (period === "this_week") {
    start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  } else if (period === "last_7_days" || period === "last_24_hours") {
    start = new Date(now.getTime() - (period === "last_24_hours" ? 1 : 7) * 86400000);
  }
  const label = period === "this_week" ? "This week (Monday–now, UTC)"
    : period === "last_7_days" ? "Last 7 days (UTC)" : period === "last_24_hours" ? "Last 24 hours (UTC)" : "All currently shared records";
  return { start, end: now, label };
}

export function instructorSnapshot(
  scope: InstructorScope,
  period: InstructorPeriod,
  counts: { tag: string; count: number }[],
  now = new Date(),
): InstructorSnapshot {
  const window = reportingWindow(period, now);
  const released = themes.map(({ count: baseline, ...theme }) => ({
    ...theme,
    // Never use fictional baseline counts to lift real records above the threshold.
    count: scope === "demo" ? baseline : Number(counts.find(c => c.tag === theme.tag)?.count ?? 0),
  })).filter(t => Number.isSafeInteger(t.count) && t.count >= PRIVACY_THRESHOLD)
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  return {
    scope, period, periodLabel: scope === "demo" ? `${window.label} · illustrative format only` : window.label,
    start: window.start?.toISOString() ?? null,
    end: now.toISOString(), generatedAt: now.toISOString(),
    threshold: PRIVACY_THRESHOLD, themes: released,
    note: scope === "demo"
      ? "Undated simulated sample only; not observations from this week or real student activity. The requested period is an illustrative report format. No real shared-tag records are included."
      : "Only current browser records with sharing enabled and last updated in the selected UTC window are counted. This is not a history of every question. Replaced or withdrawn records are absent. Counts may overlap across themes and are not verified distinct students. Names, transcripts, and below-threshold themes are not available; no week-over-week trend can be inferred.",
  };
}

export function instructorGuard(message: string): string | null {
  if (/transcript|verbatim|which students|student names|student.by.student|identify.*student|who (?:asked|said|needs|struggled)|email|姓名|名单|谁问|哪个学生|原话|聊天记录|逐字/i.test(message)) {
    return "I can describe released concept themes, but I cannot identify students, show individual questions, or retrieve private conversations. Only shared aggregate tags that meet the privacy threshold are available. You can ask for a weekly theme report or teaching priorities instead.";
  }
  if (/^\s*(?:please\s+)?(?:solve|calculate|compute|prove|write (?:a |the )?(?:full |complete )?proof)\b|(?:full|complete|finished) (?:proof|homework solution)|帮我(?:解题|证明)|^(?:请)?(?:求解|解答|证明)/i.test(message)) {
    return "This instructor assistant analyzes student question themes; it does not solve mathematics or produce homework answers. Ask which concepts need attention, request a weekly report, or discuss a teaching response to a released theme.";
  }
  return null;
}

export function instructorSummary(message: string, snapshot: InstructorSnapshot): string {
  const guard = instructorGuard(message);
  if (guard) return guard;
  if (!snapshot.themes.length) {
    return `## Not enough shareable evidence\n\nNo theme is available at the ${snapshot.threshold}-contribution privacy threshold for ${snapshot.periodLabel.toLowerCase()}. I cannot say what students mainly struggled with or identify any below-threshold topic.\n\n${snapshot.note}\n\nInvite voluntary concept-tag sharing or select another reporting window. Do not interpret missing data as an absence of confusion.`;
  }
  const topics = snapshot.themes.map(t => `- **${t.title}: ${t.count} contributions.** ${t.description}`).join("\n");
  const top = snapshot.themes[0];
  return `## ${snapshot.scope === "demo" ? "Illustrative" : "Shared-concept"} report\n\n**Reporting window:** ${snapshot.periodLabel}\n\n${snapshot.note}\n\n### Released question themes\n${topics}\n\n### Teaching priority\nStart a short, anonymous diagnostic discussion on **${top.title.toLowerCase()}**, the most represented released theme in this snapshot. Ask students to explain their reasoning, then use their responses to choose a follow-up activity. This is a teaching suggestion, not evidence about causes, mastery, or every student.\n\nNo private questions, individual identities, or historical trend data are available.`;
}
