import { integer, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';
import { usersTable } from './auth';

export const classUpdatesTable = pgTable('class_updates', {
  id: text('id').primaryKey(),
  body: text('body').notNull(),
  version: integer('version').notNull().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: varchar('updated_by').references(() => usersTable.id, { onDelete: 'set null' }),
});
export const insertClassUpdateSchema = createInsertSchema(classUpdatesTable).omit({ updatedAt: true });
export type InsertClassUpdate = z.infer<typeof insertClassUpdateSchema>;
export type ClassUpdateRow = typeof classUpdatesTable.$inferSelect;
