import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import {
  RequestCourseFileUploadBody, CompleteCourseFileUploadBody, RenameCourseFileBody, DeleteCourseFileBody,
  PublishCourseFileLayoutBody, IndexCourseFileBody, ReviewCourseFileIndexBody, PublishCourseFileVersionBody, GetCourseFilePageQueryParams,
  SaveCourseFilePageBody, SaveCourseFilePageResponse, ProposeCourseFilePageEditBody, ProposeCourseFilePageEditResponse,
  CreateCourseFileEditDraftBody, CreateCourseFileEditDraftResponse,
} from '@workspace/api-zod';
import { requireInstructor, requireLogin } from '../lib/classroom-access';
import { CourseFileError, courseFileManifest, readableVersion, versionDto, readFilePage, readFileSource, readFileProblem } from '../lib/course-file-data';
import { requestFileUpload, completeFileUpload, renameFile, deleteFile, publishFileLayout, publishFileVersion } from '../lib/course-file-writes';
import { indexFileVersion, reviewFileVersion } from '../lib/course-file-index';
import { saveFilePage, proposeFilePageEdit } from '../lib/course-file-page-edits';
import { createFileEditDraft } from '../lib/course-file-edit-drafts';
import { courseStorage } from '../lib/course-storage';

const router = Router();
router.use('/course-files', requireLogin);
router.use('/instructor/files', requireInstructor);
const handle = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, _next: NextFunction) => {
  void fn(req, res).catch(error => {
    if (error instanceof CourseFileError) { res.status(error.status).json({ error: error.message }); return; }
    if (error instanceof z.ZodError) { res.status(400).json({ error: 'Check the file details, account, version and page numbers, then try again.' }); return; }
    req.log.warn('Classroom file operation could not be completed');
    res.status(503).json({ error: 'The file operation could not be completed. Reload the file status before retrying.' });
  });
};
const versionId = (req: Request) => z.string().uuid().parse(req.params.id);
const pageNumber = (req: Request) => z.coerce.number().int().min(1).max(800).parse(req.params.page);
router.get('/course-files', handle(async (_req, res) => res.json(await courseFileManifest())));
router.get('/instructor/files', handle(async (_req, res) => res.json(await courseFileManifest(true))));
router.post('/instructor/files/uploads', handle(async (req, res) => res.status(201).json(await requestFileUpload(req.user!, RequestCourseFileUploadBody.parse(req.body)))));
router.patch('/instructor/files/resources/:id', handle(async (req, res) => res.json(await renameFile(req.user!, String(req.params.id), RenameCourseFileBody.parse(req.body)))));
router.delete('/instructor/files/resources/:id', handle(async (req, res) => res.json(await deleteFile(req.user!, String(req.params.id), DeleteCourseFileBody.parse(req.body)))));
router.put('/instructor/files/layout', handle(async (req, res) => res.json(await publishFileLayout(req.user!, PublishCourseFileLayoutBody.parse(req.body)))));
router.post('/instructor/files/versions/:id/complete', handle(async (req, res) => res.json(await completeFileUpload(req.user!, versionId(req), CompleteCourseFileUploadBody.parse(req.body)))));
router.post('/instructor/files/versions/:id/index', handle(async (req, res) => res.json(await indexFileVersion(req.user!, versionId(req), IndexCourseFileBody.parse(req.body)))));
router.put('/instructor/files/versions/:id/index', handle(async (req, res) => res.json(await reviewFileVersion(req.user!, versionId(req), ReviewCourseFileIndexBody.parse(req.body)))));
router.post('/instructor/files/versions/:id/edit-draft', handle(async (req, res) => res.json(CreateCourseFileEditDraftResponse.parse(await createFileEditDraft(req.user!, versionId(req), CreateCourseFileEditDraftBody.parse(req.body))))));
router.patch('/instructor/files/versions/:id/pages/:page', handle(async (req, res) => res.json(SaveCourseFilePageResponse.parse(await saveFilePage(req.user!, versionId(req), pageNumber(req), SaveCourseFilePageBody.parse(req.body))))));
router.post('/instructor/files/versions/:id/pages/:page/suggest-edit', handle(async (req, res) => res.json(ProposeCourseFilePageEditResponse.parse(await proposeFilePageEdit(req.user!, versionId(req), pageNumber(req), ProposeCourseFilePageEditBody.parse(req.body))))));
router.post('/instructor/files/versions/:id/publish', handle(async (req, res) => res.json(await publishFileVersion(req.user!, versionId(req), PublishCourseFileVersionBody.parse(req.body)))));
router.get('/course-files/versions/:id', handle(async (req, res) => {
  const { version } = await readableVersion(versionId(req), req.user!);
  res.json(await versionDto(version, true));
}));
router.get('/course-files/pages', handle(async (req, res) => {
  const input = GetCourseFilePageQueryParams.parse(req.query);
  res.json(await readFilePage(req.user!, input.versionId, input.page));
}));
router.get('/course-files/sources/:id', handle(async (req, res) => res.json(await readFileSource(req.user!, String(req.params.id)))));
router.get('/course-files/problems/:id', handle(async (req, res) => res.json(await readFileProblem(req.user!, String(req.params.id)))));

export function byteRange(header: string | undefined, size: number) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) throw new CourseFileError(416, 'Unsupported byte range.');
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start) throw new CourseFileError(416, 'The requested range is outside this file.');
  return { start, end };
}
async function streamFile(req: Request, res: Response, download: boolean) {
  const { version: v } = await readableVersion(versionId(req), req.user!);
  if (!v.objectPath || !v.generation) throw new CourseFileError(404, 'This original file has no uploaded bytes.');
  let range: ReturnType<typeof byteRange>;
  try { range = download ? null : byteRange(req.get('range'), v.size); }
  catch (error) { res.set('Content-Range', `bytes */${v.size}`); throw error; }
  const forceDownload = download || !['application/pdf', 'image/png', 'image/jpeg', 'video/mp4', 'video/webm'].includes(v.contentType);
  const asciiName = v.name.replace(/[^\x20-\x7e]|["\\;]/g, '_');
  res.set({ 'Content-Type': v.contentType, 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store', 'Content-Disposition': `${forceDownload ? 'attachment' : 'inline'}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(v.name).replace(/['()]/g, c => `%${c.charCodeAt(0).toString(16)}`)}`,
    'Content-Length': String(range ? range.end - range.start + 1 : v.size), 'Content-Security-Policy': "default-src 'none'; sandbox" });
  if (range) res.status(206).set('Content-Range', `bytes ${range.start}-${range.end}/${v.size}`);
  if (req.method === 'HEAD') { res.end(); return; }
  const controller = new AbortController();
  res.on('close', () => controller.abort());
  let stream;
  try {
    stream = await courseStorage.openReadStream(v.objectPath, v.generation, range, controller.signal);
  } catch {
    if (controller.signal.aborted) return;
    res.removeHeader('Content-Length'); res.removeHeader('Content-Range'); res.removeHeader('Content-Disposition');
    res.type('application/json').status(503).json({ error: 'The original file could not be read. Please try again.' });
    return;
  }
  if (controller.signal.aborted) { stream.destroy(); return; }
  stream.on('error', () => {
    if (res.headersSent) res.destroy();
    else { res.removeHeader('Content-Length'); res.removeHeader('Content-Range'); res.removeHeader('Content-Disposition'); res.type('application/json').status(503).json({ error: 'The original file could not be read. Please try again.' }); }
  });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}
router.get('/course-files/versions/:id/content', handle((req, res) => streamFile(req, res, false)));
router.get('/course-files/versions/:id/download', handle((req, res) => streamFile(req, res, true)));
export default router;
