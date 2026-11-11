import { index, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { usersTable } from './auth';

export const classroomThreadsTable = pgTable('classroom_threads', {
  id: uuid('id').primaryKey().defaultRandom(),
  authorId: varchar('author_id').references(() => usersTable.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role', { enum: ['student', 'instructor'] }).notNull(),
  body: text('body').notNull(),
  clientRequestId: uuid('client_request_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, precision: 3 }).notNull().defaultNow(),
}, table => [
  index('classroom_threads_created').on(table.createdAt, table.id),
  uniqueIndex('classroom_threads_submission').on(table.authorId, table.clientRequestId),
]);

export const classroomRepliesTable = pgTable('classroom_replies', {
  id: uuid('id').primaryKey().defaultRandom(),
  threadId: uuid('thread_id').notNull().references(() => classroomThreadsTable.id, { onDelete: 'cascade' }),
  authorId: varchar('author_id').references(() => usersTable.id, { onDelete: 'set null' }),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role', { enum: ['student', 'instructor'] }).notNull(),
  body: text('body').notNull(),
  clientRequestId: uuid('client_request_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, precision: 3 }).notNull().defaultNow(),
}, table => [
  index('classroom_replies_thread_created').on(table.threadId, table.createdAt, table.id),
  uniqueIndex('classroom_replies_submission').on(table.authorId, table.clientRequestId),
]);
