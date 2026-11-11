import { Router, type IRouter, type Request, type Response } from 'express';
import {
  RequestRegistrationCodeBody, RequestRegistrationCodeResponse,
  VerifyRegistrationCodeBody, VerifyRegistrationCodeResponse, RegisterStudentBody, GetCurrentAuthUserResponse,
} from '@workspace/api-zod';
import { authUser, setSessionCookie } from '../lib/auth';
import { consumeAuthLimit } from '../lib/auth-rate-limits';
import { PasswordCapacityError } from '../lib/passwords';
import { RecoveryMailUnavailable } from '../lib/recovery-mail';
import { completeRegistration, RegistrationError, requestRegistration, verifyRegistration } from '../lib/email-registration';

const router: IRouter = Router();
function anonymous(req: Request, res: Response) {
  if (!req.isAuthenticated()) return true;
  res.status(409).json({ error: 'Already signed in. Sign out before registering another account.' }); return false;
}
async function allow(req: Request, res: Response, kind: string, identity: string, count: number, windowMs: number) {
  const result = await consumeAuthLimit(kind, identity, count, windowMs);
  if (result.allowed) return true;
  res.set('Retry-After', String(result.retryAfter)).status(429).json({ error: 'Too many registration attempts. Please wait before trying again.' });
  return false;
}
function failure(error: unknown, req: Request, res: Response) {
  if (error instanceof RegistrationError) { res.status(error.status).json({ error: error.message }); return; }
  if (error instanceof PasswordCapacityError) { res.set('Retry-After', '2').status(429).json({ error: 'Password service is busy. Please retry in a moment.' }); return; }
  if (error instanceof RecoveryMailUnavailable) {
    req.log.warn('Registration email could not be accepted; no credential data was logged.');
    res.status(503).json({ error: error.message }); return;
  }
  throw error;
}
const canonical = (body: unknown) => {
  const raw = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  return { ...raw, andrewId: typeof raw.andrewId === 'string' ? raw.andrewId.trim().toLowerCase() : raw.andrewId };
};
router.post('/registration-code', async (req, res): Promise<void> => {
  if (!anonymous(req, res)) return;
  const parsed = RequestRegistrationCodeBody.safeParse(canonical(req.body));
  if (!parsed.success) { res.status(400).json({ error: 'Enter a valid Andrew ID, without an email domain.' }); return; }
  const id = parsed.data.andrewId, hour = 3600000;
  if (!await allow(req, res, 'signup-request:ip', req.ip ?? 'unknown', 60, hour)
    || !await allow(req, res, 'signup-resend:id', id, 1, 60000)
    || !await allow(req, res, 'signup-request:id', id, 5, hour)) return;
  try { res.status(202).json(RequestRegistrationCodeResponse.parse(await requestRegistration(id))); }
  catch (error) { failure(error, req, res); }
});
router.post('/registration-code/verify', async (req, res): Promise<void> => {
  if (!anonymous(req, res) || !await allow(req, res, 'signup-verify:ip', req.ip ?? 'unknown', 100, 900000)) return;
  const parsed = VerifyRegistrationCodeBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Enter the six-digit registration code.' }); return; }
  try { res.json(VerifyRegistrationCodeResponse.parse(await verifyRegistration(parsed.data.requestId, parsed.data.code))); }
  catch (error) { failure(error, req, res); }
});
router.post('/register', async (req, res): Promise<void> => {
  if (!anonymous(req, res)) return;
  const parsed = RegisterStudentBody.safeParse(canonical(req.body));
  if (!parsed.success) { res.status(400).json({ error: 'Verify your Andrew email, then enter and confirm a password of 8–128 characters.' }); return; }
  if (!await allow(req, res, 'signup-complete:ip', req.ip ?? 'unknown', 30, 900000)) return;
  try {
    const result = await completeRegistration(parsed.data);
    setSessionCookie(res, result.sid, result.user);
    res.status(201).json(GetCurrentAuthUserResponse.parse({ user: authUser(result.user) }));
  } catch (error) { failure(error, req, res); }
});
export default router;
