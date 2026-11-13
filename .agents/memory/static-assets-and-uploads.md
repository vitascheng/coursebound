---
name: Static assets and ignored uploads
description: Chat-uploaded files can load in development without being included in code merges.
---
Copy small, immutable build-time assets (including UI images and original supplementary PDFs) from chat uploads into the app's tracked asset directory before referencing them.

**Why:** In this workspace, `attached_assets/*` is ignored by a global Git configuration outside the repository. Vite's upload-directory alias can display a file in preview without ensuring the file survives a code merge or task fork. Missing supplementary originals have also prevented the entire app from loading through static imports.

**How to apply:** Check physical availability as well as whether an uploaded asset is tracked or ignored: forked task workspaces can omit ignored originals entirely. An empty storage bucket or successful typecheck does not establish that original bytes are available. Keep small immutable assets with the frontend source, using base-path-safe bundled URLs. Verify recovered originals against recorded provenance; never reconstruct an “original” from AI notes. If an original is absent, disclose that on its reading page rather than breaking unrelated pages or offering a false download. This is not permission to commit large media or runtime user uploads; those still require the appropriate persistent storage.
