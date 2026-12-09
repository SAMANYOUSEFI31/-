import type { Express, Response, NextFunction } from 'express';
import { authMiddleware, AuthenticatedRequest } from '../auth.js';
import { createReview, getUserReviews, getReviewById } from '../db/index.js';
import { validateBody, createReviewSchema } from '../utils/validation.js';
import { resolveFeatureFlags } from '../../src/config/featureFlags.js';

export function registerReviewsRoutes(app: Express): void {
  app.get(
    '/api/reviews',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const flags = resolveFeatureFlags(process.env);
        if (!flags.weeklyReview) {
          return res.status(403).json({
            code: 'FEATURE_DISABLED',
            messageFa: 'مرور هفتگی در این محیط غیرفعال است.',
          });
        }
        const reviews = await getUserReviews(req.user!.userId);
        return res.json(reviews);
      } catch (error) {
        next(error);
      }
    }
  );

  app.get(
    '/api/reviews/:id',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const flags = resolveFeatureFlags(process.env);
        if (!flags.weeklyReview) {
          return res.status(403).json({
            code: 'FEATURE_DISABLED',
            messageFa: 'مرور هفتگی در این محیط غیرفعال است.',
          });
        }
        const review = await getReviewById(req.user!.userId, req.params.id);
        if (!review) {
          return res.status(404).json({
            code: 'NOT_FOUND',
            messageFa: 'مرور یافت نشد.',
          });
        }
        return res.json(review);
      } catch (error) {
        next(error);
      }
    }
  );

  app.post(
    '/api/reviews',
    authMiddleware,
    validateBody(createReviewSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const flags = resolveFeatureFlags(process.env);
        if (!flags.weeklyReview) {
          return res.status(403).json({
            code: 'FEATURE_DISABLED',
            messageFa: 'مرور هفتگی در این محیط غیرفعال است.',
          });
        }
        const created = await createReview(req.user!.userId, req.body);
        return res.status(201).json(created);
      } catch (error: any) {
        if (error?.code === 'REVIEW_ID_COLLISION') {
          return res.status(409).json({
            code: 'REVIEW_ID_COLLISION',
            messageFa: 'شناسهٔ مرور با کاربر دیگری تداخل دارد.',
          });
        }
        next(error);
      }
    }
  );
}
