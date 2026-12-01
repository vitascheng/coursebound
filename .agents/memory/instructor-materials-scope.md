---
name: Instructor materials management scope
description: Instructor teaching/material scope, local document history and safe read-only preview boundaries.
---
Teacher file management must include replacing the built-in textbook, not only managing newly uploaded resources.

**Why:** The creator explicitly chose to include built-in textbook replacement when asked whether management should be limited to new uploads.

**How to apply:** Do not scope file management to supplementary attachments alone. Keep questions, answers and citations bound to the correct source version when a textbook is replaced; never silently attach old answers to a new book.

When real file operations are unavailable, expose clickable, explicitly labelled interface previews instead of leaving every entrance disabled.

**Why:** The creator explicitly requested a preview entrance for teacher upload/management even without the permission needed to enable the real functionality.

**How to apply:** Keep preview input temporary and distinguish it from actual uploading, replacement, deletion and class publishing. Do not turn opening a preview into a permission bypass or a misleading success state.

The Instructor workspace should prioritize conversation, with reporting and file organization available as separate functions. Theme-by-theme recitation drafting is a secondary tool, not the opening screen.

**Why:** The creator disliked opening Instructor view into multiple topic/draft-recitation cards and explicitly asked for a compact, chat-first interface rather than one long page.

**How to apply:** Preserve that hierarchy in future redesigns. Do not put all reporting, file-management and recitation content back onto the initial screen.

First-time teachers should be able to recognize how to complete their core teaching tasks without first learning the entire feature structure.

**Why:** The creator reported feedback that the instructor interface is too complex and asked for a simpler, more refined experience focused on fast first use.

**How to apply:** Evaluate navigation, labels, visible actions and next-step guidance by teacher tasks. Do not equate simplicity with hiding all controls or deleting safeguards; keep common actions discoverable and disclose secondary tools when relevant.

Teacher top-level navigation should have a single Workspace home entry, not separate Instructor and Workspace entries pointing to the same role-specific homepage.

**Why:** The creator identified the two entries as duplicates and explicitly asked to retain only Workspace.

**How to apply:** Keep the role-aware teacher homepage and its existing tools accessible through Workspace; do not remove teacher functionality or alter student navigation to deduplicate the teacher menu.

Supplementary PDFs should be categorized by broad mathematical topic and integrated into the matching supplementary collection, rather than listed only by upload filename.

**Why:** The creator explicitly asked to regroup supplementary PDFs by their major topics.

**How to apply:** Read a new PDF before classifying it; preserve the original document and author credits, and distinguish supplementary reading from the main textbook or numbered lectures.

Multipart supplementary notes should use collection-first navigation: show one named entry at the broad-topic level, and reveal its individual sections only after opening the collection. Videos remain separate peer entries.

**Why:** The creator explicitly asked to group the four induction readings behind one entry rather than flattening them into the proof-methods category.

**How to apply:** Preserve the nested hierarchy and the reader's return-to-collection path when reorganizing supplementary materials.

Supplementary PDFs must open as native, paginated study notes using the same Markdown/LaTeX renderer as other course content, not embedded PDF viewers. AI summaries are explicitly permitted; retain a download-original-PDF button below the reading.

**Why:** The creator rejected the embedded PDF presentation and asked for browsable, LaTeX-typeset content that may be summarized rather than copied exactly.

**How to apply:** Keep source-page references and author attribution, label AI adaptations, disclose mathematical corrections, and leave the original PDF unchanged. This does not authorize solving the documents' open practice problems.

Video sessions belong as separate supplementary-material entries with an embedded player, not as links hidden inside a PDF. The creator explicitly accepted preview-only playback while persistent video storage is unavailable.

**Why:** The creator requested a standalone LaTeX proofwriting recording in supplementary notes and chose “先加入预览” after the storage limitation was explained.

**How to apply:** Clearly label local preview playback; do not imply it works in a published app. Keep large recordings out of code history, application bundles, and offline precaching.

Generated-document history is intentionally local to the current site and browser profile, not a teacher-account service.

**Why:** The creator explicitly chose “先保存到当前浏览器” after being told that account-based, cross-device history would need real login and teacher authorization.

**How to apply:** Preserve the local-only disclosure and original exported versions. Do not imply account synchronization or expose a public shared history as a substitute for private teacher records.

A public, read-only instructor preview using clearly labelled fictional samples is permitted, but is not a teacher account or authorization.

**Why:** The requester explicitly chose a read-only interface preview when real instructor activation was unavailable.

**How to apply:** Keep preview content independent of live instructor containers, classroom records and browser-local teaching history. Do not enable generation, exports, file changes or publishing, mutate roles, or add an Instructor entry to student navigation. Preview completion does not complete real account activation or file publishing.
## Private exports versus course materials

Downloading an already-generated instructor plan/report is a private export, not an upload or class publication. Export only the selected response and its own data snapshot, not the entire conversation or the currently selected filters.

**Why:** Changing the reporting filters must not relabel an earlier response's evidence. A download should neither expose private chat history nor require shared file storage or another AI request.

**How to apply:** Keep generation and export separate, retain simulated/offline/UTC/privacy caveats, and preserve mathematical notation and multilingual text when changing PDF renderers.
