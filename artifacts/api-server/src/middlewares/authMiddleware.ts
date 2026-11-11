import type { AuthUser } from '@workspace/api-zod';
import type { NextFunction, Request, Response } from 'express';
import { db, usersTable } from '@workspace/db';
import { and, eq, isNotNull } from 'drizzle-orm';
import { authUser, clearSession, getSession, getSessionId } from '../lib/auth';

declare global {
  namespace Express {
    interface User extends AuthUser {}
    interface Request {
      user?: User;
      isAuthenticated(): this is Request & { user: User };
    }
  }
}
export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  req.isAuthenticated = function (this: Request) { return !!this.user; } as Request['isAuthenticated'];
  const sid = getSessionId(req);
  if (!sid) { next(); return; }
  const session = await getSession(sid);
  if (!session) { await clearSession(res, sid); next(); return; }
  // Roles, active credentials and revocations are read from the database on
  // every request, not from a browser role, old OIDC claim or cached session.
  const [user] = await db.select({
    id: usersTable.id, andrewId: usersTable.andrewId, role: usersTable.role,
    mustChangePassword: usersTable.mustChangePassword, credentialVersion: usersTable.credentialVersion,
  }).from(usersTable).where(and(eq(usersTable.id, session.userId), isNotNull(usersTable.andrewId), isNotNull(usersTable.passwordHash)));
  if (!user || user.credentialVersion !== session.credentialVersion) { await clearSession(res, sid); next(); return; }
  req.user = authUser(user);
  next();
}
