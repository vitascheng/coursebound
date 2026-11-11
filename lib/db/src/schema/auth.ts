import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';

export const sessionsTable = pgTable('sessions', {
  sid: varchar('sid').primaryKey(),
  sess: jsonb('sess').notNull(),
  expire: timestamp('expire').notNull(),
}, table => [index('IDX_session_expire').on(table.expire)]);

export const usersTable = pgTable('users', {
  id: varchar('id').primaryKey().default(sql`gen_random_uuid()`),
  // Nullable only for legacy account migration and reserved, inactive accounts.
  andrewId: varchar('andrew_id', { length: 32 }).unique(),
  passwordHash: text('password_hash'),
  role: text('role', { enum: ['student', 'instructor'] }).notNull().default('student'),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  credentialVersion: integer('credential_version').notNull().default(1),
  email: varchar('email').unique(),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  firstName: varchar('first_name'),
  lastName: varchar('last_name'),
  profileImageUrl: varchar('profile_image_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});
export type User = typeof usersTable.$inferSelect;

// Shared across server instances. Keys are keyed hashes, never raw IPs or IDs.
export const authRateLimitsTable = pgTable('auth_rate_limits', {
  key: varchar('key', { length: 80 }).primaryKey(),
  attempts: integer('attempts').notNull(),
  resetAt: timestamp('reset_at', { withTimezone: true }).notNull(),
}, table => [index('auth_rate_limits_reset').on(table.resetAt)]);
