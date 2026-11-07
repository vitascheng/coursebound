# CourseBound (Socratic Edition)

Course-bounded Socratic learning prototype for proof-heavy college STEM courses, linking private questions to consent-based teaching insights.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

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

- No real classroom data or authenticated student/instructor roles in this first prototype. Role switching is explicitly a public demo convenience, not authorization.
- Online guidance uses Replit AI Integrations. Do not persist raw conversations in the application database or local storage.
- The privacy threshold is a prototype default of 5 contributions; browser deduplication is not proof of distinct students or anonymity.
- Readable source view: `scripts/src/format-pages.ts` re-typesets every page/slide/note into Markdown+LaTeX with claude-fable-5-1 (resumable, writes `lib/course-content/src/formatted.json`); the materials page renders it with KaTeX and keeps an "Original extraction" toggle plus per-page verification notes. Rerun the script for new IDs after re-extracting PDFs.
- Lecture review content is curated separately from the extraction: run `pnpm --filter @workspace/scripts run curate-lectures` (resumable), then `pnpm --filter @workspace/scripts run test:lectures`. Retain the original source IDs for citation auditing rather than deleting the raw slides. Review generated guides against the sources before presenting new content.
- Textbook pages and lecture slides live in `lib/course-content` (`slides.json` rebuilt by `scripts/extract-slides.py`, which collapses incremental-reveal duplicates and drops logistics slides). Reviewed branches are shared between server and client. The four supplementary notes are exported once from `lib/course-content` (`supplementaryNotes`). Textbook natural numbers include 0; the original supplementary sum exercise deliberately starts at 1.

## Product

Students ask private questions, receive source-linked Socratic guidance or explicit insufficient-material prompts, and optionally share fixed concept tags. Instructors see thresholded themes and source-grounded 10-minute recitation drafts. Counts include an explicitly simulated cohort. Offline Demo uses reviewed branches and local simulated consent, not an offline LLM.

Instructor Demo View also has an analysis conversation for weekly reports, confusion themes, and teaching priorities. This is an instructor analyst, not a mathematics tutor: the creator explicitly wants it to explain students' questions rather than answer those questions. Instructor conversations are separate from student conversations and are not persisted. Real shared themes must reach the privacy threshold without help from simulated counts; undated demo samples must never be presented as observations from an actual week.

Reporting windows use UTC and filter the latest update of current opt-in records, not a complete question-event history. Withdrawals/replacements change the current evidence; do not claim historical trends or total question counts. Shared-data queries are server-owned and rebuilt for each instructor request.

## User preferences

- Communicate with the creator in Chinese; all website content must be English.
- The course's display identity is MATH 128 Mathematical Concepts and Proofs; use it consistently in online and offline views.
- Guidance model: the user explicitly chose `claude-fable-5-1` (Anthropic via Replit AI Integrations, effort low) on 2026-11-06, superseding the earlier low-cost GPT preference. Do not use GPT Astra. Do not change the model without asking.
- The user subsequently supplied Clive Newstead's An Infinite Descent into Pure Mathematics v0.7 and requested that it be directly usable during demo testing. It supplements the original induction notes; no real faculty endorsement is implied.
- The user selected online genuine interaction plus offline preset scenarios and branches, not unrestricted offline questions.
- The user supplied 21-128/15-151 teaching slides covering Classes 1–28 (Kuszmaul & Mackey, Fall 2026), including the revised Lecture 1. No reuse licence confirmed: show as excerpts, credit instructors, never claim CC licensing for them.
- Lecture 12 is Midterm 1 and Lecture 24 is Midterm 2, not missing material. Keep their positions in the numbered directory as encouraging exam-day notices (“Good luck on your exam!”), not empty lecture placeholders or invented exam papers.
- Handout lecture browsing must be a numerically ordered Lecture → Sections → focused study pages hierarchy, not a flat dump of slides. Curate useful concepts and examples, omit announcements/repetition/tangential material, and preserve original lecture numbering rather than inventing missing lectures.
- A review example's problem and solution belong on the same page, with the solution hidden until the student explicitly reveals it. Reset that reveal on navigation and keep solution details out of search previews and visible editorial notes. Source-provided teaching examples are allowed in this library; do not manufacture answers for unsolved prompts or turn homework solution appendices into a new answer bank. Student tutor restrictions are unchanged.
- Do not add a Featured sources / recommended favorites list to Handout. The creator wants search and the materials directory instead.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
