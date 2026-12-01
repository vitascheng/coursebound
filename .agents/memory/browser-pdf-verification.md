---
name: Browser PDF verification
description: Remote-browser PDF transfers and rendering need evidence separate from app authentication.
---

A remote testing browser's downloaded files are not guaranteed to appear in the project's filesystem. A download-started message proves only that the client initiated a download, not that the PDF is readable.

**Why:** The remote browser could exercise every export button but could not return saved files. Inspecting the actual generated PDF bytes and rendered first/last pages closed that verification gap.

**How to apply:** Verify the generated PDF itself, including parsing, page dimensions, nonblank body content and the final content marker, rather than repeating download clicks or relying on status text. Asynchronous multi-page generation can outlast the screenshot tool's settle period; a loading screenshot is not a rendering failure. Use an explicit completion signal when checking it.

A verified teacher session does not necessarily authorize the testing browser to attach a locally generated PDF.

**Why:** A signed-in instructor test could read Files and reuse an editing draft, but the browser tool rejected fixture attachment with “This browser upload is not authorized” before any upload resource was created. This did not establish a failure of the application's upload permissions.

**How to apply:** Distinguish a browser-tool attachment restriction from an HTTP failure in the app. Do not bypass it or manufacture a session. Use permitted existing-file checks where safe, preserve real content and drafts, and explicitly leave actual new-file upload/publication unverified if no authorized fixture path is available.
