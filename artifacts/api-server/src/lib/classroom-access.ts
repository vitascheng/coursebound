import type { AuthUser } from '@workspace/api-zod';
import type { NextFunction, Request, Response } from 'express';
import { requestOrigin } from './request-origin';

export function displayName(user: AuthUser): string { return user.andrewId; }
export function requireSameOrigin(req: Request, res: Response, next: NextFunction) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    try {
      if (req.get('sec-fetch-site') === 'cross-site' || (req.get('origin') && req.get('origin') !== requestOrigin(req))) throw new Error('Cross-site write');
    } catch { res.status(403).json({ error: 'This action must be sent from the course workspace.' }); return; }
  }
  next();
}
export function requireLogin(req: Request, res: Response, next: NextFunction) {
  res.set('Cache-Control', 'no-store');
  if (!req.isAuthenticated()) { res.status(401).json({ error: 'Please log in to use this course discussion.' }); return; }
  if (req.user.mustChangePassword) { res.status(403).json({ error: 'Change your temporary password before continuing.', code: 'PASSWORD_CHANGE_REQUIRED' }); return; }
  requireSameOrigin(req, res, next);
}
export function requireInstructor(req: Request, res: Response, next: NextFunction) {
  requireLogin(req, res, () => {
    if (req.user?.role !== 'instructor') {
      res.status(403).json({ error: 'This account does not have instructor access.' });
      return;
    }
    next();
  });
}
