import express from 'express';
import {
  authMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import { getGuideOfferForUser, listBootcampProgress, upsertBootcampProgress } from '../bootcamp/store.js';
import { canMarkGuideLessons } from '../../shared/offer/entitlement.js';
import { publicPassFields } from '../utils/publicUser.js';
import { bootcampProgressSchema, validateBody } from '../utils/validation.js';

/**
 * Guide lessons (part of the Cycle Pass, ADR-040): program content, offer status, lesson-read marks.
 * The Product core never calls these and is never gated by them.
 */
export function registerBootcampRoutes(app: express.Express): void {
  app.get('/api/bootcamp/me', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const payload = await getGuideOfferForUser(req.user!.userId);
      if (!payload) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
      }
      const progress = await listBootcampProgress(req.user!.userId, payload.program.id);
      res.json({
        success: true,
        offer: payload.offer,
        program: payload.program,
        progress,
        user: { id: payload.user.id, ...publicPassFields(payload.user) },
      });
    } catch (error) {
      next(error);
    }
  });

  // No rejectStaleDatasetGeneration here, on purpose: a data reset keeps lesson marks
  // (RESET_KEPT_TABLES), so a mark made offline before the reset is still valid, and refusing it
  // would delete it from the device. The upsert key makes a replay harmless.
  app.post('/api/bootcamp/progress', authMiddleware, validateBody(bootcampProgressSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const payload = await getGuideOfferForUser(userId);
      if (!payload) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
      }
      if (!canMarkGuideLessons(payload.offer.guide)) {
        return res.status(403).json({
          code: 'GUIDE_LOCKED',
          messageFa:
            payload.offer.guide === 'landing'
              ? 'گذرنامهٔ فصل تمام شده؛ درس‌ها هنوز خواندنی‌اند ولی علامت خواندن بسته است.'
              : 'علامت خواندن درس با گذرنامهٔ فصل باز می‌شود.',
        });
      }
      const { programId = payload.program.id, dayIndex } = req.body;
      if (programId !== payload.program.id) {
        return res.status(400).json({ code: 'INVALID_PROGRAM', messageFa: 'برنامهٔ راهنما ناشناخته است.' });
      }
      if (dayIndex > payload.program.durationDays) {
        return res.status(400).json({ code: 'INVALID_DAY', messageFa: 'شمارهٔ روز راهنما نامعتبر است.' });
      }
      const row = await upsertBootcampProgress({
        userId,
        programId,
        dayIndex,
        completed: req.body.completed,
        note: req.body.note ?? null,
        lastClientOperationId: req.body.lastClientOperationId ?? null,
      });
      res.json({ success: true, progress: row });
    } catch (error) {
      next(error);
    }
  });
}
