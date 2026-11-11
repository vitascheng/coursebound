import { Router, type IRouter, type Request, type Response } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { CreateRecitationBody, CreateRecitationResponse, CreateQuizBody, CreateQuizResponse, GetTeachingTopicsQueryParams, GetTeachingTopicsResponse } from '@workspace/api-zod';
import { teachingSnapshot } from '../lib/teaching-context';
import { generateRecitation, generateQuiz, TeachingRequestError } from '../lib/teaching-materials';

const router: IRouter = Router();
const limits = new Map<string, { count: number; since: number }>();
let generating = 0;
function permit(req: Request, res: Response) {
  let token = req.cookies?.cb_browser;
  if (typeof token !== 'string' || !/^[a-f0-9-]{36}$/.test(token)) {
    token = randomUUID();
    res.cookie('cb_browser', token, { httpOnly: true, sameSite: 'strict', secure: req.secure || req.get('x-forwarded-proto') === 'https', maxAge: 86400000 * 30, path: '/api' });
  }
  const now = Date.now();
  // Limit by network address too: resetting an anonymous demo cookie is not an AI quota bypass.
  const key = createHash('sha256').update(req.ip || token).digest('hex');
  const previous = limits.get(key);
  if (generating >= 3 || (previous && now - previous.since < 60000 && previous.count >= 8)) {
    res.status(429).json({ error: 'Please pause before generating more teaching materials.' });
    return false;
  }
  limits.set(key, previous && now - previous.since < 60000 ? { ...previous, count: previous.count + 1 } : { count: 1, since: now });
  if (limits.size > 10000) for (const [id, record] of limits) if (now - record.since >= 60000) limits.delete(id);
  return true;
}
function fail(req: Request, res: Response, error: unknown) {
  if (error instanceof TeachingRequestError) { res.status(error.status).json({ error: error.message }); return; }
  // Never log teacher notes, model output, or source excerpts.
  req.log.warn('Teaching material generation failed; no substitute draft was returned');
  res.status(503).json({ error: 'Could not generate a complete, source-validated draft. Please retry or use a more specific course topic. No placeholder material has been substituted.' });
}
router.get('/instructor/teaching-topics', async (req, res): Promise<void> => {
  const input = GetTeachingTopicsQueryParams.safeParse(req.query);
  if (!input.success) { res.status(400).json({ error: 'Choose a valid data source and reporting period.' }); return; }
  try { res.json(GetTeachingTopicsResponse.parse(await teachingSnapshot(input.data.scope, input.data.period))); }
  catch { res.status(503).json({ error: 'Topic recommendations are unavailable. You can still enter your own course topic.' }); }
});
router.post('/recitation', async (req, res): Promise<void> => {
  const input = CreateRecitationBody.safeParse(req.body);
  if (!input.success || input.data.topic.trim().length < 3) { res.status(400).json({ error: 'Enter a course topic and an integer duration from 10 to 180 minutes.' }); return; }
  if (!permit(req, res)) return;
  generating++;
  try {
    const snapshot = await teachingSnapshot(input.data.scope, input.data.period);
    res.json(CreateRecitationResponse.parse(await generateRecitation({ ...input.data, topic: input.data.topic.trim() }, snapshot)));
  } catch (error) { fail(req, res, error); }
  finally { generating--; }
});
router.post('/instructor/quiz', async (req, res): Promise<void> => {
  const input = CreateQuizBody.safeParse(req.body);
  if (!input.success || input.data.topic.trim().length < 3) { res.status(400).json({ error: 'Enter a course topic and choose one or two questions.' }); return; }
  if (!permit(req, res)) return;
  generating++;
  try { res.json(CreateQuizResponse.parse(await generateQuiz({ ...input.data, topic: input.data.topic.trim() }))); }
  catch (error) { fail(req, res, error); }
  finally { generating--; }
});
export default router;
