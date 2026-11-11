---
name: Uploaded-file integrity
description: Why private course uploads are sealed before publication and review stays separate.
---
Upload completion does not revoke a presigned PUT URL. Deleting the staging object does not revoke it either: the URL may recreate or overwrite that staging key until it expires. Never treat that key as an immutable published version.

**Why:** A textbook version must continue to identify the exact bytes that were extracted and verified. Otherwise a still-valid upload URL could change the file after its citations and exercise bindings were built.

**How to apply:** Validate and hash a generation-pinned staging object, copy it to a fresh private version key, and serve the sealed generation only after server-side publication checks. Keep historical editions separate. Failed or interrupted staging uploads can be cleaned up after expiry; retained textbook versions are not disposable staging data.

Formatter warnings and tutor exclusions are suggestions until faculty review. The verified exclusion list becomes authoritative only with explicit source comparison; never activate a new edition merely because AI preparation finished.

**Why:** Human review must be able to resolve uncertain transcription without treating AI confidence as source approval.

**How to apply:** Default uncertain/answer/exam pages to excluded, require deliberate faculty verification, preserve visible verification notes, and never import solutions from another edition.
