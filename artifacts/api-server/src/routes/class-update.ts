import { Router, type IRouter } from 'express';
import { GetClassUpdateResponse, PublishClassUpdateBody, PublishClassUpdateResponse } from '@workspace/api-zod';
import { requireInstructor, requireLogin } from '../lib/classroom-access';
import { publishClassUpdate, readClassUpdate } from '../lib/class-update';

const router: IRouter = Router();
router.use('/classroom/update', requireLogin);
router.get('/classroom/update', async (_req, res): Promise<void> => {
  res.json(GetClassUpdateResponse.parse(await readClassUpdate()));
});
router.put('/classroom/update', requireInstructor, async (req, res): Promise<void> => {
  if (!req.is('application/json')) { res.status(415).json({ error: 'Send the announcement as JSON.' }); return; }
  const parsed = PublishClassUpdateBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Use at most 6,000 characters and a valid announcement version.' }); return; }
  const saved = await publishClassUpdate(parsed.data, req.user!.id);
  if (!saved) {
    res.status(409).json({ error: 'Another instructor changed this update. Reload the published version before saving again; your draft has not been published.' });
    return;
  }
  res.json(PublishClassUpdateResponse.parse(saved));
});
export default router;
