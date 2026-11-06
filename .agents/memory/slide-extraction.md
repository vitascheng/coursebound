---
name: Lecture slide PDF extraction quirks
description: Why the slide corpus script hardcodes deck titles and collapses pages.
---
- The 21-128/15-151 decks come in two layouts; the Kuszmaul/Mackey style prints the slide number and a stray "/" before the heading, and "_nopause" PDFs still contain incremental-reveal pages (each a prefix of the next). Keep only the final reveal per heading, strip leading number lines, and hardcode deck titles rather than parsing title slides.
**Why:** Automatic title parsing produced titles like "Class 18: 8"; duplicates inflated retrieval with near-identical hits.
**How to apply:** When new decks arrive, add their title to the TITLES map in the extraction script and rerun it; check `section` headings for digits-only noise.
