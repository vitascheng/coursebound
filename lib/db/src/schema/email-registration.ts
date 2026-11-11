import { index, integer, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';

export const emailRegistrationsTable = pgTable('email_registrations', {
  id: uuid('id').primaryKey().defaultRandom(),
  identifierKey: varchar('identifier_key', { length: 64 }).notNull(),
  codeHash: varchar('code_hash', { length: 64 }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  delivery: text('delivery', { enum: ['pending', 'sent', 'failed'] }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  authorizationHash: varchar('authorization_hash', { length: 64 }),
  authorizationExpiresAt: timestamp('authorization_expires_at', { withTimezone: true }),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [index('email_registrations_identifier').on(table.identifierKey), index('email_registrations_expiry').on(table.expiresAt)]);
export const insertEmailRegistrationSchema = createInsertSchema(emailRegistrationsTable).omit({ id: true, createdAt: true });
export type InsertEmailRegistration = z.infer<typeof insertEmailRegistrationSchema>;
export type EmailRegistration = typeof emailRegistrationsTable.$inferSelect;
