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
- Bundled offline content deliberately mirrors the approved demo handout. Keep it synchronized when course text changes so a presentation does not teach a different course when connectivity fails.

## Product

Students ask private questions, receive source-linked Socratic guidance or explicit insufficient-material prompts, and optionally share fixed concept tags. Instructors see thresholded themes and source-grounded 10-minute recitation drafts. Counts include an explicitly simulated cohort. Offline Demo uses reviewed branches and local simulated consent, not an offline LLM.

## User preferences

- Communicate with the creator in Chinese; all website content must be English.
- Use a low-cost model for CourseBound guidance; do not use GPT Astra. Do not upgrade to a more expensive model without asking.
- The user selected a self-authored mathematical-induction demo handout as the sole approved course knowledge source, not real faculty-endorsed materials.
- The user selected online genuine interaction plus offline preset scenarios and branches, not unrestricted offline questions.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
