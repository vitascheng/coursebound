import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { ReplitConnectors, ProxyOptions } from '@replit/connectors-sdk';
import { createCodeMailer, RecoveryMailUnavailable } from './recovery-mail';

const sender = 'system-sender@example.test';
function fixture(initial: Record<string, string>) {
  const accounts = new Map(Object.entries(initial));
  const sends: ProxyOptions[] = [];
  const state = { sendFailure: false, sendLostResponse: false, profileFailure: false };
  const gateway: Pick<ReplitConnectors, 'listConnections' | 'proxy'> = {
    async listConnections() { return [...accounts.keys()].map(id => ({ id, connector_name: 'google-mail', customer_id: 'synthetic-fixture' })); },
    async proxy(connector, path, options = {}) {
      assert.equal(connector, 'google-mail');
      assert.ok(options.connectionId);
      if (path === '/gmail/v1/users/me/profile') {
        if (state.profileFailure) return Response.json({ error: 'synthetic' }, { status: 403 });
        return Response.json({ emailAddress: accounts.get(options.connectionId) });
      }
      assert.equal(path, '/gmail/v1/users/me/messages/send');
      sends.push(options);
      if (state.sendLostResponse) throw new Error('Synthetic lost acknowledgement');
      return Response.json({ id: 'synthetic-message' }, { status: state.sendFailure ? 503 : 200 });
    },
  };
  return { accounts, sends, state, mail: createCodeMailer(sender, gateway) };
}
const input = () => ({ andrewId: 'synthetic-student', code: '000042', requestId: randomUUID() });
function raw(options: ProxyOptions) {
  return Buffer.from(JSON.parse(options.body as string).raw, 'base64url').toString('utf8');
}

test('both code purposes pin the verified sender connection, never the first personal account', async () => {
  const f = fixture({ personal: 'personal@example.test', system: sender });
  await f.mail.ready();
  for (const purpose of ['registration', 'recovery'] as const) await f.mail.sendCode({ ...input(), purpose });
  assert.equal(f.sends.length, 2);
  for (const send of f.sends) {
    assert.equal(send.connectionId, 'system');
    assert.match(raw(send), /^From: CourseBound <system-sender@example\.test>\r\n/);
    assert.match(raw(send), /\r\nTo: synthetic-student@andrew\.cmu\.edu\r\n/);
    assert.match(raw(send), /000042/);
    assert.doesNotMatch(raw(send), /personal@example\.test/);
  }
  assert.match(raw(f.sends[0]), /Subject: CourseBound registration code/);
  assert.match(raw(f.sends[1]), /Subject: CourseBound password reset code/);
});
test('a missing sender fails explicitly without sending from a different mailbox', async () => {
  const f = fixture({ personal: 'personal@example.test' });
  await assert.rejects(f.mail.ready(), RecoveryMailUnavailable);
  await assert.rejects(f.mail.sendCode(input()), RecoveryMailUnavailable);
  assert.equal(f.sends.length, 0);
});
test('identity is checked again after ready, so a replaced OAuth account cannot reuse a cached identity', async () => {
  const f = fixture({ system: sender });
  await f.mail.ready();
  f.accounts.set('system', 'another@example.test');
  await assert.rejects(f.mail.sendCode(input()), RecoveryMailUnavailable);
  assert.equal(f.sends.length, 0);
});
test('failed profile authorization cannot send email or reveal provider error details', async () => {
  const f = fixture({ system: sender });
  f.state.profileFailure = true;
  await assert.rejects(f.mail.sendCode(input()), RecoveryMailUnavailable);
  assert.equal(f.sends.length, 0);
});
test('failed and ambiguous sends are attempted once, with no automatic retry', async () => {
  for (const lost of [false, true]) {
    const f = fixture({ system: sender });
    f.state.sendFailure = !lost; f.state.sendLostResponse = lost;
    await assert.rejects(f.mail.sendCode(input()), RecoveryMailUnavailable);
    assert.equal(f.sends.length, 1);
  }
});
test('header injection and invalid codes are rejected before any email is sent', async () => {
  const f = fixture({ system: sender });
  for (const extra of [{ andrewId: 'x@elsewhere.test' }, { requestId: '\r\nBcc: injected@example.test' }, { code: '12\r\n34' }]) {
    await assert.rejects(f.mail.sendCode({ ...input(), ...extra }), RecoveryMailUnavailable);
  }
  assert.equal(f.sends.length, 0);
  assert.throws(() => createCodeMailer('bad\r\n@example.test', {} as ReplitConnectors), /Invalid system sender/);
});
