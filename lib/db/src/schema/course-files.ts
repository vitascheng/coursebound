import { bigint, boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { usersTable } from './auth';

export type FilePlacement = { id: string; location: 'home' | 'handout' };
export type HandoutDocumentData = {
  title: string; description: string;
  nodes: { id: string; parentId: string | null; type: 'section' | 'chapter' | 'file' | 'text' | 'chatbot' | 'collection'; title: string; body: string; resourceId?: string; collection?: 'notes' | 'problems' | 'original-textbook' }[];
};
export type FileDirectory = {
  sections: { title: string; startPage: number; endPage: number }[];
  problems: { label: string; question: string; page: number }[];
  excludedTutorPages: number[];
};
export const courseFileResources = pgTable('course_file_resources', {
  id: text('id').primaryKey(), title: text('title').notNull(), description: text('description').notNull().default(''),
  kind: text('kind').notNull(), category: text('category'), builtin: boolean('builtin').notNull().default(false),
  revision: integer('revision').notNull().default(1), activeVersionId: uuid('active_version_id'),
  createdBy: text('created_by').references(() => usersTable.id, { onDelete: 'set null' }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }), updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
export const courseFileVersions = pgTable('course_file_versions', {
  id: uuid('id').primaryKey(), resourceId: text('resource_id').notNull().references(() => courseFileResources.id, { onDelete: 'cascade' }),
  number: integer('number').notNull(), title: text('title').notNull().default(''), description: text('description').notNull().default(''),
  name: text('name').notNull(), contentType: text('content_type').notNull(),
  size: bigint('size', { mode: 'number' }).notNull(), builtin: boolean('builtin').notNull().default(false),
  status: text('status').notNull().default('pending_upload'), revision: integer('revision').notNull().default(1),
  objectPath: text('object_path'), generation: text('generation'), sha256: text('sha256'),
  pageCount: integer('page_count').notNull().default(0), directory: jsonb('directory').$type<FileDirectory>(),
  error: text('error'), leaseId: uuid('lease_id'), leasedAt: timestamp('leased_at', { withTimezone: true }),
  uploadExpiresAt: timestamp('upload_expires_at', { withTimezone: true }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }), reviewedBy: text('reviewed_by').references(() => usersTable.id, { onDelete: 'set null' }),
  publishedAt: timestamp('published_at', { withTimezone: true }), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  editSourceVersionId: uuid('edit_source_version_id'),
  createdBy: text('created_by').references(() => usersTable.id, { onDelete: 'set null' }),
}, t => [uniqueIndex('course_file_version_number').on(t.resourceId, t.number), index('course_file_version_object_path').on(t.objectPath)]);
export const courseFilePages = pgTable('course_file_pages', {
  id: text('id').primaryKey(), versionId: uuid('version_id').notNull().references(() => courseFileVersions.id, { onDelete: 'cascade' }),
  page: integer('page').notNull(), rawText: text('raw_text').notNull(), markdown: text('markdown'),
  checks: jsonb('checks').$type<string[]>().notNull().default([]), headings: jsonb('headings').$type<string[]>().notNull().default([]),
  exercises: jsonb('exercises').$type<{ label: string; question: string }[]>().notNull().default([]),
  tutorEligible: boolean('tutor_eligible').notNull().default(false), status: text('status').notNull().default('pending'),
}, t => [uniqueIndex('course_file_page_number').on(t.versionId, t.page), index('course_file_page_version').on(t.versionId)]);
export const courseFileManifests = pgTable('course_file_manifests', {
  id: text('id').primaryKey(), revision: integer('revision').notNull().default(1),
  layout: jsonb('layout').$type<FilePlacement[]>().notNull(),
  handoutRevision: integer('handout_revision').notNull().default(1),
  handoutDraft: jsonb('handout_draft').$type<HandoutDocumentData>(),
  handoutPublished: jsonb('handout_published').$type<HandoutDocumentData>(),
  handoutPublishedAt: timestamp('handout_published_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text('updated_by').references(() => usersTable.id, { onDelete: 'set null' }),
});
export type CourseFileVersionRow = typeof courseFileVersions.$inferSelect;
export type CourseFileResourceRow = typeof courseFileResources.$inferSelect;

// These summaries intentionally contain no filenames, object paths or page tokens.
export type CourseFileCleanupResult = {
  runId: string; status: 'running' | 'completed' | 'partial' | 'interrupted' | 'busy' | 'disabled' | 'failed';
  scanned: number; deletedStaging: number; deletedSealed: number; missing: number; changed: number;
  retained: number; leased: number; tooYoung: number; ignored: number; errors: number;
  hasMoreStaging: boolean; hasMoreSealed: boolean;
};
export const courseFileCleanupState = pgTable('course_file_cleanup_state', {
  id: text('id').primaryKey(), stagingCursor: text('staging_cursor'), sealedCursor: text('sealed_cursor'),
});
export const courseFileCleanupRuns = pgTable('course_file_cleanup_runs', {
  id: uuid('id').primaryKey(), startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  result: jsonb('result').$type<CourseFileCleanupResult>().notNull(),
}, t => [index('course_file_cleanup_started').on(t.startedAt)]);
