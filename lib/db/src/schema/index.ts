// Export your models here. Add one export per file
// export * from "./posts";
//
// Each model/table should ideally be split into different files.
// Each model/table should define a Drizzle table, insert schema, and types:
//
//   import { pgTable, text, serial } from "drizzle-orm/pg-core";
//   import { createInsertSchema } from "drizzle-zod";
//   import { z } from "zod/v4";
//
//   export const postsTable = pgTable("posts", {
//     id: serial("id").primaryKey(),
//     title: text("title").notNull(),
//   });
//
//   export const insertPostSchema = createInsertSchema(postsTable).omit({ id: true });
//   export type InsertPost = z.infer<typeof insertPostSchema>;
//   export type Post = typeof postsTable.$inferSelect;

export * from "./contributions";
export * from "./auth";
export * from "./classroom";
export * from "./password-recovery";
export * from "./email-registration";
export * from "./class-update";
export * from "./chat-sharing";
export * from "./shared-chats";
export * from "./shared-chat-exchanges";
export * from "./tutor-conversations";
export * from "./tutor-exchanges";
export * from "./tutor-memories";
export * from "./course-files";