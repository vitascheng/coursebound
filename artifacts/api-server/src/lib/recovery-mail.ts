import { ReplitConnectors } from '@replit/connectors-sdk';

export class RecoveryMailUnavailable extends Error {
  constructor() { super('Email delivery is temporarily unavailable. Please try again later.'); }
}
export type RecoveryCodeMessage = { andrewId: string; code: string; requestId: string; purpose?: 'registration' | 'recovery' };
type GmailGateway = Pick<ReplitConnectors, 'listConnections' | 'proxy'>;
// Public system-sender configuration, not a credential or a fallback address.
const SYSTEM_SENDER = 'coursebound.noreply@gmail.com';

export function andrewMailbox(andrewId: string): string {
  if (!/^[a-z0-9][a-z0-9._-]{0,31}$/.test(andrewId)) throw new Error('Invalid Andrew ID');
  return `${andrewId}@andrew.cmu.edu`;
}

// The factory permits isolated unit tests, not a public alternate-transport flag.
export function createCodeMailer(sender: string, gateway: GmailGateway) {
  const from = sender.trim().toLowerCase();
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+$/.test(from)) throw new Error('Invalid system sender');
  async function senderConnection(signal: AbortSignal) {
    const connections = await gateway.listConnections({ connector_names: 'google-mail', signal });
    for (const connection of connections) {
      try {
        const response = await gateway.proxy('google-mail', '/gmail/v1/users/me/profile', {
          connectionId: connection.id, method: 'GET', signal,
        });
        if (!response.ok) continue;
        const profile = await response.json() as { emailAddress?: unknown } | null;
        if (typeof profile?.emailAddress === 'string' && profile.emailAddress.toLowerCase() === from) return connection.id;
      } catch {
        // A different account's unavailable connection must not prevent finding
        // the configured account. Never send through an unchecked connection.
        if (signal.aborted) break;
      }
    }
    throw new RecoveryMailUnavailable();
  }
  return {
    async ready(): Promise<void> {
      try { await senderConnection(AbortSignal.timeout(6000)); }
      catch { throw new RecoveryMailUnavailable(); }
    },
    async sendCode(input: RecoveryCodeMessage): Promise<void> {
      try {
        const to = andrewMailbox(input.andrewId);
        if (!/^[0-9]{6}$/.test(input.code) || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(input.requestId)) throw new RecoveryMailUnavailable();
        const signal = AbortSignal.timeout(12000);
        // Recheck identity before every send, including after OAuth changes.
        const connectionId = await senderConnection(signal);
        const registration = input.purpose === 'registration';
        const raw = [
          `From: CourseBound <${from}>`, `To: ${to}`,
          registration ? 'Subject: CourseBound registration code' : 'Subject: CourseBound password reset code',
          `Date: ${new Date().toUTCString()}`,
          `Message-ID: <${registration ? 'registration' : 'recovery'}-${input.requestId}@${from.split('@')[1]}>`,
          'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', '',
          `Your CourseBound ${registration ? 'registration' : 'password reset'} code is: ${input.code}`, '',
          'This code expires in 10 minutes and can be used once.',
          `Enter it only on the CourseBound ${registration ? 'student registration' : 'password recovery'} page.`,
          `If you did not request ${registration ? 'registration' : 'a password reset'}, ignore this email.`,
          'Never share this code with anyone.',
        ].join('\r\n');
        const response = await gateway.proxy('google-mail', '/gmail/v1/users/me/messages/send', {
          connectionId,
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ raw: Buffer.from(raw, 'utf8').toString('base64url') }),
          signal,
        });
        // A lost response may already have sent the message. Never automatically
        // retry a Gmail send; a user-requested resend creates a fresh challenge.
        if (!response.ok) throw new RecoveryMailUnavailable();
      } catch { throw new RecoveryMailUnavailable(); }
    },
  };
}

// Both registration and recovery use this single, verified system sender.
export const recoveryMail = createCodeMailer(SYSTEM_SENDER, new ReplitConnectors());
