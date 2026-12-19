import type { Express, Response, NextFunction } from 'express';
import { authMiddleware, AuthenticatedRequest } from '../auth.js';
import { createRateLimiter } from '../middleware/security.js';
import { findUserById, createProductEvents } from '../db/index.js';
import { validateBody, eventsBatchSchema } from '../utils/validation.js';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';

/**
 * Rate limit for event batch ingest.
 * source: working default — tighter than general apiRateLimiter because batches amplify write volume.
 */
export const eventsBatchRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  scope: 'compound',
  bucket: 'events-batch',
  messageFa: 'تعداد ارسال رویداد بیش از حد مجاز است. کمی صبر کن و دوباره تلاش کن.',
});

export function registerEventsRoutes(app: Express): void {
  app.post(
    '/api/events/batch',
    authMiddleware,
    eventsBatchRateLimiter,
    validateBody(eventsBatchSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const flags = resolveFeatureFlags(process.env);
        if (!flags.analyticsEvents) {
          return res.status(403).json({
            code: 'FEATURE_DISABLED',
            messageFa: 'رویدادهای محصولی در این محیط غیرفعال است.',
            message: 'Analytics events feature flag is off.',
          });
        }

        const userId = req.user!.userId;
        const user = await findUserById(userId);
        if (!user) {
          return res.status(404).json({
            code: 'NOT_FOUND',
            messageFa: 'کاربر یافت نشد.',
          });
        }

        if (user.analyticsOptOut) {
          return res.status(204).send();
        }

        const { events } = req.body as {
          events: Array<{
            name: string;
            props: Record<string, boolean | number | string>;
            clientTs: string | number;
            sessionId?: string | null;
            appVersion?: string | null;
          }>;
        };

        const created = await createProductEvents(
          events.map((event) => ({
            userId,
            name: event.name,
            props: event.props || {},
            clientTs: event.clientTs,
            sessionId: event.sessionId ?? null,
            appVersion: event.appVersion ?? null,
          }))
        );

        return res.status(201).json({
          accepted: created.length,
        });
      } catch (error) {
        next(error);
      }
    }
  );
}
