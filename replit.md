# CourseBound (Socratic Edition)

Course-bounded Socratic learning prototype for proof-heavy college STEM courses, linking private questions to consent-based teaching insights.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

### Course upload maintenance

- The API automatically scans temporary course uploads 30 seconds after startup, then every 15 minutes while the process is running. Each run examines at most 25 staging generations and 25 sealed generations, resuming persisted pagination on the next run. It does not scan unrelated storage prefixes.
- Upload tickets last 15 minutes. Cleanup waits at least one additional hour after both the ticket deadline and the object's latest timestamp (plus a full ticket lifetime for legacy/unknown objects). Live processing leases and every stored version binding protect bytes, regardless of publication, archive or resource deletion status. Cleanup never removes version rows, extracted pages, old textbook editions or historical source/exercise bindings.
- Upload verification renews its five-minute processing lease every minute, only for the same unexpired lease ID under the version row lock. Heartbeats do not extend signed PUT tickets or change UI revisions. A failed renewal, lost ownership or local deadline cancels reads/PDF extraction; completion still rejects an expired lease after taking its locks. Heartbeats stop on success/failure or process exit. Staging bytes remain for safe retries until maintenance reclaims them; sealed unknown results are likewise left for maintenance.
- Failed completion does not immediately delete its sealed result: a failed COMMIT response can hide a successful database commit. Only maintenance may reclaim it after checking durable bindings.
- Logs and the last 100 database audit summaries include counts only, never object paths, filenames, pagination tokens or raw storage errors. A run interrupted by process exit is marked interrupted on the next run; its already-completed deletion counts may be unknown. Pagination resets at the end of each scan, so late uploads and failed deletes are reconsidered.
- Manual bounded run: `pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/scripts/cleanup-course-files.ts`; inspect the latest persisted summary without deleting anything by appending `--status`. These are server-side maintenance commands, not public/student APIs. Apply the additive database schema with the existing post-merge setup before starting the updated API.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

- Private tutoring and course materials can be used without signing in. Class Q&A and instructor tools use local Andrew ID/password accounts and server-verified database roles. New student signup verifies a six-digit code sent to AndrewID@andrew.cmu.edu before accepting two matching password entries and creating a student account. This proves mailbox access, not enrollment or teacher privileges. Existing accounts are preserved without forced re-registration. Teacher accounts are created only through owner-requested operations, never through public signup or first-visitor promotion.
- Online guidance uses Replit AI Integrations. Verified signed-in users have private, account-owned tutor topics in PostgreSQL, both in Workspace and below Additional Problem Set exercises; guests/offline tutoring and instructor-analyst chat remain session-only. Saving a personal topic does not authorize teacher access. Separate account-bound full-chat consent (off by default) permits only future explicitly submitted student questions and server AI replies in the instructor archive, not classmates. Shared replies use only earlier eligible shared originals and separate consent-epoch memory, never private saved history, private summaries or client-forged turns. The separate Class Q&A stores explicitly sent public questions and human replies. Unsent drafts and AI wording suggestions are never archived.
- Personal tutor topics support search, rename, deletion, stable-ID retry and full original exchange pagination. They preserve original exercise IDs and revealed-solution state; teacher privilege grants no access to another account's private topics. Continuation uses recent canonical exchanges and bounded rolling summaries of older turns, not cross-topic memory. If context coverage is incomplete, disclose it while retaining every original. Deleting a topic also withdraws linked shared originals and derived memory; it cannot recall teacher reports already saved or downloaded. Late responses must never recreate a deleted topic or appear under another topic/account.
- The prototype threshold of 5 browser contributions applies only to legacy concept tags; browser deduplication does not prove distinct students or anonymity. Explicitly shared full conversations are separately authorized source evidence, not anonymous tag aggregates.
- Readable source view: `scripts/src/format-pages.ts` re-typesets every page/slide/note into Markdown+LaTeX with claude-fable-5-1 (resumable, writes `lib/course-content/src/formatted.json`); the materials page renders it with KaTeX and keeps an "Original extraction" toggle plus per-page verification notes. Rerun the script for new IDs after re-extracting PDFs.
- Lecture review content is curated separately from the extraction: run `pnpm --filter @workspace/scripts run curate-lectures` (resumable), then `pnpm --filter @workspace/scripts run test:lectures`. Retain the original source IDs for citation auditing rather than deleting the raw slides. Review generated guides against the sources before presenting new content.
- Textbook pages and lecture slides live in `lib/course-content` (`slides.json` rebuilt by `scripts/extract-slides.py`, which collapses incremental-reveal duplicates and drops logistics slides). Reviewed branches are shared between server and client. The four supplementary notes are exported once from `lib/course-content` (`supplementaryNotes`). Textbook natural numbers include 0; the original supplementary sum exercise deliberately starts at 1.

## Product

Students receive source-linked Socratic guidance or explicit insufficient-material prompts. They can separately share legacy concept tags or explicitly opt in to full question/AI-reply sharing and review their shared originals at `/shared-chats`. Instructors browse authorized originals under Shared chats and use them in Analysis Chat and Weekly report. Recitation recommendations remain legacy-tag-based; instructors can also select or enter topics for source-grounded recitations (50 minutes recommended; custom durations supported) and original problem-set-level ten-minute quizzes with one or two questions. Do not call teacher-entered planning notes observed student evidence. PDF reports/plans and editable Word quizzes are browser downloads, not class publishing. Offline Demo uses clearly simulated data and reviewed branches, not an offline LLM.

The authenticated Instructor analyst explains difficulties and teaching priorities rather than generating completed assignment answers. Online Chat/Report defaults to explicitly shared full conversations; old tag snapshots and saved reports retain legacy labels. Full texts are read in source-checked, question-aware batches and grouped dynamically, with coverage and deep links to original exchanges. Oversized windows are rejected explicitly rather than silently sampled; Last 24 hours provides a narrower window. Consent withdrawal deletes the account's shared originals and invalidates derived-note caches; in-flight replies cannot recreate them, and analysis rechecks source availability before release. Previously saved/downloaded reports cannot be recalled. Student text and AI replies are unverified evidence, not approved mathematical sources. No account names/emails are attached to instructor records, though text may contain personal details.

Online legacy concept-tag sharing defaults on only when a browser has no saved preference; it never authorizes full transcripts. Preserve explicit off choices; unreadable settings fail closed. Offline simulation remains separate and defaults off. Reporting windows use UTC: tag reports filter latest contribution updates, while full-chat reports filter submission times of currently authorized exchanges. Neither is an immutable historical census. Counts are not unique students; missing shared data does not establish absence of confusion. The public instructor preview remains fixture-only, never a route to shared originals.

Material placement previews remain browser-local and change student homepage shortcuts only, not source files or chapter structure. Do not label them as published to the class. Live file uploads, textbook replacement and class-wide placement changes remain locked pending persistent file storage and their own instructor-authorized API operations. The new real login does not by itself enable file publishing.

Class updates are a separate shared feature: authenticated workspace participants read the current announcement, and verified instructors edit it under **Handout → Post update**; the old `/instructor?tab=updates` link redirects there. Announcements support Markdown web links and existing course-resource links, not new file uploads. PostgreSQL stores the current text and a monotonic version; conflicting edits must be reloaded explicitly instead of silently overwriting another instructor. Student views refresh periodically and on focus. Keep the public instructor preview read-only and do not seed sample announcements in the real class.

`/instructor-preview` is a public, read-only interface demonstration with explicitly fictional samples. It is not an instructor account or a permission bypass. Its components must never import live instructor containers, access teacher APIs or local teaching history, generate/export documents, or change files/layout/roles. Keep the real `/instructor` gate and student navigation unchanged.

Local account setup uses `scripts/post-merge.sh`: apply the additive account migration before Drizzle schema sync, then reserve the owner-approved teacher Andrew IDs from the API server configuration. Never force a user-table truncation to add a nullable unique ID. Legacy account cleanup retains/anonymizes historical class questions and replies and never deletes local Andrew ID accounts or resets active passwords.

Routine setup does not activate teacher credentials or migrate/publish optional recordings. Run those management utilities separately only for an explicit owner-authorized operation with the required source file or preserved storage object available. An empty media bucket must not block normal setup.

Teacher activation is an explicit owner operation using the API server's `manage-accounts.ts` utility and `COURSEBOUND_TEACHER_INITIAL_PASSWORD` in secure configuration. Do not pass passwords on the command line, store them in source, or invent a default if the secure value is absent. Reserved teachers have no usable credential until activation. Activated teachers must change the temporary password (12+ characters) before accessing course discussions or instructor tools; students choose 8+ character passwords. Passwords use independently salted scrypt hashes. Password changes revoke other sessions.

The browser account provider is `@workspace/auth-web`; all login, registration, logout and password-change UI must use this single context rather than competing generated auth mutation state. Account requests are disabled in Offline Demo. Failed background checks preserve same-account unsent drafts but never retain permission.

Password recovery at `/forgot-password` uses the connected Gmail system sender, not Google login. The recipient is constructed on the server as `AndrewID@andrew.cmu.edu`. Codes expire after 10 minutes with at most five attempts; verification consumes the code and yields a five-minute, one-use reset authorization. PostgreSQL stores only keyed digests of codes/tokens. Both new-password entries must match on the server. Recovery preserves role, rejects inactive reserved accounts, revokes the target account's sessions and never auto-signs in. The form uses plain generated API functions with secrets held only in component memory (no QueryClient mutation cache or browser storage), then refreshes the shared auth context. No fake success when email service is unavailable, no codes in logs, and no automatic retry of Gmail sends.

Registration and recovery share one explicitly configured system sender. Select the matching Gmail connection by its actual profile and pass that connection ID on every send. Recheck identity before sending, including after reconnection; do not cache a mailbox identity or silently fall back to another personal account. Mailbox mismatch/unavailability must fail explicitly.

New signup uses separate, purpose-bound registration challenges/grants, never recovery credentials. No account or session exists until final mailbox-authorized signup, and the legacy register endpoint also requires that proof and password confirmation. Registration grants bind to the canonical ID, are single-use and expire after five minutes. New codes revoke earlier pending registration codes/grants. Anonymous signup cannot replace an already signed-in account; completion creates the student, consumes the grant and creates its session atomically. Recovery works for both active instructors and students while preserving role. Mailbox verification is recorded separately from enrollment/role authorization.

## User preferences

- Communicate with the creator in Chinese; all website content must be English.
- The course's display identity is MATH 128 Mathematical Concepts and Proofs; use it consistently in online and offline views.
- Guidance model: the user explicitly chose `claude-fable-5-1` (Anthropic via Replit AI Integrations, effort low) on 2026-11-06, superseding the earlier low-cost GPT preference. Do not use GPT Astra. Do not change the model without asking.
- The user subsequently supplied Clive Newstead's An Infinite Descent into Pure Mathematics v0.7 and requested that it be directly usable during demo testing. It supplements the original induction notes; no real faculty endorsement is implied.
- The user selected online genuine interaction plus offline preset scenarios and branches, not unrestricted offline questions.
- The user supplied 21-128/15-151 teaching slides covering Classes 1–28 (Kuszmaul & Mackey, Fall 2026), including the revised Lecture 1. No reuse licence confirmed: show as excerpts, credit instructors, never claim CC licensing for them.
- Lecture 12 is Midterm 1 and Lecture 24 is Midterm 2, not missing material. Keep their positions in the numbered directory as encouraging exam-day notices (“Good luck on your exam!”), not empty lecture placeholders or invented exam papers.
- Handout lecture browsing must be a numerically ordered Lecture → Sections → focused study pages hierarchy, not a flat dump of slides. Curate useful concepts and examples, omit announcements/repetition/tangential material, and preserve original lecture numbering rather than inventing missing lectures.
- A review example's problem and solution belong on the same page, with the solution hidden until the student explicitly reveals it. Reset that reveal on navigation and keep solution details out of search previews and visible editorial notes. Source-provided teaching examples are allowed. The creator also explicitly approved AI reference answers for ungraded lecture practice, following the lecture definitions, notation and proof-writing style; clearly label them as AI, not instructor-written or approved. Do not turn excluded homework/exam solution appendices into an answer bank. General student tutor restrictions are unchanged.
- Generate lecture practice references separately with `pnpm --filter @workspace/scripts run solve-lecture-practice`. They are bound to the exact question text, so changed questions need regenerated answers; re-curating source guides must not overwrite this separate enrichment.
- Do not add a Featured sources / recommended favorites list to Handout. The creator wants search and the materials directory instead.
- Textbook browsing must use the book's actual Chapter → Section hierarchy, not a flat catalogue of PDF pages. Keep original page IDs available for citations and source auditing.
- Additional Problem Set is a separate, chapter/section-organized collection of textbook exercises. The creator explicitly approved supplementing missing textbook answers with labelled AI reference solutions that follow the textbook and lecture definitions, notation, and proof-writing style. Distinguish published solutions, published hints, and AI adaptations; do not fabricate resolutions to open problems or incomplete questions. This permission does not change the general workspace tutor's assignment restrictions.
- Every Additional Problem Set exercise offers account-owned, resumable explanation topics below it (session-only for guests/offline). Keep the original exercise ID and reveal state, construct trusted course context on the server, and never rebind an old topic to a new source. Only separately consented future question/reply pairs enter instructor analysis. Before a reference solution is opened, offer hints rather than exposing the final answer.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
