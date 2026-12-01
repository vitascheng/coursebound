# CourseBound
## Project Production Plan

**Status:** Retrospective production summary and proposed next validation. This document was prepared for the final submission; it is not an original, dated pre-production schedule.

**Team:** Ray Zhu and Vitas Cheng  
**Demonstration context:** MATH 128 Mathematical Concepts and Proofs  
**Deadline:** Not supplied  
**Product state:** Functional prototype; application changes frozen for this reporting task.

### 1. Purpose and intended users

The design premise is that some students hesitate to approach an instructor directly. Their questions, confusion or ideas can remain unspoken, while teachers see only those willing to participate openly. CourseBound aims to lower the pressure of expression and help teachers understand students beyond who speaks in class. These barriers are design assumptions, not findings from a completed user study.

The intended users are students and instructors across course subjects, especially students who want to clarify a question before deciding how to communicate it. Private AI support, explicit public Class Q&A and opted-in teaching insights form different parts of the interaction model. Teachers can reply publicly and use authorized insights to adjust teaching; they cannot browse private tutor histories.

MATH 128 Mathematical Concepts and Proofs is the current implementation and demonstration context, not the intended subject boundary. Other courses require suitable sources, guidance rules and evaluation; plug-and-play multi-course configuration and validated cross-subject effectiveness are not claimed.

### 2. Scope and acceptance criteria

| Included in the prototype | Evidence of an acceptable implementation |
| --- | --- |
| Course materials and private support | Learners can explore confusion and clarify questions with cited guidance or an explicit insufficient-evidence response. |
| Personal study continuity | Signed-in personal topics remain account-owned; guest conversations remain session-only. |
| Instructor tools | Verified instructors receive paraphrased insights from opted-in exchanges, supporting understanding without original private-chat access. |
| Public Class Q&A | Students explicitly submit questions in their chosen wording; human teachers can reply separately from private tutoring. |
| Role-safe moderation | Only instructors can delete a public topic; confirmation describes removal of all replies. |

The project is not an unrestricted answer engine, automatic grading system, verified class roster or substitute for student–teacher communication. No proven reduction in communication pressure, representative class feedback, user study, production service commitment or fine-tuned model is implied.

<!-- pagebreak -->

## System design and decisions

### 3. Architecture

The interface uses React and TypeScript. An Express API applies account and role checks. OpenAPI and generated Zod contracts coordinate requests and responses. PostgreSQL stores accounts, persistent personal topics and shared application records. The guidance service retrieves course evidence and calls Anthropic Claude, then checks response structure and citation identifiers.

The private-support generation path is: **interface → authenticated API where required → course context → model → response checks → source-linked interface**. Explicit public posts go to human Q&A. Separately opted-in exchanges can inform paraphrased teaching insights. These paths are not automatic stages through which every private question passes.

### 4. Why these decisions

| Decision | Purpose and trade-off |
| --- | --- |
| Course-bounded evidence | Increases alignment with the available materials; retrieval gaps must be disclosed rather than treated as proof that the course lacks a topic. |
| Private clarification before public expression | Gives students space to explore uncertainty before deciding what to communicate; whether this feels lower-pressure still needs evaluation. |
| Math-specific next-step guidance | The current prototype prioritizes reasoning rather than completed assigned proofs. Other courses need appropriate pedagogical rules, not a copied mathematics prompt. |
| Structured model output and citation checks | Makes output usable and traceable; it does not prove semantic or mathematical correctness. |
| A shared visual language | Reduces unnecessary differences between student and teacher experiences without merging their permissions. |
| Server-side authorization | Prevents a browser role field or hidden button from deciding who may perform instructor actions. |

### 5. Three distinct data paths

- **Personal study:** Account-owned history for signed-in learners; not automatically posted publicly or made browseable by instructors.
- **Class Q&A:** Questions and human replies become visible to signed-in app accounts only after explicit submission. App sign-in is not proof of course enrollment.
- **Teaching analysis:** Explicitly opted-in future question/AI-reply pairs support internal analysis. Instructors receive paraphrased insights, not access to original private chats.

Withdrawal excludes contributed evidence from future analysis but cannot recall reports already saved or downloaded. Online prompts still reach an external AI service when teaching-analysis sharing is off; private in-app access does not mean zero external processing.

<!-- pagebreak -->

## Production process and ownership

### 6. Confirmed responsibilities

| Member | Team-confirmed responsibility |
| --- | --- |
| Ray Zhu | Project direction, overall planning and creation of the initial prototype. |
| Vitas Cheng | Practical prototype modification, refinement and implementation of the project plan. |

More detailed coding ownership, hours and week-by-week contributions were not supplied. Individual reflections should document those from each member's actual records, not infer them from these broad roles.

### 7. Retrospective milestones

The following is an organizational summary of observed work, not a claim that an original dated schedule was followed.

| Milestone | Output and evidence boundary |
| --- | --- |
| Frame the interaction goal | Help students express themselves and teachers understand; the current prototype demonstrates this through a mathematics course, not a measured prevalence estimate. |
| Establish the prototype | Material browsing, private guidance, persistent topics, teaching tools and public Q&A. |
| Refine through feedback | A simpler teacher entry point, consistent cross-role presentation, less duplicated navigation and topic moderation. |
| Verify selected flows | Recorded automated classroom/moderation checks and an authorized instructor browser journey. |
| Document and communicate | English presentation, plan, demo guide, one-pager and reflection templates; positioning revised to foreground interaction beyond the math example. |

### 8. Resources and dependencies

The prototype depends on course sources, a running web/API environment, a database, persistent file services for applicable material operations, and an external AI service for live generation. Offline Demo uses prewritten responses, not an offline language model.

The team has not supplied verified cost, latency, concurrent-user capacity or weekly-hours measurements. Those should be measured in a future pilot instead of estimated and presented as achieved results.

A deployment-status lookup during preparation found no active published production URL. Current prototype access is through the development preview and may require workspace access. This reporting task does not publish the application or create demonstration accounts.

<!-- pagebreak -->

## Feedback, testing and release boundaries

### 9. Feedback-driven changes

| Project feedback | Implemented response |
| --- | --- |
| Teacher tools felt too complex | A chat-first workspace with clearer task grouping and navigation. |
| Student and teacher interfaces looked inconsistent | Shared hierarchy, typography treatment and upper-right account identity. |
| Privacy navigation was duplicated | Privacy controls remain available through Help & demo without the redundant main-navigation entry. |
| Teachers could not remove a public topic | Instructor-only deletion, a permanent-deletion warning and removal of the topic's replies. |

These are project/prototype feedback records. No formal usability-study participant count or quantified improvement has been supplied.

### 10. Recorded verification

The recorded relevant suite passed **13 API tests and 4 cache/UI-safety regression checks**. Coverage includes anonymous/student restrictions, server-derived roles, forged identity rejection, session rejection, posting and pagination, instructor-only deletion, cascade removal, unrelated-discussion preservation, concurrent replies and cache safety.

A separate browser check used a genuine instructor sign-in and only a newly created temporary question and reply. Cancelling preserved the question and unsent draft. Confirming removed the topic and all replies; after reload both reads returned 404. Pre-existing discussion remained untouched.

This is selected functional verification, not the whole project's test count or proof that students feel heard, teachers understand them better or the model works across subjects. The full-workspace typecheck remains blocked by a pre-existing QA-script dependency/relative-import problem. It is disclosed, not fixed by this reporting task.

### 11. Reporting acceptance checklist

- Preserve 14 slides and the 15-minute timing plan while aligning the English copy and notes with the requested communication-centered revision.
- Label fictional previews and distinguish screenshots from live model output.
- Include usable prototype access instructions without credentials or false public-access promises.
- Deliver the standalone promotional one-pager and editable reflection templates.
- Keep unknown dates, weekly experiences and performance measures explicitly unspecified.
- Preserve the current application, database, roles and publishing state.

<!-- pagebreak -->

## Responsible AI and next validation

### 12. Risk register

| Risk | Current response | Remaining limitation |
| --- | --- | --- |
| Incorrect mathematics | Course context, citations, uncertainty disclosure and human review. | Valid citation IDs do not prove an argument correct. |
| Misrepresented student intent | Students control public wording; teachers treat AI insights as partial evidence. | Paraphrasing may erase uncertainty, criticism or nuance. |
| Assignment substitution | Private tutoring prioritizes hints and reasoning over finished assigned proofs. | Behaviour still needs adversarial and pedagogical review. |
| Private-content exposure | Separate permissions, paraphrase-only analysis, input checks and output screening. | Free-text filtering cannot guarantee anonymity. |
| Misleading classroom conclusions | Do not infer ability or whole-class prevalence from voluntary contributions. | The available evidence is self-selected and incomplete. |
| Confusing simulation with live AI | Visible Offline Demo and fictional read-only preview labels. | Presenters must preserve those labels in screenshots and narration. |
| Unauthorized or accidental changes | Server role checks and explicit destructive-action confirmation. | Irreversible moderation still requires careful human judgement. |

### 13. Proposed next validation

The next stage should use consented, task-based sessions with students who may hesitate to contact teachers and with intended instructors. Evaluate whether students can express what they mean, distinguish private from shared actions, understand consent and choose whether to contribute without pressure. Ask students whether paraphrases preserve their meaning, and teachers whether the permitted information supports a useful response.

Other-course trials should adapt both the materials and the guidance expectations, then check communication fit and subject-specific content quality. A mathematics review remains appropriate for the current prototype. No gain in participation, student confidence, teacher understanding or learning is claimed. Any trial needs recruitment, consent and data-handling rules; declining to share must remain valid.

### 14. Sources, authorship and submission integrity

Course sources include Clive Newstead's An Infinite Descent into Pure Mathematics v0.7 and user-supplied Kuszmaul & Mackey slides (Fall 2026). No slide-reuse licence or institutional endorsement is asserted. This package uses interface screenshots without private conversations or account identifiers.

AI-assisted implementation and drafting should be described honestly in the members' reflections, alongside their own decisions and verification. The reflection files are templates, not completed records of work. The separate evidence index maps claims to implementation, recorded verification or team-supplied facts.
