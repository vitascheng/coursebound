import { boolean, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { tutorConversationsTable } from './tutor-conversations';

export interface SavedTutorContext {
  scope: 'private' | 'shared';
  earlierExchanges: number;
  summaryThroughSequence: number;
  summaryUsed: boolean;
  completeContext: boolean;
}
export const tutorExchangesTable = pgTable('tutor_exchanges', {
  id: uuid('id').primaryKey(),
  conversationId: uuid('conversation_id').notNull().references(() => tutorConversationsTable.id, { onDelete: 'cascade' }),
  requestId: uuid('request_id').notNull(),
  sequence: integer('sequence').notNull(),
  question: text('question').notNull(),
  answer: text('answer'),
  mode: text('mode').$type<'live' | 'fallback'>(),
  safeFailure: boolean('safe_failure').notNull().default(false),
  citations: text('citations').array().notNull().default([]),
  tags: text('tags').array().notNull().default([]),
  status: text('status').$type<'processing' | 'complete' | 'failed'>().notNull().default('processing'),
  attemptId: uuid('attempt_id').notNull(),
  attemptStartedAt: timestamp('attempt_started_at', { withTimezone: true }).notNull().defaultNow(),
  sharedConsentVersion: integer('shared_consent_version'),
  contextInfo: jsonb('context_info').$type<SavedTutorContext>(),
  lastError: text('last_error'),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  repliedAt: timestamp('replied_at', { withTimezone: true }),
}, table => [
  uniqueIndex('tutor_exchanges_request').on(table.conversationId, table.requestId),
  uniqueIndex('tutor_exchanges_sequence').on(table.conversationId, table.sequence),
]);
export type TutorExchangeRow = typeof tutorExchangesTable.$inferSelect;
