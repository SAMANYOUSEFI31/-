import express from 'express';
import {
  authMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import { getGuideOfferForUser, listBootcampProgress, upsertBootcampProgress } from '../bootcamp/store.js';
import { canMarkGuideLessons } from '../../shared/offer/entitlement.js';
import { getGuideProgram } from '../../shared/offer/guideProgram.js';

/**
 * Monthly guide (Offer) endpoints: program content, offer status, lesson-read marks.
 * The Product core never calls these and is never gated by them (ADR-004).
 */
export function registerBootcampRoutes(app: express.Express): void {
  app.get('/api/bootcamp/program', async (_req, res, next) => {
    try {
      res.json({ success: true, program: getGuideProgram() });
    } catch (error) {
      next(error);
    }
  });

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
        user: {
          id: payload.user.id,
          isVip: payload.user.isVip,
          vipExpiresAt: payload.user.vipExpiresAt,
          bootcampExpiresAt: payload.user.bootcampExpiresAt,
          tier: payload.user.tier,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/bootcamp/progress', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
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
              ? 'دورهٔ اشتراک راهنما تمام شده؛ درس‌ها هنوز خواندنی‌اند ولی علامت خواندن بسته است.'
              : 'علامت خواندن درس با اشتراک فعال راهنما باز می‌شود.',
        });
      }
      const programId = String(req.body?.programId || payload.program.id);
      if (programId !== payload.program.id) {
        return res.status(400).json({ code: 'INVALID_PROGRAM', messageFa: 'برنامهٔ راهنما ناشناخته است.' });
      }
      const dayIndex = Number(req.body?.dayIndex);
      if (!Number.isInteger(dayIndex) || dayIndex < 1 || dayIndex > payload.program.durationDays) {
        return res.status(400).json({ code: 'INVALID_DAY', messageFa: 'شمارهٔ روز راهنما نامعتبر است.' });
      }
      const row = await upsertBootcampProgress({
        userId,
        programId,
        dayIndex,
        completed: req.body?.completed !== false,
        note: typeof req.body?.note === 'string' ? req.body.note.slice(0, 2000) : null,
        revision: Number(req.body?.revision) || 1,
        lastClientOperationId: typeof req.body?.lastClientOperationId === 'string' ? req.body.lastClientOperationId : null,
      });
      res.json({ success: true, progress: row });
    } catch (error) {
      next(error);
    }
  });
}
