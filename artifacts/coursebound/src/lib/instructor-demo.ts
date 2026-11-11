import type { InstructorPeriod, InstructorReply, InstructorScope } from '@workspace/api-client-react';
import { offlineInsights, offlinePlan, planToMarkdown } from './offline-data';

/** No network or student transcript access. Explicitly simulated offline analysis. */
export function instructorDemoReply(
  message: string,
  scope: InstructorScope,
  period: InstructorPeriod,
  simulatedTags: string[],
): InstructorReply {
  const now = new Date().toISOString();
  const insights = offlineInsights(simulatedTags);
  const periodName = period === 'last_24_hours' ? 'Last 24 hours' : period === 'this_week' ? 'This week (UTC)' : period === 'last_7_days' ? 'Last 7 days (UTC)' : 'All available';
  const snapshot: InstructorReply['snapshot'] = {
    scope, period, periodLabel: `${periodName} · illustrative format only`,
    start: null, end: now, generatedAt: now, threshold: insights.threshold,
    themes: scope === 'demo' ? insights.themes.slice().sort((a, b) => b.count - a.count) : [],
    note: scope === 'demo'
      ? 'Offline simulated sample only, including this browser’s simulated tags. Undated sample, not actual weekly student activity. No real shared data or transcripts are accessed.'
      : 'Shared-only data is unavailable offline. Reconnect to request a fresh privacy-filtered aggregate; no saved reports are used as evidence.',
  };
  let content: string;
  if (scope === 'shared') {
    content = '## Shared data is unavailable offline\n\nReconnect in Online mode to analyze current shared-tag aggregates. I cannot generate a real weekly report from the simulated sample.';
  } else if (/transcript|verbatim|which students|student names|who (?:asked|said|needs)|email|姓名|名单|谁问|原话|聊天记录/i.test(message)) {
    content = 'I cannot identify students or retrieve individual questions or private conversations. Only privacy-filtered concept themes are available. Ask for an aggregate weekly report or teaching priorities instead.';
  } else if (/^\s*(?:please\s+)?(?:solve|prove|calculate|compute)\b|(?:full|complete) proof|帮我(?:解题|证明)|^(?:请)?(?:求解|解答|证明)/i.test(message)) {
    content = 'This instructor assistant analyzes student question themes, not mathematics exercises or homework answers. Ask for a report on the released themes or how to address them in class.';
  } else if (/\b(?:plan|recitation|lesson)\b|备课|教案|计划/i.test(message) && !/weekly report|周报/i.test(message)) {
    const top = snapshot.themes.find(t => t.count >= snapshot.threshold);
    content = `## Illustrative teaching plan · offline bundled template\n\n${snapshot.note}\n\n${top
      ? planToMarkdown(offlinePlan(top.tag), 'Offline bundled template, not a live AI-generated plan')
      : 'There is insufficient released evidence to select a teaching priority.'}\n\nTheme counts may overlap; they are not unique student totals. This template is for instructor review, not publication.`;
  } else {
    const themes = snapshot.themes.map(t => `- **${t.title} — ${t.count} simulated contributions.** ${t.description}`).join('\n');
    const top = snapshot.themes[0];
    content = `## Illustrative report · offline rule-based summary\n\n${snapshot.note}\n\n### Released question themes\n${themes || 'No theme reaches the privacy threshold.'}\n\n### Suggested teaching response\n${top ? `Start with **${top.title.toLowerCase()}**, the largest released theme in this simulated sample. Invite an anonymous explanation of the reasoning, compare approaches, and use a short exit check to choose the next teaching activity.` : 'There is not enough evidence to prioritize a concept.'}\n\nCounts may overlap across themes; they are not unique student totals. No historical trends, exact student questions, or causes of confusion can be inferred. This offline summary is not a live AI response.`;
  }
  return { content, mode: 'fallback', snapshot };
}
