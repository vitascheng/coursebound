import { pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

// No names, transcripts, free-text labels, or IP addresses.
// Opaque browser hashes permit deduplication and withdrawal, not verified identity.
export const contributionsTable = pgTable("concept_contributions", {
  browserHash: text("browser_hash").primaryKey(),
  tags: text("tags").array().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
export const insertContributionSchema = createInsertSchema(contributionsTable);
export type Contribution = typeof contributionsTable.$inferSelect;
