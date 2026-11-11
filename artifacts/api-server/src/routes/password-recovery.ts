import { Router, type IRouter, type Request, type Response } from 'express';
import {
  RequestPasswordRecoveryBody, RequestPasswordRecoveryResponse,
  VerifyRecoveryCodeBody, VerifyRecoveryCodeResponse,
  ResetRecoveredPasswordBody,
} from '@workspace/api-zod';
import { consumeAuthLimit } from '../lib/auth-rate-limits';
import { clearSession, getSessionId } from '../lib/auth';
import { PasswordCapacityError } from '../lib/passwords';
import { RecoveryMailUnavailable } from '../lib/recovery-mail';
import { completeRecovery, RecoveryError, requestRecovery, verifyRecovery } from '../lib/password-recovery';

const router: IRouter = Router();
async function allow(req: Request, res: Response, kind: string, identity: string, count: number, windowMs: number) {
  const result = await consumeAuthLimit(kind, identity, count, windowMs);
  if (result.allowed) return true;
  res.set('Retry-After', String(result.retryAfter)).status(429).json({ error: 'Too many recovery attempts. Please wait before trying again.' });
  return false;
}
function failure(error: unknown, req: Request, res: Response) {
  if (error instanceof RecoveryError) { res.status(error.status).json({ error: error.message }); return; }
  if (error instanceof PasswordCapacityError) { res.set('Retry-After', '2').status(429).json({ error: 'Password service is busy. Please retry in a moment.' }); return; }
  if (error instanceof RecoveryMailUnavailable) {
    req.log.warn('Password recovery sender could not accept the email; no credential data was logged.');
    res.status(503).json({ error: error.message }); return;
  }
  throw error;
}
router.post('/password-recovery', async (req, res): Promise<void> => {
  const raw = req.body && typeof req.body === 'object' ? req.body : {};
  const parsed = RequestPasswordRecoveryBody.safeParse({ andrewId: typeof raw.andrewId === 'string' ? raw.andrewId.trim().toLowerCase() : raw.andrewId });
  if (!parsed.success) { res.status(400).json({ error: 'Enter a valid Andrew ID, without an email domain.' }); return; }
  const id = parsed.data.andrewId, hour = 60 * 60 * 1000;
  if (!await allow(req, res, 'recovery-request:ip', req.ip ?? 'unknown', 60, hour)
    || !await allow(req, res, 'recovery-resend:id', id, 1, 60000)
    || !await allow(req, res, 'recovery-request:id', id, 5, hour)) return;
  try { res.status(202).json(RequestPasswordRecoveryResponse.parse(await requestRecovery(id))); }
  catch (error) { failure(error, req, res); }
});
router.post('/password-recovery/verify', async (req, res): Promise<void> => {
  if (!await allow(req, res, 'recovery-verify:ip', req.ip ?? 'unknown', 100, 15 * 60000)) return;
  const parsed = VerifyRecoveryCodeBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Enter the six-digit code from your email.' }); return; }
  try { res.json(VerifyRecoveryCodeResponse.parse(await verifyRecovery(parsed.data.requestId, parsed.data.code))); }
  catch (error) { failure(error, req, res); }
});
router.post('/password-recovery/reset', async (req, res): Promise<void> => {
  if (!await allow(req, res, 'recovery-reset:ip', req.ip ?? 'unknown', 30, 15 * 60000)) return;
  const parsed = ResetRecoveredPasswordBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Enter and confirm a new password of 8–128 characters.' }); return; }
  try {
    const userId = await completeRecovery(parsed.data);
    // Revoke only the target account. An unrelated signed-in browser account
    // must not be silently logged out by another account's recovery.
    if (req.user?.id === userId) await clearSession(res, getSessionId(req));
    res.status(204).end();
  } catch (error) { failure(error, req, res); }
});
export default router;
