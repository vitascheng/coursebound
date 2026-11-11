import { Router, type Response } from 'express';
import {
  ListTutorConversationsQueryParams, ListTutorConversationsResponse, CreateTutorConversationBody, CreateTutorConversationResponse,
  GetTutorConversationParams, GetTutorConversationResponse, RenameTutorConversationBody, RenameTutorConversationResponse,
  DeleteTutorConversationBody, ListTutorExchangesQueryParams, ListTutorExchangesResponse,
} from '@workspace/api-zod';
import { requireLogin } from '../lib/classroom-access';
import { TutorError } from '../lib/tutor-errors';
import { createTutorTopic, deleteTutorTopic, listOwnedTutorExchanges, listTutorTopics, ownedTutorTopic, renameTutorTopic } from '../lib/tutor-topics';

const router = Router();
router.use('/tutor', requireLogin);
function fail(error: unknown, res: Response) {
  if (error instanceof TutorError) { res.status(error.status).json({ error: error.message }); return; }
  res.status(503).json({ error: 'Your saved topics are temporarily unavailable. No cached or simulated history was substituted.' });
}
router.get('/tutor/conversations', async (req, res) => {
  const input = ListTutorConversationsQueryParams.safeParse(req.query);
  if (!input.success) { res.status(400).json({ error: 'Invalid topic filter or pagination.' }); return; }
  try { res.json(ListTutorConversationsResponse.parse(await listTutorTopics(req.user!.id, input.data))); } catch (e) { fail(e, res); }
});
router.post('/tutor/conversations', async (req, res) => {
  const input = CreateTutorConversationBody.safeParse(req.body);
  if (!req.is('application/json') || !input.success) { res.status(400).json({ error: 'Choose a topic type in a JSON request.' }); return; }
  if (input.data.expectedAccountId !== req.user!.id) { res.status(409).json({ error: 'Your signed-in account changed. Reload before starting a topic.' }); return; }
  try { res.status(201).json(CreateTutorConversationResponse.parse(await createTutorTopic(req.user!.id, input.data))); } catch (e) { fail(e, res); }
});
router.get('/tutor/conversations/:id', async (req, res) => {
  const path = GetTutorConversationParams.safeParse(req.params);
  if (!path.success) { res.status(400).json({ error: 'Invalid topic ID.' }); return; }
  try {
    const topic = await ownedTutorTopic(req.user!.id, path.data.id);
    if (!topic) { res.status(404).json({ error: 'This topic is missing or not yours.' }); return; }
    res.json(GetTutorConversationResponse.parse(topic));
  } catch (e) { fail(e, res); }
});
router.patch('/tutor/conversations/:id', async (req, res) => {
  const path = GetTutorConversationParams.safeParse(req.params), input = RenameTutorConversationBody.safeParse(req.body);
  if (!req.is('application/json') || !path.success || !input.success) { res.status(400).json({ error: 'Enter a title and the current topic version.' }); return; }
  if (input.data.expectedAccountId !== req.user!.id) { res.status(409).json({ error: 'Your signed-in account changed. Reload before renaming a topic.' }); return; }
  try { res.json(RenameTutorConversationResponse.parse(await renameTutorTopic(req.user!.id, path.data.id, input.data.expectedVersion, input.data.title))); } catch (e) { fail(e, res); }
});
router.delete('/tutor/conversations/:id', async (req, res) => {
  const path = GetTutorConversationParams.safeParse(req.params), input = DeleteTutorConversationBody.safeParse(req.body);
  if (!req.is('application/json') || !path.success || !input.success) { res.status(400).json({ error: 'Confirm the current account and topic version.' }); return; }
  if (input.data.expectedAccountId !== req.user!.id) { res.status(409).json({ error: 'Your signed-in account changed. Reload before deleting a topic.' }); return; }
  try { await deleteTutorTopic(req.user!.id, path.data.id, input.data.expectedVersion); res.json({ deleted: true }); } catch (e) { fail(e, res); }
});
router.get('/tutor/exchanges', async (req, res) => {
  const input = ListTutorExchangesQueryParams.safeParse(req.query);
  if (!input.success) { res.status(400).json({ error: 'Invalid topic or history cursor.' }); return; }
  try { res.json(ListTutorExchangesResponse.parse(await listOwnedTutorExchanges(req.user!.id, input.data))); } catch (e) { fail(e, res); }
});
export default router;
