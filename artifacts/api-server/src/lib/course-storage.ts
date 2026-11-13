import { Storage } from '@google-cloud/storage';
import { createHash, randomUUID } from 'node:crypto';
import { addAbortSignal } from 'node:stream';
import { FILE_UPLOAD_TTL_MS } from './course-upload-policy';
import { Readable } from 'node:stream';
export type TemporaryObjectKind = 'staging' | 'versions';
export type TemporaryObject = { objectPath: string; generation: string; createdAt: number; updatedAt: number };
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
export function temporaryObjectVersion(path: string, kind: TemporaryObjectKind) {
  const prefix = privatePath(`${kind}/`);
  if (!path.startsWith(prefix)) return null;
  const match = new RegExp(`^(${UUID})${kind === 'versions' ? `/${UUID}` : ''}$`, 'i').exec(path.slice(prefix.length));
  return match?.[1] ?? null;
}

// Replit sidecar authentication, unchanged from the App Storage blueprint.
const SIDECAR = 'http://127.0.0.1:1106';
export const storageClient = new Storage({
  credentials: {
    audience: 'replit', subject_token_type: 'access_token', token_url: `${SIDECAR}/token`, type: 'external_account',
    credential_source: { url: `${SIDECAR}/credential`, format: { type: 'json', subject_token_field_name: 'access_token' } },
    universe_domain: 'googleapis.com',
  }, projectId: '',
});
export function storageConfigured() {
  return !!(process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID && process.env.PRIVATE_OBJECT_DIR);
}
function location(path: string) {
  const parts = path.replace(/^\/+/, '').split('/');
  if (parts.length < 2 || !parts[0]) throw new Error('Private file storage is not configured.');
  return { bucket: parts.shift()!, name: parts.join('/') };
}
function object(path: string, generation?: string | null) {
  const p = location(path);
  return storageClient.bucket(p.bucket).file(p.name, generation ? { generation } : undefined);
}
function privatePath(suffix: string) {
  if (!storageConfigured()) throw new Error('App Storage configuration is missing.');
  return `${process.env.PRIVATE_OBJECT_DIR!.replace(/\/+$/, '')}/coursebound/${suffix}`;
}
async function sign(path: string, method: 'PUT' | 'GET' | 'DELETE', expiresAt: Date) {
  const p = location(path);
  const response = await fetch(`${SIDECAR}/object-storage/signed-object-url`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bucket_name: p.bucket, object_name: p.name, method, expires_at: expiresAt.toISOString() }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Storage signing unavailable (${response.status}).`);
  const data = await response.json() as { signed_url?: string };
  if (!data.signed_url) throw new Error('Storage signing did not return an upload URL.');
  return data.signed_url;
}
export const courseStorage = {
  async openReadStream(path: string, generation: string, range: { start: number; end: number } | null, signal: AbortSignal) {
    const p = location(path);
    const url = `https://storage.googleapis.com/download/storage/v1/b/${encodeURIComponent(p.bucket)}/o/${encodeURIComponent(p.name)}?alt=media&generation=${encodeURIComponent(generation)}`;
    // Keep sidecar authentication and generation pinning; use native fetch for abort-safe streaming.
    // The storage SDK can throw outside its stream on a late response after a seek cancels it.
    const auth = await storageClient.authClient.getRequestHeaders(url);
    const headers: Record<string, string> = {};
    auth.forEach((value, key) => { headers[key] = value; });
    if (range) headers.Range = `bytes=${range.start}-${range.end}`;
    const response = await fetch(url, { headers, signal });
    if (response.status !== (range ? 206 : 200) || !response.body) {
      await response.body?.cancel();
      throw new Error('Private storage could not read the sealed file generation.');
    }
    return Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);
  },
  uploadURL: (id: string, expiresAt = new Date(Date.now() + FILE_UPLOAD_TTL_MS)) => sign(privatePath(`staging/${id}`), 'PUT', expiresAt),
  async listTemporary(kind: TemporaryObjectKind, cursor: string | null, limit: number) {
    const prefix = location(privatePath(`${kind}/`));
    const [files, next] = await storageClient.bucket(prefix.bucket).getFiles({
      prefix: prefix.name, versions: true, autoPaginate: false, maxApiCalls: 1,
      maxResults: limit, ...(cursor ? { pageToken: cursor } : {}),
    });
    return {
      objects: files.map(file => ({
        objectPath: privatePath(`${kind}/${file.name.slice(prefix.name.length)}`), generation: String(file.metadata.generation ?? ''),
        createdAt: Date.parse(file.metadata.timeCreated ?? ''), updatedAt: Date.parse(file.metadata.updated ?? ''),
      })),
      cursor: next?.pageToken ?? null,
    };
  },
  async removeGeneration(path: string, generation: string): Promise<'deleted' | 'missing' | 'changed'> {
    if (!/^[1-9]\d*$/.test(generation)) throw new Error('An exact object generation is required.');
    try {
      await object(path, generation).delete({ ifGenerationMatch: generation });
      return 'deleted';
    } catch (error) {
      const code = (error as { code?: number }).code;
      if (code === 404) return 'missing';
      if (code === 412) return 'changed';
      throw error;
    }
  },
  async seal(id: string, owner: string, expectedSize: number, expectedType: string, signal?: AbortSignal) {
    signal?.throwIfAborted();
    const staging = object(privatePath(`staging/${id}`));
    const [metadata] = await staging.getMetadata();
    signal?.throwIfAborted();
    if (Number(metadata.size) !== expectedSize || metadata.contentType?.split(';')[0] !== expectedType) throw new Error('Uploaded size or content type does not match the requested file.');
    const pinned = object(privatePath(`staging/${id}`), String(metadata.generation));
    const hash = createHash('sha256'), chunks: Buffer[] = [];
    let prefix = Buffer.alloc(0), size = 0;
    const stream = pinned.createReadStream();
    if (signal) addAbortSignal(signal, stream);
    for await (const data of stream) {
      signal?.throwIfAborted();
      const chunk = Buffer.from(data); hash.update(chunk); size += chunk.length;
      if (size > expectedSize) throw new Error('Uploaded file grew beyond its declared size.');
      if (prefix.length < 4096) prefix = Buffer.concat([prefix, chunk]).subarray(0, 4096);
      if (expectedType === 'application/pdf' || expectedType === 'text/plain') chunks.push(chunk);
    }
    signal?.throwIfAborted();
    if (size !== expectedSize || !validMagic(prefix, expectedType)) throw new Error('The file bytes do not match the declared format.');
    const text = expectedType === 'text/plain' ? new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)) : null;
    const path = privatePath(`versions/${id}/${randomUUID()}`);
    const final = object(path);
    // A copy may succeed before a process/network failure. Leave unknown
    // generations for maintenance, never delete an unpinned destination.
    await pinned.copy(final, { preconditionOpts: { ifGenerationMatch: 0 } });
    signal?.throwIfAborted();
    await final.setMetadata({ metadata: { 'custom:aclPolicy': JSON.stringify({ owner, visibility: 'private' }) } });
    signal?.throwIfAborted();
    const [sealed] = await final.getMetadata();
    signal?.throwIfAborted();
    // Upload URLs only ever address staging. Reusing one cannot mutate a sealed version.
    // Only maintenance removes staging: extraction can still fail, or an old
    // copy request can finish after a new worker has taken over this upload.
    return { objectPath: path, generation: String(sealed.generation), sha256: hash.digest('hex'), pdf: expectedType === 'application/pdf' ? Buffer.concat(chunks) : null,
      text };
  },
  file: object,
};
export function validMagic(bytes: Buffer, mime: string) {
  if (mime === 'application/pdf') return bytes.subarray(0, 1024).includes(Buffer.from('%PDF-'));
  if (mime === 'video/mp4') return bytes.subarray(4, 8).toString() === 'ftyp';
  if (mime === 'video/webm') return bytes.subarray(0, 4).toString('hex') === '1a45dfa3';
  if (mime === 'image/png') return bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  if (mime === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return bytes.subarray(0, 2).toString() === 'PK';
  return mime === 'text/plain' && !bytes.includes(0) && !/<(?:script|html|svg)\b/i.test(bytes.toString());
}
