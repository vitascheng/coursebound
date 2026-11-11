import { and, eq, sql } from 'drizzle-orm';
import { db, classUpdatesTable as updates, type ClassUpdateRow } from '@workspace/db';

// This application has one course; callers cannot choose another course or actor.
const COURSE_KEY = 'current-course';
function publicUpdate(row?: ClassUpdateRow) {
  return row
    ? { body: row.body, version: row.version, updatedAt: row.updatedAt.toISOString() }
    : { body: '', version: 0, updatedAt: null };
}
export async function readClassUpdate() {
  const [row] = await db.select().from(updates).where(eq(updates.id, COURSE_KEY));
  return publicUpdate(row);
}
export async function publishClassUpdate(input: { body: string; expectedVersion: number }, actorId: string) {
  const fields = { body: input.body.trim() ? input.body : '', updatedBy: actorId, updatedAt: new Date() };
  // Retain cleared rows and their versions: a stale editor must not recreate
  // an old announcement after another instructor has removed it.
  const [row] = input.expectedVersion === 0
    ? await db.insert(updates).values({ ...fields, id: COURSE_KEY, version: 1 })
      .onConflictDoNothing({ target: updates.id }).returning()
    : await db.update(updates).set({ ...fields, version: sql`${updates.version} + 1` })
      .where(and(eq(updates.id, COURSE_KEY), eq(updates.version, input.expectedVersion))).returning();
  return row ? publicUpdate(row) : null;
}
