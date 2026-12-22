import type { Express } from 'express';
import { authMiddleware, AuthenticatedRequest } from '../auth.js';
import { resetUserTrainingData, findUserById, deleteUserAccount } from '../db/index.js';
import { validateBody, resetDataSchema, deleteAccountSchema } from '../utils/validation.js';
import { createOtpChallenge } from '../otp/index.js';
import { isOtpDebugEnabled } from '../config/security.js';
import { credentialAttemptRateLimiter } from '../middleware/security.js';
import { clearAuthCookie } from '../utils/authCookie.js';

/**
 * ADR-027 §5: POST /api/me/reset-data permanently deletes the signed-in user's cycles, days,
 * reviews and goals (server side). The account and subscription stay. Never queued offline.
 * Wave 2: reset also increments datasetGeneration so another device cannot replay CREATE_*.
 */
export function registerAccountRoutes(app: Express): void {
  app.post('/api/me/reset-data', authMiddleware, validateBody(resetDataSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const deleted = await resetUserTrainingData(userId);
      res.json({ ok: true, deleted, datasetGeneration: deleted.datasetGeneration });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/me/delete-account/send-otp', authMiddleware, credentialAttemptRateLimiter, async (req: AuthenticatedRequest, res, next) => {
    try {
      if (req.user?.isImpersonated) {
        return res.status(403).json({
          code: 'IMPERSONATION_DELETION_FORBIDDEN',
          messageFa: 'حذف حساب در نشست شبیه‌سازی‌شده مجاز نیست.',
        });
      }
      const user = await findUserById(req.user!.userId);
      if (!user?.phoneNumber) {
        return res.status(400).json({
          code: 'PHONE_REQUIRED',
          messageFa: 'برای حذف با کد تأیید، شماره موبایل حساب لازم است.',
        });
      }
      const created = await createOtpChallenge({
        phoneNumber: user.phoneNumber,
        purpose: 'ACCOUNT_DELETION',
        userId: user.id,
      });
      if (!created.success) {
        const wait = created.code === 'COOLDOWN_ACTIVE' || created.code === 'SMS_DAILY_LIMIT';
        return res.status(wait ? 429 : 400).json({
          code: created.code,
          messageFa: created.messageFa,
          ...(wait ? { retryAfterSeconds: created.retryAfterSeconds } : {}),
        });
      }
      res.json({
        ok: true,
        expiresInSeconds: created.expiresInSeconds,
        ...(isOtpDebugEnabled() && created.debugCode ? { debugCode: created.debugCode } : {}),
      });
    } catch (error) {
      next(error);
    }
  });

  // Password or code guesses, so the same limiter as sign-in (it sits outside /api/auth).
  app.post('/api/me/delete-account', authMiddleware, credentialAttemptRateLimiter, validateBody(deleteAccountSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await deleteUserAccount({
        userId: req.user!.userId,
        password: req.body.password,
        otpCode: req.body.otpCode,
        isImpersonated: Boolean(req.user?.isImpersonated),
      });
      if (!result.ok) {
        return res.status(result.status).json({ code: result.code, messageFa: result.messageFa });
      }
      clearAuthCookie(res);
      res.json({ ok: true });
    } catch (error) {
      next(error);
    }
  });
}
