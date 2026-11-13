#!/bin/bash
set -e
pnpm install --frozen-lockfile
pnpm --filter @workspace/scripts exec tsx src/upgrade-local-accounts.ts
pnpm --filter @workspace/db run push
# Reserve only the owner-approved teacher names, never default passwords.
# Re-running setup preserves active local accounts/passwords and shared posts.
pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/scripts/manage-accounts.ts --configured-instructors --reserve-only --remove-legacy-accounts
# Explicitly owner-authorized recording migration. Keep existing active passwords,
# account first-login rules, newer publications, rollbacks and classroom placement.
pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/scripts/manage-accounts.ts --instructors rayzhu
pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/scripts/migrate-latex-recording.ts rayzhu --stored-original --publish
