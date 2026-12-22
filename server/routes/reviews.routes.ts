import type { Express, Response, NextFunction } from 'express';
import { authMiddleware, AuthenticatedRequest } from '../auth.js';
import { createReview, getUserReviews, getReviewById, getGoalById, getCycleById } from '../db/index.js';
import { validateBody, createReviewSchema } from '../utils/validation.js';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';
import { rejectStaleDatasetGeneration } from '../utils/datasetGeneration.js';

function reviewsAccessAllowed(scope?: string): { ok: boolean; messageFa: string } {
  const flags = resolveFeatureFlags(process.env);
  if (scope === 'goal_end') {
    if (!flags.goals) {
      return { ok: false, messageFa: 'اهداف در این محیط غیرفعال است.' };
    }
    return { ok: true, messageFa: '' };
  }
  // weekly (and unspecified list) gated by weeklyReview; cycle_end uses same surface for now
  if (!flags.weeklyReview && scope !== 'cycle_end') {
    return { ok: false, messageFa: 'مرور هفتگی در این محیط غیرفعال است.' };
  }
  if (scope === 'cycle_end' && !flags.weeklyReview) {
    // cycle_end review API still behind weeklyReview flag until a dedicated flag exists
    return { ok: false, messageFa: 'مرور در این محیط غیرفعال است.' };
  }
  if (!flags.weeklyReview && !scope) {
    // GET list: allow if either weeklyReview or goals is on
    if (flags.goals) return { ok: true, messageFa: '' };
    return { ok: false, messageFa: 'مرور در این محیط غیرفعال است.' };
  }
  return { ok: true, messageFa: '' };
}

export function registerReviewsRoutes(app: Express): void {
  app.get(
    '/api/reviews',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const flags = resolveFeatureFlags(process.env);
        if (!flags.weeklyReview && !flags.goals) {
          return res.status(403).json({
            code: 'FEATURE_DISABLED',
            messageFa: 'مرور در این محیط غیرفعال است.',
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
        if (!flags.weeklyReview && !flags.goals) {
          return res.status(403).json({
            code: 'FEATURE_DISABLED',
            messageFa: 'مرور در این محیط غیرفعال است.',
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
        if (await rejectStaleDatasetGeneration(req, res)) return;
        const access = reviewsAccessAllowed(req.body.scope);
        if (!access.ok) {
          return res.status(403).json({
            code: 'FEATURE_DISABLED',
            messageFa: access.messageFa,
          });
        }
        if (req.body.goalId) {
          const goal = await getGoalById(req.user!.userId, req.body.goalId);
          if (!goal) {
            return res.status(404).json({
              code: 'NOT_FOUND',
              messageFa: 'هدف برای مرور یافت نشد.',
            });
          }
        }
        // A review may only point at the caller's own season (Review.cycleId has no foreign key).
        if (req.body.cycleId && !(await getCycleById(req.user!.userId, req.body.cycleId))) {
          return res.status(404).json({
            code: 'NOT_FOUND',
            messageFa: 'فصل این مرور یافت نشد.',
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
