import { index, integer, pgTable, text, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { usersTable } from './auth';

export const passwordRecoveriesTable = pgTable('password_recoveries', {
  id: uuid('id').primaryKey().defaultRandom(),
  identifierKey: varchar('identifier_key', { length: 64 }).notNull(),
  userId: varchar('user_id').references(() => usersTable.id, { onDelete: 'cascade' }),
  credentialVersion: integer('credential_version'),
  codeHash: varchar('code_hash', { length: 64 }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  delivery: text('delivery', { enum: ['pending', 'sent', 'failed', 'ineligible'] }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  resetTokenHash: varchar('reset_token_hash', { length: 64 }),
  resetExpiresAt: timestamp('reset_expires_at', { withTimezone: true }),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  index('password_recoveries_identifier').on(table.identifierKey),
  index('password_recoveries_expiry').on(table.expiresAt),
]);

export const insertPasswordRecoverySchema = createInsertSchema(passwordRecoveriesTable).omit({ createdAt: true });
export type PasswordRecovery = typeof passwordRecoveriesTable.$inferSelect;
