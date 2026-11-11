---
name: Offline document navigation
description: Why PDF navigation must stay separate from the cached application shell.
---
Treat PDF navigation as a document request, not an app route. Embedded PDFs and PDFs opened in a new tab can both have request mode `navigate`.

**Why:** A navigation handler that saves every successful navigation under the app-shell key can replace the offline app with PDF bytes; its HTML fallback can also be returned in place of a missing PDF.

**How to apply:** When adding document previews or downloads, keep their caching and offline fallback separate from HTML navigation. Never cache partial-range responses as complete files.

Exclude large video/audio streams from offline preparation and service-worker caching entirely.

**Why:** A metadata-only player can create a resource entry that a generic “cache all visited resources” routine later downloads in full; long recordings can exceed a gigabyte.

**How to apply:** Filter media both when collecting precache URLs and when handling precache/fetch events. Leave streaming and range requests to the browser.
