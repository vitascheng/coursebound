import { createHmac } from 'node:crypto';
import { db, authRateLimitsTable as limits } from '@workspace/db';
import { sql } from 'drizzle-orm';

let operations = 0;
export async function consumeAuthLimit(kind: string, identity: string, maximum: number, windowMs: number) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('Session security configuration is required');
  const key = createHmac('sha256', secret).update(`${kind}:${identity}`).digest('hex');
  const now = new Date(), until = new Date(now.getTime() + windowMs);
  const [row] = await db.insert(limits).values({ key, attempts: 1, resetAt: until }).onConflictDoUpdate({
    target: limits.key,
    set: {
      attempts: sql`case when ${limits.resetAt} <= ${now} then 1 else ${limits.attempts} + 1 end`,
      resetAt: sql`case when ${limits.resetAt} <= ${now} then ${until} else ${limits.resetAt} end`,
    },
  }).returning();
  if (++operations % 128 === 0) await db.execute(sql`delete from ${limits} where ${limits.key} in (select ${limits.key} from ${limits} where ${limits.resetAt} <= ${now} limit 512)`);
  return { allowed: row.attempts <= maximum, retryAfter: Math.max(1, Math.ceil((row.resetAt.getTime() - now.getTime()) / 1000)) };
}
