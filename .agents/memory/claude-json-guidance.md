---
name: Claude guidance JSON and refusals
description: Lessons from moving CourseBound's Socratic guidance to claude-fable-5-1 through Replit AI Integrations.
---
- Fable models have adaptive thinking always on; omit `thinking`, use `output_config.effort: "low"` for ~6s latency. No `response_format`, so ask for JSON-only and extract the first `{...}` block defensively.
- Grounding validation must allow empty citations when `safeFailure` is true: a correct refusal (finished homework request) otherwise gets rejected and silently demoted to the prewritten fallback, which looks like a bug.
**Why:** Observed on 2026-11-06: refusal replies cited nothing and were dropped by the "citations required" check.
**How to apply:** Any new validation rule on model output should be tested with a refusal prompt, not only a happy-path question.
