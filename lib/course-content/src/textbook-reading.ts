import pages from "./textbook.json";
import formatted from "./formatted.json";

export type TextbookReading = {
  title: string;
  preview: string;
  contentLabels: string[];
  markdown: string;
};

const sourceMap = new Map(pages.map(page => [page.id, page]));
const chapterHeadings = new Map(pages.flatMap(page => {
  const heading = page.section.split(" · book p.")[0];
  const match = /^([0-9AB]+)\s+/.exec(heading);
  return match ? [[match[1], heading] as const] : [];
}));
const readable = formatted as Record<string, { markdown: string }>;
const normalize = (s: string) => s.replace(/[*_`]/g, "").replace(/[.:·–—-]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
const numberedItem = /^(Definition|Axiom|Theorem|Proposition|Corollary|Strategy|Example|Exercise|Discussion)\s+([0-9AB]+(?:\.\d+){1,2})\b/i;
const generic = /^(?:proof(?:\s*\(continued\))?|solution|remark|remarks|latex tip|typesetting tip|check|scratch work)$/i;

/** Use actual content headings, never a PDF running header, as a reading title.
 * This changes presentation only: source IDs, book sections and formulas stay intact.
 */
export function textbookReadingForSource(id: string): TextbookReading | undefined {
  const source = sourceMap.get(id);
  const original = readable[id]?.markdown;
  if (!source || !original) return undefined;
  const section = source.section.split(" · book p.")[0];
  const sectionNumber = section.match(/^[0-9AB]+(?:\.\d+)?/)?.[0] ?? "";
  const sectionTitle = section.replace(/^[0-9AB]+(?:\.\d+)?\s+/, "");
  const intro = !sectionNumber.includes(".");
  const chapterHeading = chapterHeadings.get(sectionNumber.split(".")[0]);
  const isRunningHeader = (heading: string) => {
    const text = normalize(heading).replace(/^(?:section|chapter|appendix)\s+/, "");
    return text === normalize(section) || text === normalize(sectionNumber) || text === normalize(sectionTitle)
      || (chapterHeading !== undefined && text === normalize(chapterHeading))
      || new RegExp(`^(?:chapter|appendix)\\s+${sectionNumber.split(".")[0]}(?:[.\\s]|$)`, "i").test(heading);
  };
  // Only remove heading lines, not prose, standalone digits, or mathematical content.
  const markdown = original.split("\n").filter(line => {
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    return !heading || !isRunningHeader(heading[1]);
  }).join("\n").trim();
  const matches = [...markdown.matchAll(/^#{1,6}\s+(.+)$/gm)];
  const headings = matches.map((m, i) => {
    const label = m[1].trim();
    const body = markdown.slice(m.index + m[0].length, matches[i + 1]?.index ?? markdown.length).trim();
    let title = label;
    // The formatter often emphasizes the exact term being defined. Reuse that
    // source wording rather than inventing an AI topic or a new section number.
    if (/^(?:Definition|Axiom)\s+[0-9AB]+(?:\.\d+){1,2}\s*$/i.test(label)) {
      const terms = [...body.split(/\n\s*\n/)[0].matchAll(/\*\*([^*\n]+)\*\*/g)]
        .map(term => term[1].trim()).filter(term => term.length >= 3 && term.length <= 70
          && !/^(?:if|if and only if|true|false|proof|note|let|suppose|important)$/i.test(term));
      if (terms[0]) title += ` · ${terms[0][0].toUpperCase()}${terms[0].slice(1)}`;
    }
    return { label, title, body };
  }).filter(h => !generic.test(h.label));
  const teaching = headings.filter(h => !/^(?:Exercise|Discussion)\b/i.test(h.label));
  const primary = teaching.find(h => !numberedItem.test(h.label) || h.title !== h.label || /[·:—]/.test(h.label))
    ?? teaching[0] ?? headings[0];
  const title = intro ? `${/^[AB]$/.test(sectionNumber) ? "Appendix" : "Chapter"} introduction · ${sectionTitle}`
    : primary?.title ?? `Continuing ${sectionTitle}`;
  const prose = (primary?.body || markdown).split(/\n\s*\n/).map(s => s.trim())
    .find(s => !/^(?:#|\$\$|\\\[|\\begin|\||```)/.test(s) && /[A-Za-z]{3}/.test(s));
  const preview = prose?.replace(/\n/g, " ") ?? (intro ? "Chapter opening page." : "Continue the reading and argument from the preceding page.");
  return {
    title,
    preview,
    contentLabels: headings.map(h => h.title),
    markdown: markdown || original,
  };
}
