#!/bin/bash
set -e
pnpm install --frozen-lockfile
pnpm --filter @workspace/scripts exec tsx src/upgrade-local-accounts.ts
pnpm --filter @workspace/scripts exec tsx migrate-handout.ts
pnpm --filter @workspace/scripts exec tsx migrate-file-categories.ts
pnpm --filter @workspace/scripts exec tsx migrate-file-edit-drafts.ts
pnpm --filter @workspace/db run push
# Reserve only the owner-approved teacher names, never default passwords.
# Re-running setup preserves active local accounts/passwords and shared posts.
pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/scripts/manage-accounts.ts --configured-instructors --reserve-only --remove-legacy-accounts
# Activating teacher credentials and migrating/publishing optional recordings are
# separate, explicit owner operations, never prerequisites for routine setup.
