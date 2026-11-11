type PromptMessage = {
  role: 'user' | 'assistant';
  content: string;
  guidance?: { safeFailure: boolean; citations: string[] };
};

type PromptOptions = {
  starters: readonly { label: string; prompt: string }[];
  messages: readonly PromptMessage[];
  materials: readonly { id: string; section: string }[];
  draft: string;
  rotation: number;
};

const words = (text: string): string[] => text.toLowerCase().match(/[a-z]{4,}/g) ?? [];
const commonWords = new Set(['what', 'that', 'this', 'with', 'from', 'have', 'does', 'could', 'would', 'help', 'question', 'about', 'when', 'which', 'your', 'into', 'just', 'want', 'some', 'please']);

/** Session-only suggestions: rotate starting points, then follow the actual discussion. */
export function workspacePrompts({ starters, messages, materials, draft, rotation }: PromptOptions): string[] {
  const lastUser = [...messages].reverse().find((message) => message.role === 'user');
  const lastReply = messages.at(-1);
  const context = draft.trim() || lastUser?.content || '';
  const terms = new Set(words(context).filter((word) => !commonWords.has(word)));
  const used = new Set(messages.filter((message) => message.role === 'user').map((message) => message.content.trim().toLowerCase()));
  const prompts: string[] = [];

  if (!draft.trim() && lastReply?.role === 'assistant' && !lastReply.guidance?.safeFailure) {
    // Use the guide's own question, not an invented answer or an assignment solution.
    const question = lastReply.content.match(/[^.!?\n]+\?/g)?.map((part) => part.trim()).filter((part) => part.length >= 15 && part.length <= 200).at(-1);
    if (question) prompts.push(`Could you give me a smaller hint for this question: “${question}”`);
    const source = materials.find((material) => material.id === lastReply.guidance?.citations[0]);
    if (source) prompts.push(`How can I use “${source.section}” to check my next reasoning step?`);
  }

  const pool = starters.filter((starter) => starter.label !== 'Out-of-scope example' && !used.has(starter.prompt.trim().toLowerCase()));
  const offset = pool.length ? ((rotation % pool.length) + pool.length) % pool.length : 0;
  const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
  const ranked = rotated.map((starter, index) => ({
    prompt: starter.prompt,
    score: words(`${starter.label} ${starter.prompt}`).reduce((score, word) => score + (terms.has(word) ? 1 : 0), 0),
    index,
  })).sort((a, b) => b.score - a.score || a.index - b.index);

  prompts.push(...ranked.map((starter) => starter.prompt));
  // Still offer a way forward if every starting point has already been used.
  prompts.push(
    'Could you help me identify the definition I need for my next reasoning step?',
    'How can I check whether my argument justifies the claim without assuming it?',
  );
  const unique = [...new Set(prompts)];
  const unused = unique.filter((prompt) => !used.has(prompt.trim().toLowerCase()));
  return (unused.length >= 2 ? unused : unique).slice(0, 2);
}
