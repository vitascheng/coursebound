## CourseBound

- Helping students be heard—not just answered
- Ray Zhu · Vitas Cheng
- Final project presentation

## Silence does not mean students have nothing to say

- Design premise: some students hesitate to approach instructors directly
- Questions, confusion and ideas can remain unspoken
- Instructors need understanding beyond who speaks in class
- Our goal: lower the pressure to express and respond

## One interaction model, more than one subject

- Intended users: students and instructors across course subjects
- Current prototype: MATH 128 Mathematical Concepts and Proofs
- Course materials and teaching expectations shape each adaptation
- Cross-course usability and content quality still need validation

## Private expression can inform teaching—with permission

- Ask privately and clarify a question in the student's own words
- Choose public Class Q&A or opt into teaching analysis
- Teachers receive posted questions or paraphrased, authorized insights
- Teachers can respond in Q&A and use insights to adjust teaching

Image: Actual public student workspace and materials interface, with no private conversations or account identifiers.

## Two-minute demo: from a private question to teacher awareness

- Fictional context: a student hesitates to ask in class
- Private question: “How can I start showing that a function is not injective?”
- Explain optional public posting and opted-in teaching insights
- Instructor preview: fictional and read-only, not live class evidence

## AI helps expression; teachers remain part of the conversation

- Help students explore confusion before approaching an instructor
- Ground guidance in course materials; disclose evidence gaps
- Turn opted-in exchanges into paraphrased teaching insights
- AI does not speak as the instructor or automatically publish private questions

## A full-stack prototype connecting questions and teaching

- React + TypeScript: student and instructor interfaces
- Express + OpenAPI/Zod: authenticated routes and response contracts
- Course sources + PostgreSQL: evidence, accounts and persistent topics
- Anthropic Claude: generation; server checks structure and citation identifiers

## Three communication paths, three different permissions

- Personal study: owner-only saved topics; no automatic public posting
- Class Q&A: explicitly sent questions and human replies, visible to signed-in accounts
- Teaching analysis: opted-in future exchanges; instructors receive paraphrased insights, not original chats
- Withdrawal affects future analysis; previously saved reports cannot be recalled

## Feedback reshaped how students and teachers interact

- Crowded teacher interface → chat-first workspace and clearer task grouping
- Different student/teacher styles → shared hierarchy and upper-right account identity
- Duplicate Privacy entry → privacy controls remain under Help & demo
- Missing topic moderation → instructor-only Delete topic with confirmation

Image: Current prototype interface crops; any public instructor preview must remain visibly labelled fictional and read-only.

## We verified permissions and reliability—not communication impact

- Recorded run: 13 API tests + 4 cache and UI-safety regression checks passed
- Instructor browser check: cancel preserved the draft; confirm removed the topic and all replies
- After reload: removed records stayed unavailable; unrelated discussion remained
- Limit: a legacy QA import issue still blocks the full-workspace typecheck

## A working system is not yet proof that students feel heard

- Lower-pressure interaction is a design goal, not a measured result
- Simple navigation should make expression and next actions clear
- Shared visual design does not mean shared data permissions
- Next evaluation: willingness to contribute, preserved meaning and useful teacher responses

## Responsible AI requires safeguards and honest limits

- AI errors: course evidence aids checking; summaries can still misread student intent
- Student agency: no automatic posting or access to private tutor histories
- Privacy: separate permissions, paraphrasing and output screening reduce exposure—not guaranteed anonymity
- Bias: opt-in contributions cannot represent every student or the whole class
- Online prompts reach an external AI service, even when teaching-analysis sharing is off

## Production and ownership

- Ray Zhu: project direction, overall planning and initial prototype
- Vitas Cheng: prototype refinement and implementation of the project plan
- Retrospective build path: scope → prototype → feedback → verification
- Next proposed stage: communication-focused trials and cross-course adaptation

## Help students be heard—and help teachers respond

- Purpose: lower the pressure of student–teacher communication
- Built: private support, public Q&A and opted-in teaching insights
- Scope: a mathematics prototype for a broader course-interaction model
- Next validation: student voice, teacher usefulness and cross-course fit
