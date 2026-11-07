---
name: PDF math re-typesetting pipeline
description: How flattened PDF math text is made readable (LLM to Markdown+LaTeX, KaTeX render) and the pitfalls.
---
- Flattened PDF extraction (sums/fractions split across lines) is unreadable to students; rendering it with KaTeX alone does nothing. The working approach: an offline batch job asks the LLM to re-typeset each page into Markdown with $..$ LaTeX and to append `<!-- check: ... -->` lines for uncertain reconstructions; the UI shows those as "verify against the original" and keeps a raw-extraction toggle.
- Batch jobs over hundreds of pages must save incrementally (every N items) and be resumable by ID; a single write at the end loses everything on one failure.
**Why:** The user asked for correct formulas, clear line breaks, and page-by-page navigation instead of long scrolling; faithful re-typesetting plus verification notes satisfies both readability and the "no invented math" constraint.
**How to apply:** New PDFs → re-extract → run the formatter for the new ID prefix only. Prompt the tutor model to emit LaTeX too, since chat replies render through the same Markdown component.

Exercise numbers are not reliable visual crop boundaries: a number may sit halfway down its truth table, and adjacent questions may share a row. Use the full page for visual transcription when the problem layout is not boxed.

**Why:** Cropping from one question number to the next can remove table headers or rows even when the extracted prose and numbering appear complete.

**How to apply:** Preserve visual context for table/diagram questions, then select the requested exercise by its exact number. Remove only outer running page counters; standalone digits inside the content may belong to fractions or matrices.

PDF running headers are not reading titles. A first-long-line heuristic can select the same section header on almost every page even when the chapter/section grouping is correct. Numbered definitions and theorems are content items, not new subsections.

**Why:** A correct chapter overview hid a repeated-title problem inside the textbook sections; students could not distinguish the different readings.

**How to apply:** Use the PDF table of contents for section ownership and the actual content headings or explicitly emphasized defined terms for reading labels. Check the section's reading list and an individual reading, not only the chapter overview. Preserve source IDs, original section numbering and mathematical content.
