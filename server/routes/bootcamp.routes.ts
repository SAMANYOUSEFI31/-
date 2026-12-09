import express from 'express';
import {
  authMiddleware,
  AuthenticatedRequest
} from '../auth.js';

/**
 * Monthly bootcamp offer endpoints (catalog + entitlement + progress).
 */
export function registerBootcampRoutes(app: express.Express): void {
  /* =========================================================================
   * BOOTCAMP OFFER ENDPOINTS (guide10 → monthly subscription product)
   * ========================================================================= */
  app.get('/api/bootcamp/program', async (_req, res, next) => {
    try {
      const { getBootcampProgram } = await import('../../src/features/bootcamp/content/guide21.js');
      res.json({ success: true, program: getBootcampProgram() });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/bootcamp/me', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const { getBootcampEntitlementForUser, listBootcampProgress } = await import('../bootcamp/store.js');
      const payload = await getBootcampEntitlementForUser(req.user!.userId);
      if (!payload) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
      }
      const progress = await listBootcampProgress(req.user!.userId, payload.program.id);
      res.json({
        success: true,
        entitlement: payload.entitlement,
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
      const { upsertBootcampProgress, getBootcampEntitlementForUser } = await import('../bootcamp/store.js');
      const userId = req.user!.userId;
      const entitled = await getBootcampEntitlementForUser(userId);
      if (!entitled?.entitlement.entitled) {
        return res.status(403).json({
          code: 'BOOTCAMP_LOCKED',
          messageFa: 'برای ثبت پیشرفت بوت‌کمپ باید اشتراک ماهانه یا دسترسی سامورایی فعال باشد.',
        });
      }
      const programId = String(req.body?.programId || entitled.program.id);
      const dayIndex = Number(req.body?.dayIndex);
      if (!Number.isInteger(dayIndex) || dayIndex < 1 || dayIndex > entitled.program.durationDays) {
        return res.status(400).json({ code: 'INVALID_DAY', messageFa: 'شماره روز بوت‌کمپ نامعتبر است.' });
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
