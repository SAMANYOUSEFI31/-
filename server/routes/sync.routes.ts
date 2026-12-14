import type { Express } from 'express';
import { authMiddleware, AuthenticatedRequest } from '../auth.js';
import { getUserSyncCursor } from '../db/index.js';

/**
 * ADR-031: GET /api/sync/cursor — a fingerprint of the signed-in user's data. Clients poll it
 * while visible; when it changes they refetch. Works on serverless (no held connection).
 */
export function registerSyncRoutes(app: Express): void {
  app.get('/api/sync/cursor', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const cursor = await getUserSyncCursor(req.user!.userId);
      res.set('Cache-Control', 'no-store');
      res.json({ cursor });
    } catch (error) {
      next(error);
    }
  });
}
