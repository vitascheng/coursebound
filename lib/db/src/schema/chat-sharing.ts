import { boolean, integer, pgTable, timestamp, varchar } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';
import { usersTable } from './auth';

export const chatSharingTable = pgTable('chat_sharing', {
  userId: varchar('user_id').primaryKey().references(() => usersTable.id, { onDelete: 'cascade' }),
  enabled: boolean('enabled').notNull().default(false),
  needsConfirmation: boolean('needs_confirmation').notNull().default(false),
  version: integer('version').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
export const insertChatSharingSchema = createInsertSchema(chatSharingTable).omit({ updatedAt: true });
export type InsertChatSharing = z.infer<typeof insertChatSharingSchema>;
export type ChatSharingRow = typeof chatSharingTable.$inferSelect;
