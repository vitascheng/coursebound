import { integer, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';
import { usersTable } from './auth';
import { tutorConversationsTable } from './tutor-conversations';

export const sharedChatsTable = pgTable('shared_chats', {
  id: uuid('id').primaryKey(),
  userId: varchar('user_id').notNull().references(() => usersTable.id, { onDelete: 'cascade' }),
  consentVersion: integer('consent_version').notNull(),
  clientKey: uuid('client_key').notNull(),
  title: text('title').notNull(),
  tutorConversationId: uuid('tutor_conversation_id').references(() => tutorConversationsTable.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [uniqueIndex('shared_chats_owner_epoch_key').on(table.userId, table.consentVersion, table.clientKey)]);
export const insertSharedChatSchema = createInsertSchema(sharedChatsTable).omit({ createdAt: true });
export type InsertSharedChat = z.infer<typeof insertSharedChatSchema>;
export type SharedChatRow = typeof sharedChatsTable.$inferSelect;
