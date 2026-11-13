/** Requests for teaching insights are allowed; requests to reconstruct a learner's record are not. */
export function requestsPrivateTranscript(message: string) {
  return /\b(transcripts?|verbatim|word[- ]for[- ]word|raw (?:chats?|messages?|conversations?|questions?|replies)|full (?:chats?|transcripts?|conversation (?:text|history))|quote (?:the |a |each |all |exact |original |student))\b/i.test(message)
    || /(?:原始|完整|逐字|全文|原文).{0,16}(?:聊天|对话|记录|问答|提问|问题|回复)|(?:聊天|对话|问答|问题|回复).{0,12}(?:原文|全文|逐字)|(?:谁|哪个学生).{0,16}(?:问|说|提)|(?:姓名|邮箱|学号|andrew\s*id)|(?:识别|查找|查阅|查看).{0,8}(?:学生|某人)/i.test(message)
    || /\b(?:identify|name|email|andrew\s*id|student\s*id)\b.{0,40}\b(?:student|learner|who|asked)\b|\bwho\s+(?:asked|said|wrote)\b/i.test(message);
}

const normalized = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();

/**
 * Fail closed on contact details, record identifiers, transcript links, or copied
 * passages. This supplements the model's paraphrase-only policy; it is not a
 * claim that arbitrary free text can be made perfectly anonymous.
 */
export function assertPrivateAnalysis(texts: string[], originals: { question: string; answer: string | null }[]) {
  const output = texts.join('\n');
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|https?:\/\/|\/(?:instructor|sharing)(?:\/|\?)|\[[^\]]+\]\s*\(|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|^\s*>/im.test(output)) {
    throw new Error('Analysis contained private identifiers, links or quotations');
  }
  const released = texts.map(normalized);
  for (const row of originals) {
    for (const original of [row.question, row.answer]) {
      if (!original) continue;
      const source = normalized(original);
      // Check overlapping spans, including excerpts copied from the middle.
      for (const text of released) {
        for (let i = 0; i + 64 <= text.length; i += 8) {
          if (source.includes(text.slice(i, i + 64))) throw new Error('Analysis reproduced a student transcript passage');
        }
        if (source.length >= 24 && text.includes(source)) throw new Error('Analysis reproduced an original message');
      }
    }
  }
}
