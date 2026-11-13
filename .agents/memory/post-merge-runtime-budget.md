---
name: Post-merge runtime budget
description: Allow setup time for authorized durable-media migrations, not just dependency installation.
---
Budget post-merge setup for the full authorized initialization, including durable-media transfer and integrity verification. Do not shorten its timeout based only on dependency installation speed.

**Why:** A healthy first-run migration of a large course recording exceeded the short setup timeout after account and schema initialization had already succeeded. The timeout was not evidence that the migration was stuck.

**How to apply:** Keep enough bounded time for required data migrations, preserve their idempotent behavior, and verify the complete setup and workflow reconciliation before reporting recovery.
