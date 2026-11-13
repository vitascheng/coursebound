import { boolean, index, integer, jsonb, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { usersTable } from './auth';

export type HandoutChatContext = {
  widgetId: string; title: string; instructions: string; section: string; chapter: string;
  context: { title: string; text: string; resourceId: string | null }[];
};
export const tutorConversationsTable = pgTable('tutor_conversations', {
  id: uuid('id').primaryKey(),
  userId: varchar('user_id').notNull().references(() => usersTable.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  titleEdited: boolean('title_edited').notNull().default(false),
  kind: text('kind').$type<'workspace' | 'problem'>().notNull(),
  problemId: text('problem_id'),
  handoutContext: jsonb('handout_context').$type<HandoutChatContext>(),
  solutionRevealed: boolean('solution_revealed').notNull().default(false),
  version: integer('version').notNull().default(1),
  nextSequence: integer('next_sequence').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('tutor_conversations_owner_updated').on(table.userId, table.updatedAt)]);
export type TutorConversationRow = typeof tutorConversationsTable.$inferSelect;
