import type { Express, Response, NextFunction } from 'express';
import { authMiddleware, AuthenticatedRequest } from '../auth.js';
import {
  getUserGoals,
  getGoalById,
  createGoal,
  updateGoal,
  getGoalHabits,
  getGoalHabitById,
  createGoalHabit,
  updateGoalHabit,
  getUserGoalCheckins,
  upsertGoalCheckin,
  deleteGoalCheckin,
  getUserGoalHabits,
  getUserGoalHabitLinks,
  linkGoalHabit,
  unlinkGoalHabit,
  getUserGoalPillarLinks,
  linkGoalPillar,
  unlinkGoalPillar,
  ConcurrencyConflictError,
  PreconditionRequiredError,
} from '../db/index.js';
import {
  validateBody,
  createGoalSchema,
  updateGoalSchema,
  createGoalHabitSchema,
  updateGoalHabitSchema,
  upsertGoalCheckinSchema,
  deleteGoalCheckinSchema,
  linkGoalHabitSchema,
  unlinkGoalHabitSchema,
  linkGoalPillarSchema,
  unlinkGoalPillarSchema,
} from '../utils/validation.js';
import { resolveFeatureFlags } from '../../shared/config/featureFlags.js';
import { rejectStaleDatasetGeneration } from '../utils/datasetGeneration.js';
import { admitGoalCreate } from '../offer/passGate.js';

function requireGoalsFlag(res: Response): boolean {
  const flags = resolveFeatureFlags(process.env);
  if (!flags.goals) {
    res.status(403).json({
      code: 'FEATURE_DISABLED',
      messageFa: 'اهداف در این محیط غیرفعال است.',
    });
    return false;
  }
  return true;
}

function requireHabitBankFlag(res: Response, usesBank: boolean): boolean {
  if (!usesBank) return true;
  const flags = resolveFeatureFlags(process.env);
  if (!flags.habitBank) {
    res.status(403).json({
      code: 'FEATURE_DISABLED',
      messageFa: 'بانک عادت در این محیط غیرفعال است.',
    });
    return false;
  }
  return true;
}

function requireHierarchyFlag(res: Response, parentId: string | null | undefined): boolean {
  if (!parentId) return true;
  const flags = resolveFeatureFlags(process.env);
  if (!flags.goalHierarchy) {
    res.status(403).json({
      code: 'FEATURE_DISABLED',
      messageFa: 'سلسله‌مراتب اهداف در این محیط غیرفعال است.',
    });
    return false;
  }
  return true;
}

function sendGoalError(res: Response, error: any, next: NextFunction) {
  // RepoError subclasses expose the same `.code` values routes already map.
  if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
    return res.status(409).json({
      code: 'CONFLICT',
      messageFa: 'نسخهٔ رکورد تغییر کرده است.',
      entityType: error.entityType,
      entityId: error.entityId,
      currentRevision: error.currentRevision,
      expectedRevision: error.expectedRevision,
    });
  }
  if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
    return res.status(428).json({
      code: 'PRECONDITION_REQUIRED',
      messageFa: 'ارسال expectedRevision الزامی است.',
      entityType: error.entityType,
      entityId: error.entityId,
    });
  }
  if (error?.code === 'GOAL_PLACEMENT_INVALID') {
    return res.status(400).json({
      code: 'GOAL_PLACEMENT_INVALID',
      messageFa: error.message || 'قرارگیری هدف نامعتبر است.',
      issues: error.issues || [],
    });
  }
  if (error?.code === 'LIMIT_EXCEEDED') {
    return res.status(403).json({
      code: 'LIMIT_EXCEEDED',
      messageFa: error.messageFa || error.message,
      key: error.key,
      limit: error.limit,
      count: error.count,
    });
  }
  if (error?.code === 'GOAL_ID_COLLISION') {
    return res.status(409).json({
      code: 'GOAL_ID_COLLISION',
      messageFa: 'شناسهٔ هدف با کاربر دیگری تداخل دارد.',
    });
  }
  if (error?.code === 'HARD_DELETE_FORBIDDEN') {
    return res.status(400).json({
      code: 'HARD_DELETE_FORBIDDEN',
      messageFa: 'حذف قطعی هدف از API مجاز نیست؛ فقط بایگانی.',
    });
  }
  if (error?.code === 'NOT_FOUND') {
    return res.status(404).json({
      code: 'NOT_FOUND',
      messageFa: error.message || 'یافت نشد.',
    });
  }
  if (error?.code === 'BANK_ITEM_NOT_FOUND' || error?.code === 'VALIDATION_ERROR') {
    return res.status(400).json({
      code: error.code,
      messageFa: error.message || 'ورودی نامعتبر است.',
    });
  }
  return next(error);
}

export function registerGoalsRoutes(app: Express): void {
  app.get(
    '/api/goals',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        const goals = await getUserGoals(req.user!.userId);
        return res.json(goals);
      } catch (error) {
        next(error);
      }
    }
  );

  app.get(
    '/api/goals/:id',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        const goal = await getGoalById(req.user!.userId, req.params.id);
        if (!goal) {
          return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'هدف یافت نشد.' });
        }
        return res.json(goal);
      } catch (error) {
        next(error);
      }
    }
  );

  app.post(
    '/api/goals',
    authMiddleware,
    validateBody(createGoalSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        if (!requireHierarchyFlag(res, req.body.parentId)) return;
        if (await rejectStaleDatasetGeneration(req, res)) return;
        // ADR-040: the one goal gate (free through the first season, else a Cycle Pass → 402).
        // A replay of a goal that already exists is not a new goal: it skips the gate.
        const replayId =
          req.body.id || (req.body.clientOperationId ? `goal_${req.user!.userId}_${req.body.clientOperationId}` : null);
        const replayed = replayId ? await getGoalById(req.user!.userId, replayId) : null;
        if (!replayed && !(await admitGoalCreate(req.user!.userId, res))) return;
        const created = await createGoal(req.user!.userId, req.body);
        return res.status(201).json(created);
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  app.patch(
    '/api/goals/:id',
    authMiddleware,
    validateBody(updateGoalSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        if (!requireHierarchyFlag(res, req.body.parentId)) return;
        const updated = await updateGoal(req.user!.userId, req.params.id, req.body);
        return res.json(updated);
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  // Explicit archive endpoint (D7). No DELETE route for goals.
  app.post(
    '/api/goals/:id/archive',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        const expectedRevision = Number(
          req.body?.expectedRevision ?? req.body?.revision ?? req.query.expectedRevision
        );
        if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
          return res.status(428).json({
            code: 'PRECONDITION_REQUIRED',
            messageFa: 'ارسال expectedRevision الزامی است.',
          });
        }
        const updated = await updateGoal(req.user!.userId, req.params.id, {
          status: 'archived',
          expectedRevision,
          clientOperationId: req.body?.clientOperationId,
        });
        return res.json(updated);
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  app.get(
    '/api/goals/:id/habits',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        const goal = await getGoalById(req.user!.userId, req.params.id);
        if (!goal) {
          return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'هدف یافت نشد.' });
        }
        const habits = await getGoalHabits(req.user!.userId, req.params.id);
        return res.json(habits);
      } catch (error) {
        next(error);
      }
    }
  );

  app.post(
    '/api/goals/:id/habits',
    authMiddleware,
    validateBody(createGoalHabitSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        if (!requireHabitBankFlag(res, Boolean(req.body.bankItemId))) return;
        if (await rejectStaleDatasetGeneration(req, res)) return;
        const created = await createGoalHabit(req.user!.userId, req.params.id, req.body);
        return res.status(201).json(created);
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  app.patch(
    '/api/goals/:goalId/habits/:habitId',
    authMiddleware,
    validateBody(updateGoalHabitSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        const habit = await getGoalHabitById(req.user!.userId, req.params.habitId);
        const links = habit ? await getUserGoalHabitLinks(req.user!.userId) : [];
        const belongs =
          !!habit &&
          (habit.goalId === req.params.goalId ||
            links.some((l) => l.goalId === req.params.goalId && l.goalHabitId === habit.id));
        if (!habit || !belongs) {
          return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'عادت هدف یافت نشد.' });
        }
        const updated = await updateGoalHabit(req.user!.userId, req.params.habitId, req.body);
        return res.json(updated);
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  // ---- M2 / ADR-024: independent habits + links (every query scoped by req.user) ----

  app.get(
    '/api/goal-habits',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        return res.json(await getUserGoalHabits(req.user!.userId));
      } catch (error) {
        next(error);
      }
    }
  );

  app.patch(
    '/api/goal-habits/:habitId',
    authMiddleware,
    validateBody(updateGoalHabitSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        const updated = await updateGoalHabit(req.user!.userId, req.params.habitId, req.body);
        return res.json(updated);
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  app.get(
    '/api/goal-habit-links',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        return res.json(await getUserGoalHabitLinks(req.user!.userId));
      } catch (error) {
        next(error);
      }
    }
  );

  app.put(
    '/api/goal-habit-links',
    authMiddleware,
    validateBody(linkGoalHabitSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        if (await rejectStaleDatasetGeneration(req, res)) return;
        return res.json(await linkGoalHabit(req.user!.userId, req.body));
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  app.post(
    '/api/goal-habit-links/unlink',
    authMiddleware,
    validateBody(unlinkGoalHabitSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        return res.json(await unlinkGoalHabit(req.user!.userId, req.body));
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  app.get(
    '/api/goal-pillar-links',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        return res.json(await getUserGoalPillarLinks(req.user!.userId));
      } catch (error) {
        next(error);
      }
    }
  );

  app.put(
    '/api/goal-pillar-links',
    authMiddleware,
    validateBody(linkGoalPillarSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        if (await rejectStaleDatasetGeneration(req, res)) return;
        return res.json(await linkGoalPillar(req.user!.userId, req.body));
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  app.post(
    '/api/goal-pillar-links/unlink',
    authMiddleware,
    validateBody(unlinkGoalPillarSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        return res.json(await unlinkGoalPillar(req.user!.userId, req.body));
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  app.get(
    '/api/goal-checkins',
    authMiddleware,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        const checkins = await getUserGoalCheckins(req.user!.userId, {
          goalHabitId: typeof req.query.goalHabitId === 'string' ? req.query.goalHabitId : undefined,
          date: typeof req.query.date === 'string' ? req.query.date : undefined,
          from: typeof req.query.from === 'string' ? req.query.from : undefined,
          to: typeof req.query.to === 'string' ? req.query.to : undefined,
        });
        return res.json(checkins);
      } catch (error) {
        next(error);
      }
    }
  );

  app.post(
    '/api/goal-checkins',
    authMiddleware,
    validateBody(upsertGoalCheckinSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        if (await rejectStaleDatasetGeneration(req, res)) return;
        const row = await upsertGoalCheckin(req.user!.userId, req.body);
        return res.status(201).json(row);
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  app.put(
    '/api/goal-checkins',
    authMiddleware,
    validateBody(upsertGoalCheckinSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        if (await rejectStaleDatasetGeneration(req, res)) return;
        const row = await upsertGoalCheckin(req.user!.userId, req.body);
        return res.json(row);
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );

  /**
   * S5: revision-checked undo → unlogged (delete GoalCheckin).
   * Missing row returns 404; offline replay treats 404 as success (idempotent).
   */
  app.delete(
    '/api/goal-checkins',
    authMiddleware,
    validateBody(deleteGoalCheckinSchema),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        if (!requireGoalsFlag(res)) return;
        const result = await deleteGoalCheckin(req.user!.userId, req.body);
        if (result.missing) {
          return res.status(404).json({
            code: 'NOT_FOUND',
            messageFa: 'چک‌این هدف یافت نشد.',
            deleted: false,
            missing: true,
          });
        }
        return res.json({
          deleted: true,
          missing: false,
          id: result.id,
          revision: result.revision,
        });
      } catch (error) {
        return sendGoalError(res, error, next);
      }
    }
  );
}
