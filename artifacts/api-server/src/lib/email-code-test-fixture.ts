import assert from 'node:assert/strict';
import { mock } from 'node:test';
import request from 'supertest';
import app from '../app';
import { recoveryMail, RecoveryMailUnavailable, type RecoveryCodeMessage } from './recovery-mail';

// Test processes only. Never imported by the running app or exposed as a flag.
export function captureCodeMail() {
  const messages = new Map<string, RecoveryCodeMessage>();
  const state = { unavailable: false, rejectSend: false };
  const ready = mock.method(recoveryMail, 'ready', async () => { if (state.unavailable) throw new RecoveryMailUnavailable(); });
  const send = mock.method(recoveryMail, 'sendCode', async (message: RecoveryCodeMessage) => {
    messages.set(message.requestId, message);
    if (state.rejectSend) throw new RecoveryMailUnavailable();
  });
  return { messages, state, restore: () => { ready.mock.restore(); send.mock.restore(); } };
}
export async function verifiedTestSignup(andrewId: string, password: string, messages: Map<string, RecoveryCodeMessage>, extra = {}) {
  const client = request(app);
  const start = await client.post('/api/auth/registration-code').send({ andrewId }).expect(202);
  const message = messages.get(start.body.requestId);
  assert.ok(message);
  const verification = await client.post('/api/auth/registration-code/verify').send({ requestId: start.body.requestId, code: message.code }).expect(200);
  return client.post('/api/auth/register').send({
    andrewId, password, confirmPassword: password, requestId: start.body.requestId,
    registrationToken: verification.body.registrationToken, ...extra,
  }).expect(201);
}
