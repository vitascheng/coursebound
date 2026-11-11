import { Router, type IRouter, type Request, type Response, type NextFunction } from 'express';
import {
  GetChatSharingResponse, SetChatSharingBody, SetChatSharingResponse,
  ListOwnSharedChatsQueryParams, ListOwnSharedChatsResponse, GetOwnSharedChatParams, GetOwnSharedChatResponse,
  ListInstructorSharedChatsQueryParams, ListInstructorSharedChatsResponse, GetInstructorSharedChatParams, GetInstructorSharedChatResponse,
} from '@workspace/api-zod';
import { requireLogin, requireInstructor } from '../lib/classroom-access';
import { changeChatSharing, chatSharingStatus, listSharedChats, readSharedChat } from '../lib/shared-chats';

const router: IRouter = Router();
function student(req: Request, res: Response, next: NextFunction) {
  requireLogin(req, res, () => {
    if (req.user?.role !== 'student') { res.status(403).json({ error: 'Full-chat sharing is available only to verified student accounts.' }); return; }
    next();
  });
}
router.use('/sharing/chat', student);
router.use('/instructor/shared-chats', requireInstructor);
router.get('/sharing/chat', async (req, res): Promise<void> => {
  res.json(GetChatSharingResponse.parse(await chatSharingStatus(req.user!.id)));
});
router.put('/sharing/chat', async (req, res): Promise<void> => {
  if (!req.is('application/json')) { res.status(415).json({ error: 'Use application/json.' }); return; }
  const input = SetChatSharingBody.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: 'Confirm a sharing preference and its current version.' }); return; }
  if (input.data.expectedAccountId !== req.user!.id) { res.status(409).json({ error: 'The signed-in account changed. Reload the workspace and confirm the preference for the current account.' }); return; }
  const result = await changeChatSharing(req.user!.id, input.data.enabled, input.data.expectedVersion);
  if (!result) { res.status(409).json({ error: 'This account’s sharing preference changed in another session. Reload it and confirm again. Nothing has been re-enabled automatically.' }); return; }
  res.json(SetChatSharingResponse.parse(result));
});
router.get('/sharing/chat/conversations', async (req, res): Promise<void> => {
  const query = ListOwnSharedChatsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Use a valid page, search and reporting period.' }); return; }
  res.json(ListOwnSharedChatsResponse.parse(await listSharedChats(query.data, req.user!.id)));
});
router.get('/sharing/chat/conversations/:id', async (req, res): Promise<void> => {
  const params = GetOwnSharedChatParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Invalid conversation ID.' }); return; }
  const data = await readSharedChat(params.data.id, req.user!.id);
  if (!data) { res.status(404).json({ error: 'This shared conversation is unavailable or has been withdrawn.' }); return; }
  res.json(GetOwnSharedChatResponse.parse(data));
});
router.get('/instructor/shared-chats', async (req, res): Promise<void> => {
  const query = ListInstructorSharedChatsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Use a valid page, search and reporting period.' }); return; }
  res.json(ListInstructorSharedChatsResponse.parse(await listSharedChats(query.data)));
});
router.get('/instructor/shared-chats/:id', async (req, res): Promise<void> => {
  const params = GetInstructorSharedChatParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Invalid conversation ID.' }); return; }
  const data = await readSharedChat(params.data.id);
  if (!data) { res.status(404).json({ error: 'This shared conversation is unavailable or has been withdrawn.' }); return; }
  res.json(GetInstructorSharedChatResponse.parse(data));
});
export default router;
