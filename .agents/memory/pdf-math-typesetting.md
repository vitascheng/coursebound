---
name: PDF math re-typesetting pipeline
description: How flattened PDF math text is made readable (LLM to Markdown+LaTeX, KaTeX render) and the pitfalls.
---
- Flattened PDF extraction (sums/fractions split across lines) is unreadable to students; rendering it with KaTeX alone does nothing. The working approach: an offline batch job asks the LLM to re-typeset each page into Markdown with $..$ LaTeX and to append `<!-- check: ... -->` lines for uncertain reconstructions; the UI shows those as "verify against the original" and keeps a raw-extraction toggle.
- Batch jobs over hundreds of pages must save incrementally (every N items) and be resumable by ID; a single write at the end loses everything on one failure.
**Why:** The user asked for correct formulas, clear line breaks, and page-by-page navigation instead of long scrolling; faithful re-typesetting plus verification notes satisfies both readability and the "no invented math" constraint.
**How to apply:** New PDFs → re-extract → run the formatter for the new ID prefix only. Prompt the tutor model to emit LaTeX too, since chat replies render through the same Markdown component.
