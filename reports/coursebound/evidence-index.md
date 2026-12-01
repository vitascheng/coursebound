# CourseBound — Claim and Evidence Index

This is a working evidence register for the final presentation. It distinguishes current implementation evidence, recorded verification, team-supplied information and proposed future evaluation. It is not a new test run or a completed user study.

## E01 — Course-grounded guidance

**Supported claim:** The private tutor retrieves course evidence, requests one grounded next step and validates response structure and citation identifiers.

**Source:** `artifacts/api-server/src/lib/guidance.ts`.

**Important limit:** Source and citation checks do not establish that a mathematical argument is correct. Insufficient retrieval must be disclosed; it does not prove the whole course lacks a topic. Do not describe this implementation as fine-tuning or vector-database retrieval without separate evidence.

## E02 — Personal history and public course discussion are separate

**Supported claim:** Saved personal topics belong to the student's account. Class Q&A stores only explicitly submitted public questions and human replies.

**Sources:** `artifacts/coursebound/src/pages/privacy.tsx`, `artifacts/coursebound/src/pages/classroom.tsx`.

**Important limit:** “Public” means visible to accounts signed in to this app, not a verified course roster. Private in-app access control does not imply zero external processing of online AI prompts.

## E03 — Opted-in teaching analysis is not transcript access

**Supported claim:** Teaching analysis uses explicitly authorized future question/AI-reply pairs. Instructors receive paraphrased learning insights, not a browseable original-chat archive.

**Sources:** `artifacts/api-server/src/lib/shared-chat-analysis.ts`, `artifacts/api-server/src/lib/analysis-privacy.ts`, `artifacts/coursebound/src/pages/privacy.tsx`.

**Important limits:** Voluntary contributions do not represent the whole class. Conversation/exchange counts are not unique student counts. Filtering cannot guarantee anonymity. Previously saved or downloaded reports cannot be recalled after withdrawal.

## E04 — Instructor work is task-oriented and role-checked

**Supported claim:** The teaching workspace opens with analysis chat, with report, recitation and quiz tools available separately. Application navigation does not grant instructor authorization.

**Sources:** `artifacts/coursebound/src/pages/instructor.tsx`, `artifacts/api-server/src/lib/classroom.test.ts`.

**Important limit:** A teacher-role label is an app permission, not evidence of institutional endorsement. The public instructor preview is fictional and read-only.

## E05 — Recorded automated verification

**Recorded result:** 17 relevant checks passed in the earlier classroom/moderation run: 13 API tests and 4 cache/confirmation/source-regression checks.

**Sources:** `artifacts/api-server/src/lib/classroom.test.ts`, `artifacts/coursebound/src/lib/classroom-moderation.test.ts`, the recorded verification result in the project conversation.

**Scope:** Anonymous/student access restrictions, server-derived roles, forged identity rejection, session rejection, posting and pagination, instructor-only deletion, cascade removal, unrelated-discussion preservation, concurrent replies, cache cancellation and account/topic confirmation binding.

**Important limits:** This is not the whole-project test count. The source-regression check is not a substitute for a browser journey. This index does not rerun the suite or claim a new result.

## E06 — Recorded instructor browser verification

**Recorded result:** With a genuine instructor sign-in, a uniquely named temporary public question and reply were created. Cancelling deletion preserved the question, reply and unsent reply draft. Confirming deletion returned to the list; after reload, both the removed question and its replies returned 404. The pre-existing discussion remained untouched.

**Source:** The recorded classroom moderation browser verification in the project conversation.

**Important limits:** This was functional verification, not a formal usability study or a learning-outcome experiment. Do not publish private account identifiers or unrelated classroom messages from verification screenshots. Screenshot availability and permitted crops must be checked before export.

## E07 — Feedback-driven interface changes

**Supported feedback-to-change pairs:**

- Instructor complexity → a chat-first workspace and clearer task/navigation grouping.
- Different student/instructor visual styles → a shared hierarchy and consistent upper-right account placement.
- Repeated privacy navigation → Privacy remains under Help & demo rather than duplicating the main navigation.
- Missing public-topic moderation → an instructor-only delete action with explicit confirmation.

**Sources:** Project feedback in the conversation; `artifacts/coursebound/src/pages/instructor.tsx`, `artifacts/coursebound/src/pages/classroom.tsx`, `.agents/memory/shared-interface-style.md`.

**Important limit:** Call these project/prototype feedback and iterations. No formal interview count, usability improvement percentage or classroom-wide research result has been supplied.

## E08 — Known engineering limitation

**Recorded result:** CourseBound frontend and API-specific typechecks passed in the recorded run, while the full workspace check was blocked by pre-existing QA-script dependency/relative-import errors.

**Source:** The recorded typecheck output; the unresolved imports in `scripts/src/qa-file-edit-draft.ts`.

**Important limits:** Do not claim every project check passes. This reporting task does not repair or conceal the legacy issue.

## E09 — Team contributions

**Team-supplied facts:**

- Ray Zhu: overall project direction and planning; initial prototype.
- Vitas Cheng: practical prototype modification and implementation of the project plan.

**Source:** The team confirmation supplied for this reporting task.

**Important limit:** Do not infer detailed coding ownership, week-by-week work, hours, testing responsibility or speaking assignments from these broad roles.

## E10 — Future evaluation, not established impact

**Proposed next work:** Task-based sessions with intended students and instructors; human review of mathematical accuracy; checks of consent/withdrawal comprehension; a pilot that evaluates reasoning support and possible over-reliance.

**Status:** Proposed. No participant numbers, learning-gain estimates or success rates have been supplied.

**Important limit:** A functional prototype and passing targeted checks are not evidence that learning outcomes improved.
