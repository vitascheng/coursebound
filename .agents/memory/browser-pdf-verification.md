---
name: Browser PDF verification
description: Remote-browser downloads and asynchronous PDF rendering need byte-level and visual evidence.
---

A remote testing browser's downloaded files are not guaranteed to appear in the project's filesystem. A download-started message proves only that the client initiated a download, not that the PDF is readable.

**Why:** The remote browser could exercise every export button but could not return saved files. Inspecting the actual generated PDF bytes and rendered first/last pages closed that verification gap.

**How to apply:** Verify the generated PDF itself, including parsing, page dimensions, nonblank body content and the final content marker, rather than repeating download clicks or relying on status text. Asynchronous multi-page generation can outlast the screenshot tool's settle period; a loading screenshot is not a rendering failure. Use an explicit completion signal when checking it.
