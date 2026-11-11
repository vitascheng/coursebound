import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';
import { sharedChatsTable } from './shared-chats';
import { tutorExchangesTable } from './tutor-exchanges';

export const sharedChatExchangesTable = pgTable('shared_chat_exchanges', {
  id: uuid('id').primaryKey(),
  conversationId: uuid('conversation_id').notNull().references(() => sharedChatsTable.id, { onDelete: 'cascade' }),
  tutorExchangeId: uuid('tutor_exchange_id').references(() => tutorExchangesTable.id, { onDelete: 'cascade' }),
  question: text('question').notNull(),
  answer: text('answer'),
  replyMode: text('reply_mode'),
  citations: text('citations').array().notNull().default([]),
  problemId: text('problem_id'),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  repliedAt: timestamp('replied_at', { withTimezone: true }),
}, table => [
  index('shared_chat_exchanges_conversation').on(table.conversationId, table.submittedAt),
  uniqueIndex('shared_chat_exchanges_tutor_exchange_key').on(table.tutorExchangeId),
]);
export const insertSharedChatExchangeSchema = createInsertSchema(sharedChatExchangesTable).omit({ submittedAt: true });
export type InsertSharedChatExchange = z.infer<typeof insertSharedChatExchangeSchema>;
export type SharedChatExchangeRow = typeof sharedChatExchangesTable.$inferSelect;
