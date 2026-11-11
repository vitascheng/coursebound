import { pool } from '@workspace/db';
import { provisionInstructors } from '../lib/account-provisioning';
import { logger } from '../lib/logger';
import { readFile } from 'node:fs/promises';

async function run() {
  const args = process.argv.slice(2);
  const index = args.indexOf('--instructors');
  const configured = args.includes('--configured-instructors');
  if (!configured && (index === -1 || !args[index + 1])) throw new Error('Specify instructor Andrew IDs or use the owner-approved instructor configuration.');
  const allowed = new Set(['--instructors', args[index + 1], '--configured-instructors', '--reserve-only', '--remove-legacy-accounts']);
  if (args.some(arg => !allowed.has(arg))) throw new Error('Unknown option. Passwords must be provided through secure configuration, never command arguments.');
  const reserveOnly = args.includes('--reserve-only');
  const initialPassword = reserveOnly ? undefined : process.env.COURSEBOUND_TEACHER_INITIAL_PASSWORD;
  if (!reserveOnly && !initialPassword) throw new Error('Teacher activation requires the initial password in secure configuration. No accounts were changed.');
  const ids: unknown = configured ? JSON.parse(await readFile(new URL('../../config/instructors.json', import.meta.url), 'utf8')) : args[index + 1].split(',');
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string')) throw new Error('Invalid instructor configuration.');
  const result = await provisionInstructors({
    andrewIds: ids, initialPassword,
    removeLegacyAccounts: args.includes('--remove-legacy-accounts'),
  });
  logger.info(result, reserveOnly ? 'Instructor accounts reserved without active credentials' : 'Instructor provisioning finished; existing active passwords were not overwritten');
}
run().catch(() => {
  // Never log provider errors, command arguments, password values or hashes.
  logger.error('Account provisioning failed. Check the requested operation and secure configuration; no partial transaction was committed.');
  process.exitCode = 1;
}).finally(() => pool.end());
