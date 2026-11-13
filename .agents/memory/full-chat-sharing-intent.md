---
name: Full-chat sharing intent
description: Full question-and-AI context is retained for AI-mediated teaching analysis, never direct instructor transcript access.
---
The creator rejected a handful of fixed concept labels as insufficient evidence for understanding students' difficulties. They explicitly selected **“学生问题和 AI 回复”**, not student questions alone, as the shared unit for teacher questions and weekly reports.

**Why:** The desired analysis must preserve the actual difficulty, what guidance was already tried, and the student's follow-up context, rather than assuming every question fits an induction-tag vocabulary.

**How to apply:** Treat dynamic explanations of concrete difficulties as the goal, not merely larger tag counts. Do not silently substitute tag-only analysis when a full-text request fails. Preserve the distinction between uncertain evidence and established mathematical correctness.

Student questions and AI replies belong in the database for **AI-mediated instructor chat and weekly reports, not direct teacher access to originals**. Teachers must not browse, search, open or export students' transcripts, even when those students opted into teaching analysis.

**Why:** The creator explicitly corrected the earlier interpretation: “我没有让你允许老师直接访问学生的chat，而是chat保存在数据库，老师可以通过和ai chat bot和其他weekly report获取到这些信息”. Keeping substantive context should not mean making original chats readable.

**How to apply:** Enforce this on the server as well as the UI. Retain full authorized evidence internally, but release paraphrased learning difficulties, guidance already tried, unresolved questions and teaching suggestions. Do not release original-message links, stable record identifiers, quotations or student identity details. Preserve the student's own account-bound history and contribution review. Reject requests to reconstruct originals; do not describe AI filtering as guaranteed anonymity. Do not delete existing chats or broaden consent to implement this boundary.

Earlier sharing permission covered tags, not full private text. The creator accepted a separate future-only full-chat confirmation after that distinction was explained.

**Why:** Expanding the meaning of an existing checked box would expose conversations under a permission the student never gave.

**How to apply:** Never infer full-chat permission from legacy defaults or personal history persistence. Neither earlier private messages nor their summaries may supply context for a reply contributed to teaching analysis. Keep AI-mediated analysis separate from public Class Q&A.

Newly registered students should review preselected full-chat and concept-tag recommendations, but full-chat sharing must remain inactive until they explicitly confirm. Existing users retain their actual choices.

**Why:** When asked to distinguish default recommendations from authorization, the creator explicitly chose “新用户默认勾选并确认”, rather than resetting all users.

**How to apply:** Scope the welcome review to future registrations, not merely accounts lacking a consent record. Both accepting and declining must persist. Keep earlier private conversations private and never re-enable an existing opt-out as part of a redesign.
