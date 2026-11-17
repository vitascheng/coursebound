import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('../../', import.meta.url));
const setup = fileURLToPath(new URL('../post-merge.sh', import.meta.url));

test('routine setup never activates instructors or requires an optional recording', () => {
  const script = readFileSync(setup, 'utf8');
  const commands = script.split('\n').filter(line => line.trim() && !line.trim().startsWith('#'));
  assert.ok(commands.some(line => line.includes('manage-accounts.ts')));
  for (const command of commands) {
    if (command.includes('manage-accounts.ts')) assert.match(command, /--reserve-only(?:\s|$)/);
    assert.doesNotMatch(command, /(?:migrate|preserve)-latex-recording|--stored-original|--publish/);
  }
});

test('setup runs its normal sequence without recording storage or an activation password', () => {
  const dir = mkdtempSync(join(tmpdir(), 'coursebound-setup-'));
  try {
    const log = join(dir, 'commands');
    // No real install, database, account or storage operation is run. The stub
    // rejects optional migrations and activation even if they are reintroduced.
    writeFileSync(join(dir, 'pnpm'), `#!/bin/bash
printf '%s\\n' "$*" >> "$SETUP_CALL_LOG"
case "$*" in
  *latex-recording*|*--stored-original*|*--publish*) exit 71 ;;
  *manage-accounts.ts*)
    case " $* " in
      *" --reserve-only "*) ;;
      *) exit 72 ;;
    esac ;;
esac
`, { mode: 0o700 });
    const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, SETUP_CALL_LOG: log };
    for (const key of ['COURSEBOUND_TEACHER_INITIAL_PASSWORD', 'DEFAULT_OBJECT_STORAGE_BUCKET_ID',
      'PRIVATE_OBJECT_DIR', 'PUBLIC_OBJECT_SEARCH_PATHS']) delete env[key];
    const result = spawnSync('bash', [setup], { cwd: root, env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), [
      'install --frozen-lockfile',
      '--filter @workspace/scripts exec tsx src/upgrade-local-accounts.ts',
      '--filter @workspace/scripts exec tsx migrate-handout.ts',
      '--filter @workspace/scripts exec tsx migrate-file-categories.ts',
      '--filter @workspace/scripts exec tsx migrate-file-edit-drafts.ts',
      '--filter @workspace/db run push',
      '--filter @workspace/scripts exec tsx ../artifacts/api-server/src/scripts/manage-accounts.ts --configured-instructors --reserve-only --remove-legacy-accounts',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
