import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { SaveHandoutDraftBody, PublishHandoutBody } from '@workspace/api-zod';
import { requireInstructor, requireLogin } from '../lib/classroom-access';
import { CourseFileError } from '../lib/course-file-data';
import { getHandout, writeHandout } from '../lib/handout';

const router = Router();
const handle = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
  void fn(req, res).catch(error => {
    if (error instanceof CourseFileError) { res.status(error.status).json({ error: error.message }); return; }
    if (error instanceof z.ZodError) { res.status(400).json({ error: 'Check the Handout titles, hierarchy, account and revision.' }); return; }
    req.log.warn('Handout operation failed');
    res.status(503).json({ error: 'The Handout could not be updated. Your draft has not been discarded; reload its status before retrying.' });
  });
};
router.get('/handout', requireLogin, handle(async (_req, res) => {
  const { document, publishedAt } = await getHandout();
  res.json({ document, publishedAt });
}));
router.get('/instructor/handout', requireInstructor, handle(async (_req, res) => res.json(await getHandout(true))));
router.put('/instructor/handout', requireInstructor, handle(async (req, res) => res.json(await writeHandout(req.user!, SaveHandoutDraftBody.parse(req.body), false))));
router.post('/instructor/handout/publish', requireInstructor, handle(async (req, res) => res.json(await writeHandout(req.user!, PublishHandoutBody.parse(req.body), true))));
export default router;
