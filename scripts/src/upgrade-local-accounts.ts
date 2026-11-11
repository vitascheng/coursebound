import { readFile } from 'node:fs/promises';
import { pool } from '@workspace/db';

async function run() {
  const { rows } = await pool.query("select to_regclass('public.users') is not null as exists");
  if (!rows[0].exists) {
    console.info('Local account tables will be created by the normal schema setup.');
    return;
  }
  await pool.query(await readFile(new URL('../../lib/db/migrations/local-accounts.sql', import.meta.url), 'utf8'));
  console.info('Local account schema upgraded without truncating data.');
}
run().catch(() => {
  console.error('Local account schema upgrade failed; setup stopped without running account provisioning.');
  process.exitCode = 1;
}).finally(() => pool.end());
