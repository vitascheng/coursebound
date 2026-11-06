---
name: Long-lived preview failures
description: Interpreting hook crashes that appear only in an existing preview session.
---
Do not dismiss a reported React hook crash just because a fresh screenshot loads normally. Distinguish clean startup from an existing tab's dependency and offline-cache history.

**Why:** The creator reported a null hook dispatcher while fresh captures of the same routes were healthy. Inspection found a version-agnostic offline fallback risk, but no stack from the affected tab was available to prove it caused that report.

**How to apply:** Check versioned module loading and offline upgrade behavior as well as clean startup. Describe prevention fixes separately from a confirmed root cause. Avoid automatic reloads: CourseBound conversations are intentionally memory-only, so a reload discards them.
