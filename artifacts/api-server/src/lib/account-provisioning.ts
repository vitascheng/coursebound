import { db, usersTable, sessionsTable, classroomThreadsTable, classroomRepliesTable } from '@workspace/db';
import { eq, inArray, isNull, sql } from 'drizzle-orm';
import { hashPassword } from './passwords';

export function normalizeAndrewId(value: string): string {
  const id = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{0,31}$/.test(id)) throw new Error('Andrew IDs must use 1–32 letters, digits, dots, underscores or hyphens.');
  return id;
}

// Owner-operated utility only. There is deliberately NO HTTP route for this.
// Undefined password reserves an inactive teacher account without inventing a
// default credential, and cannot reset an already active teacher's password.
export async function provisionInstructors(input: { andrewIds: string[]; initialPassword?: string; removeLegacyAccounts?: boolean }) {
  const ids = [...new Set(input.andrewIds.map(normalizeAndrewId))];
  if (!ids.length) throw new Error('Specify at least one instructor Andrew ID.');
  if (input.initialPassword !== undefined && (input.initialPassword.length < 8 || input.initialPassword.length > 128 || !input.initialPassword.trim())) {
    throw new Error('The temporary password must contain 8–128 characters.');
  }
  const existing = await db.select().from(usersTable).where(inArray(usersTable.andrewId, ids));
  if (existing.some(user => user.role !== 'instructor')) throw new Error('An Andrew ID already belongs to a student. Explicit promotion requires a separate owner-approved operation.');
  const hashes = new Map<string, string>();
  if (input.initialPassword !== undefined) {
    for (const id of ids) {
      if (!existing.find(user => user.andrewId === id)?.passwordHash) hashes.set(id, await hashPassword(input.initialPassword));
    }
  }
  return db.transaction(async tx => {
    let removedAccounts = 0, removedSessions = 0;
    if (input.removeLegacyAccounts) {
      const legacy = await tx.select({ id: usersTable.id }).from(usersTable).where(isNull(usersTable.andrewId)).for('update');
      const oldIds = legacy.map(user => user.id);
      if (oldIds.length) {
        for (const table of [classroomThreadsTable, classroomRepliesTable]) {
          await tx.update(table).set({ authorName: sql`case when ${table.authorRole} = 'instructor' then 'Former instructor' else 'Former student' end` }).where(inArray(table.authorId, oldIds));
        }
        removedAccounts = (await tx.delete(usersTable).where(inArray(usersTable.id, oldIds)).returning({ id: usersTable.id })).length;
      }
      removedSessions = (await tx.delete(sessionsTable).where(sql`${sessionsTable.sess}->>'kind' is distinct from 'password-v1'`).returning({ sid: sessionsTable.sid })).length;
    }
    let created = 0, activated = 0, inactive = 0;
    for (const id of ids) {
      const [current] = await tx.select().from(usersTable).where(eq(usersTable.andrewId, id)).for('update');
      if (current && current.role !== 'instructor') throw new Error('An account changed during provisioning. No migration was committed.');
      const hash = hashes.get(id);
      if (!current) {
        const [inserted] = await tx.insert(usersTable).values({
          andrewId: id, role: 'instructor', passwordHash: hash ?? null, mustChangePassword: true, credentialVersion: 1,
        }).onConflictDoNothing().returning({ id: usersTable.id });
        if (!inserted) throw new Error('An Andrew ID was registered during provisioning. No migration was committed.');
        created++;
        if (hash) activated++; else inactive++;
      } else if (!current.passwordHash && hash) {
        await tx.update(usersTable).set({ passwordHash: hash, mustChangePassword: true, credentialVersion: current.credentialVersion + 1 }).where(eq(usersTable.id, current.id));
        await tx.delete(sessionsTable).where(sql`${sessionsTable.sess}->>'userId' = ${current.id}`);
        activated++;
      } else if (!current.passwordHash) inactive++;
    }
    return { removedAccounts, removedSessions, createdInstructors: created, activatedInstructors: activated, inactiveInstructors: inactive };
  });
}
