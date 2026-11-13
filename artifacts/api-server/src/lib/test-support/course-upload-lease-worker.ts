// Real, killable verification process used only by course-upload-lease.test.ts.
import { mock } from 'node:test';
import { pool } from '@workspace/db';
import { courseStorage } from '../course-storage';
import { completeFileUpload } from '../course-file-writes';
import { FILE_LEASE_RENEW_MS } from '../course-upload-policy';
import { uploadLeaseStore } from '../course-upload-lease';

const schema = process.env.COURSE_UPLOAD_TEST_SCHEMA;
if (!schema || !/^qa_test_[0-9a-f]+$/.test(schema) || !process.send) throw new Error('Isolated test worker only');
pool.options.idleTimeoutMillis = 0;
pool.on('connect', client => { void client.query(`set search_path to "${schema}", public`); });
const renew = uploadLeaseStore.renew;
mock.method(uploadLeaseStore, 'renew', async (...args: Parameters<typeof renew>) => {
  const date = await renew(...args);
  process.send!({ type: 'renewed' });
  return date;
});
mock.method(courseStorage, 'seal', async () => {
  process.send!({ type: 'started' });
  return new Promise<never>(() => {});
});
process.on('message', (message: { type: string; now: number; id: string; actor: { id: string; role: string }; revision: number }) => {
  if (message.type === 'tick') { mock.timers.tick(FILE_LEASE_RENEW_MS); return; }
  if (message.type === 'start') {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: message.now });
    void completeFileUpload(message.actor, message.id, {
      expectedAccountId: message.actor.id, expectedRevision: message.revision,
    }).catch(() => { process.send!({ type: 'failed' }); });
  }
});
