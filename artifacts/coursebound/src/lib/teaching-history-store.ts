import {
  TEACHING_HISTORY_LIMIT, type TeachingHistoryDraft, type TeachingHistoryFile,
  type TeachingHistoryKind, type TeachingHistoryRecord, type TeachingFileFormat,
} from './teaching-history-types';

const DATABASE = 'coursebound-teaching-history';
const ENTRIES = 'entries';
const FILES = 'files';
const unavailable = 'Browser history storage is unavailable. Your material is still on this page; download it somewhere safe.';

function storageError(error: unknown): Error {
  if (error instanceof Error && error.name === 'QuotaExceededError') {
    return new Error('Browser storage is full. This item was not saved to history; keep a downloaded copy somewhere safe.');
  }
  if (error instanceof Error && ['SecurityError', 'InvalidStateError', 'UnknownError'].includes(error.name)) return new Error(unavailable);
  return error instanceof Error ? error : new Error('Could not save or read browser history.');
}

function validateDraft(draft: TeachingHistoryDraft) {
  if (!draft || !['report', 'recitation', 'quiz'].includes(draft.kind) ||
    typeof draft.title !== 'string' || !draft.title.trim() || typeof draft.summary !== 'string' ||
    !draft.payload || typeof draft.payload !== 'object') throw new Error('This material cannot be saved as a history record.');
}

function validateRecord(value: TeachingHistoryRecord) {
  validateDraft(value);
  if (value.version !== 1 || typeof value.id !== 'string' || !Number.isFinite(Date.parse(value.createdAt)) ||
    !value.files || typeof value.files !== 'object') {
    throw new Error('A saved history record has an unsupported format. It has not been deleted.');
  }
}

const newestFirst = (a: TeachingHistoryRecord, b: TeachingHistoryRecord) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

export type HistoryFileInput = {
  draft: TeachingHistoryDraft; historyId?: string | null;
  format: TeachingFileFormat; filename: string; blob: Blob;
};

/** Separate stores keep potentially large file bytes out of history-list reads. */
export function createTeachingHistoryStore(factory?: IDBFactory) {
  let connection: Promise<IDBDatabase> | undefined;

  function open(): Promise<IDBDatabase> {
    if (connection) return connection;
    const engine = factory ?? globalThis.indexedDB;
    if (!engine) return Promise.reject(new Error(unavailable));
    const pending = new Promise<IDBDatabase>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        settled = true;
        reject(new Error('Browser history could not be opened. Close other CourseBound tabs and retry; existing records have not been deleted.'));
      }, 8000);
      let request: IDBOpenDBRequest;
      try { request = engine.open(DATABASE, 1); }
      catch (error) { clearTimeout(timer); reject(storageError(error)); return; }
      request.onupgradeneeded = () => {
        const db = request.result;
        const entries = db.createObjectStore(ENTRIES, { keyPath: 'id' });
        entries.createIndex('kind', 'kind');
        const files = db.createObjectStore(FILES, { keyPath: ['historyId', 'format'] });
        files.createIndex('historyId', 'historyId');
      };
      request.onerror = () => {
        clearTimeout(timer); settled = true;
        reject(storageError(request.error));
      };
      request.onblocked = () => {
        clearTimeout(timer); settled = true;
        reject(new Error('Another tab is blocking browser history. Close other CourseBound tabs and retry.'));
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        const db = request.result;
        if (settled) { db.close(); return; }
        settled = true;
        db.onversionchange = () => { db.close(); connection = undefined; };
        db.onclose = () => { connection = undefined; };
        resolve(db);
      };
    });
    connection = pending;
    void pending.catch(() => { if (connection === pending) connection = undefined; });
    return pending;
  }

  async function write(draft: TeachingHistoryDraft, historyId?: string | null, file?: HistoryFileInput) {
    validateDraft(draft);
    // Capture before any async work; edits made while IndexedDB opens cannot mutate the saved version.
    const snapshot = structuredClone(draft);
    if (file && (!(file.blob instanceof Blob) || file.blob.size === 0 || !file.filename.trim())) {
      throw new Error('An empty or invalid document cannot be saved to history.');
    }
    const db = await open();
    return new Promise<TeachingHistoryRecord>((resolve, reject) => {
      const transaction = db.transaction([ENTRIES, FILES], 'readwrite');
      const entries = transaction.objectStore(ENTRIES), files = transaction.objectStore(FILES);
      let saved: TeachingHistoryRecord | undefined;
      let failure: unknown;
      transaction.oncomplete = () => saved ? resolve(saved) : reject(new Error('History was not saved.'));
      transaction.onabort = () => reject(storageError(failure ?? transaction.error));
      transaction.onerror = () => { failure ??= transaction.error; };

      const existingRequest = entries.get(historyId ?? '');
      const categoryRequest = entries.index('kind').getAll(snapshot.kind);
      categoryRequest.onsuccess = () => {
        try {
          const existing = existingRequest.result as TeachingHistoryRecord | undefined;
          const category = categoryRequest.result as TeachingHistoryRecord[];
          category.forEach(validateRecord);
          if (existing) validateRecord(existing);
          if (existing && existing.kind !== snapshot.kind) throw new Error('This record belongs to a different material category.');
          const unchanged = existing && existing.title === snapshot.title && JSON.stringify(existing.payload) === JSON.stringify(snapshot.payload);
          saved = unchanged ? existing : {
            ...snapshot, version: 1, id: crypto.randomUUID(),
            // A serialized transaction gives concurrent tabs a reliable newest-first order,
            // even if several documents are saved during the same clock millisecond.
            createdAt: new Date(Math.max(Date.now(), ...category.map(entry => Date.parse(entry.createdAt) + 1))).toISOString(),
            files: {},
          };
          if (file) {
            const info = { filename: file.filename, size: file.blob.size, savedAt: new Date().toISOString() };
            saved = { ...saved, files: { ...saved.files, [file.format]: info } };
            files.put({ ...info, historyId: saved.id, format: file.format, blob: file.blob } satisfies TeachingHistoryFile);
          }
          entries.put(saved);
          // All writes and eviction share one transaction, including file cleanup.
          const old = [...category.filter(entry => entry.id !== saved!.id), saved].sort(newestFirst).slice(TEACHING_HISTORY_LIMIT);
          for (const entry of old) {
            entries.delete(entry.id);
            const cursorRequest = files.index('historyId').openKeyCursor(entry.id);
            cursorRequest.onsuccess = () => {
              const cursor = cursorRequest.result;
              if (cursor) { files.delete(cursor.primaryKey); cursor.continue(); }
            };
          }
        } catch (error) { failure = error; transaction.abort(); }
      };
    });
  }

  async function list(kind: TeachingHistoryKind) {
    const db = await open();
    return new Promise<TeachingHistoryRecord[]>((resolve, reject) => {
      const transaction = db.transaction(ENTRIES, 'readonly');
      const request = transaction.objectStore(ENTRIES).index('kind').getAll(kind);
      let records: TeachingHistoryRecord[] = [];
      let failure: unknown;
      request.onsuccess = () => {
        try {
          records = request.result as TeachingHistoryRecord[];
          records.forEach(validateRecord);
          records.sort(newestFirst);
        } catch (error) { failure = error; transaction.abort(); }
      };
      transaction.oncomplete = () => resolve(records);
      transaction.onabort = () => reject(storageError(failure ?? transaction.error));
      transaction.onerror = () => { failure ??= transaction.error; };
    });
  }

  async function getFile(historyId: string, format: TeachingFileFormat) {
    const db = await open();
    return new Promise<TeachingHistoryFile | null>((resolve, reject) => {
      const transaction = db.transaction(FILES, 'readonly');
      const request = transaction.objectStore(FILES).get([historyId, format]);
      transaction.oncomplete = () => resolve((request.result as TeachingHistoryFile | undefined) ?? null);
      transaction.onabort = () => reject(storageError(transaction.error));
    });
  }

  return {
    saveDraft: (draft: TeachingHistoryDraft, historyId?: string | null) => write(draft, historyId),
    saveFile: (input: HistoryFileInput) => write(input.draft, input.historyId, input),
    list, getFile,
    async close() {
      const previous = connection; connection = undefined;
      if (previous) { try { (await previous).close(); } catch { /* Failed opens have no connection to close. */ } }
    },
  };
}
