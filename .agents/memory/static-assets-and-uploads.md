---
name: Static assets and ignored uploads
description: Chat-uploaded files can load in development without being included in code merges.
---
Copy small, build-time UI images from chat uploads into the app's asset directory before importing them.

**Why:** In this workspace, `attached_assets/*` is ignored by a global Git configuration outside the repository. Vite's upload-directory alias can display a file in preview without ensuring the file survives a code merge.

**How to apply:** Check whether an uploaded asset is tracked or ignored before referencing it. Keep small static UI assets with the frontend source, using bundled imports for base-path-safe URLs. This is not permission to commit large media or runtime user uploads; those still require the appropriate persistent storage.
