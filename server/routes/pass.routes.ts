import express from 'express';
import { authMiddleware, AuthenticatedRequest } from '../auth.js';
import { findUserById, getUserCycles, updateUser } from '../db/index.js';
import { isLiveRange } from '../db/cycles.js';
import { isReservedSampleCycleId } from '../../shared/engine/sampleData.js';
import {
  applyPause,
  applyResume,
  decidePause,
  resolveOfferStatus,
  PAUSE_REFUSAL_MESSAGES_FA,
} from '../../shared/offer/entitlement.js';
import { lateWindowLogicalToday } from '../utils/logDateWindow.js';
import { toPublicUser } from '../utils/publicUser.js';

/**
 * Cycle Pass pause between seasons (ADR-040). Once per gap, up to PASS_PAUSE_MAX_DAYS; it ends by
 * itself, by `POST /api/pass/resume`, or when a new season is created (server/offer/passGate.ts).
 * Pausing never touches records or logging.
 */
export function registerPassRoutes(app: express.Express): void {
  app.get('/api/pass', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = await findUserById(req.user!.userId);
      if (!user) return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
      res.json({ offer: resolveOfferStatus(user), user: toPublicUser(user) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/pass/pause', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const user = await findUserById(userId);
      if (!user) return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });

      const today = lateWindowLogicalToday(req.body?.clientLogicalToday);
      // Real seasons only: the read-only sample never opens or closes a gap.
      const cycles = (await getUserCycles(userId)).filter((c) => !isReservedSampleCycleId(c.id));
      // Same "owns its days" rule as the overlap check (an early-ended season ends on its new end date).
      const live = cycles.filter(isLiveRange);
      const created = cycles.map((c) => new Date(c.createdAt as any).getTime()).filter(Number.isFinite);
      const newest = created.length ? new Date(Math.max(...created)) : null;
      const decision = decidePause(user, {
        hasOpenOrUpcomingSeason: live.some((c) => c.endDate >= today),
        newestSeasonCreatedAt: newest,
      });
      if (!decision.allowed) {
        return res.status(409).json({
          code: 'PAUSE_NOT_ALLOWED',
          reason: decision.reason,
          messageFa: PAUSE_REFUSAL_MESSAGES_FA[decision.reason],
        });
      }
      const updated = await updateUser(userId, applyPause(user));
      res.json({ offer: resolveOfferStatus(updated!), user: toPublicUser(updated) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/pass/resume', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const user = await findUserById(userId);
      if (!user) return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
      const updated = user.passPausedAt ? await updateUser(userId, applyResume(user)) : user;
      res.json({ offer: resolveOfferStatus(updated!), user: toPublicUser(updated) });
    } catch (error) {
      next(error);
    }
  });
}
