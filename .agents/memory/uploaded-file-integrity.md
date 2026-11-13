---
name: Uploaded-file integrity
description: Why private course uploads are sealed before publication and review stays separate.
---
Upload completion does not revoke a presigned PUT URL. Deleting the staging object does not revoke it either: the URL may recreate or overwrite that staging key until it expires. Never treat that key as an immutable published version.

**Why:** A textbook version must continue to identify the exact bytes that were extracted and verified. Otherwise a still-valid upload URL could change the file after its citations and exercise bindings were built.

**How to apply:** Validate and hash a generation-pinned staging object, copy it to a fresh private version key, and serve the sealed generation only after server-side publication checks. Keep historical editions separate. Failed or interrupted staging uploads can be cleaned up after expiry; retained textbook versions are not disposable staging data.

Storage deletion cannot be rolled back with a PostgreSQL transaction. Expired workers must be unable to publish even if a cleaner deletes bytes and then crashes before committing its lease fence.

**Why:** Holding a database row lock during object deletion alone is insufficient: process exit rolls back database changes but leaves the object deleted.

**How to apply:** Pair cleanup's lease checks with a completion-side lease-expiry check. A failed database commit response also does not prove a sealed object is unreferenced; defer its deletion until durable references can be checked.

Formatter warnings and tutor exclusions are suggestions until faculty review. The verified exclusion list becomes authoritative only with explicit source comparison; never activate a new edition merely because AI preparation finished.

**Why:** Human review must be able to resolve uncertain transcription without treating AI confidence as source approval.

**How to apply:** Default uncertain/answer/exam pages to excluded, require deliberate faculty verification, preserve visible verification notes, and never import solutions from another edition.

Private media streams must tolerate a browser cancelling a request before storage sends its response.

**Why:** The GCS SDK's late-response pipeline can throw outside the returned stream when an early seek destroys it, terminating the API process even with a stream error handler.

**How to apply:** Use abort-safe native HTTP streaming with existing sidecar authentication and pinned generations for serving media. Test real playback and seeking; small successful range requests alone do not exercise the cancellation race.
