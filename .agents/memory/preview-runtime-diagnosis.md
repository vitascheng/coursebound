---
name: Long-lived preview failures
description: Distinguishing clean captures and setup success from actual long-lived preview and service health.
---
Do not dismiss a reported React hook crash just because a fresh screenshot loads normally. Distinguish clean startup from an existing tab's dependency and offline-cache history.

**Why:** The creator reported a null hook dispatcher while fresh captures of the same routes were healthy. Inspection found a version-agnostic offline fallback risk, but no stack from the affected tab was available to prove it caused that report.

**How to apply:** Check versioned module loading and offline upgrade behavior as well as clean startup. Describe prevention fixes separately from a confirmed root cause. Avoid automatic reloads: CourseBound conversations are intentionally memory-only, so a reload discards them.

A successful setup/reconciliation result does not by itself prove that every managed service started successfully.

**Why:** A previous application child can remain bound to its listener while the replacement exits with an address-in-use error, even after setup reports success.

**How to apply:** Check the managed workflow logs and actual listener ownership. Stop only a verified stale application child, then restart the existing managed service; do not change ports or add a duplicate workflow to hide the conflict.
