import type { Express } from 'express';
import { authMiddleware, AuthenticatedRequest } from '../auth.js';
import { resetUserTrainingData } from '../db/index.js';
import { validateBody, resetDataSchema } from '../utils/validation.js';

/**
 * ADR-027 §5: POST /api/me/reset-data permanently deletes the signed-in user's cycles, days,
 * reviews and goals (server side). The account and subscription stay. Never queued offline.
 */
export function registerAccountRoutes(app: Express): void {
  app.post('/api/me/reset-data', authMiddleware, validateBody(resetDataSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const deleted = await resetUserTrainingData(userId);
      res.json({ ok: true, deleted });
    } catch (error) {
      next(error);
    }
  });
}
