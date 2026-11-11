import { integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tutorConversationsTable } from './tutor-conversations';

export const tutorMemoriesTable = pgTable('tutor_memories', {
  conversationId: uuid('conversation_id').notNull().references(() => tutorConversationsTable.id, { onDelete: 'cascade' }),
  // "private" or "shared:<consent epoch>". Never reuse private context for a
  // reply that will be shared, or an earlier epoch after withdrawal/re-opt-in.
  scopeKey: text('scope_key').notNull(),
  summary: text('summary').notNull(),
  throughSequence: integer('through_sequence').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [primaryKey({ columns: [table.conversationId, table.scopeKey] })]);
