import express from 'express';
import {
  getUserCycles,
  getCycleById,
  updateCycle,
  archiveCycle,
  restoreCycle,
  deleteCycle,
  ConcurrencyConflictError,
  PreconditionRequiredError
} from '../db/index.js';
import {
  authMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import {
  validateBody,
  continueCycleSchema,
  createCycleSchema,
  updateCycleSchema
} from '../utils/validation.js';
import { parseExpectedRevision } from './revision.js';
import { isRepoError } from '../db/errors.js';
import { rejectStaleDatasetGeneration } from '../utils/datasetGeneration.js';
import { UNKNOWN_DEVICE_DAY } from '../utils/logDateWindow.js';
import { continueGatedSeason, startGatedSeason } from '../offer/passGate.js';

/**
 * Cycle CRUD routes.
 * Extension seam (cycle-journey): emit product events (cycle_created / cycle_archived / …)
 * at successful handler exits without changing response payloads.
 */
export function registerCyclesRoutes(app: express.Express): void {
  /* =========================================================================
   * CYCLES ENDPOINTS
   * ========================================================================= */
  
  app.get('/api/cycles', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const cycles = await getUserCycles(userId);
      res.json({ cycles });
    } catch (error) {
      next(error);
    }
  });
  
  app.get('/api/cycles/:id', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const cycleId = req.params.id;
      const cycle = await getCycleById(userId, cycleId);
      if (!cycle) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'فصل مورد نظر یافت نشد.' });
      }
      res.json({ cycle });
    } catch (error) {
      next(error);
    }
  });
  
  app.post('/api/cycles', authMiddleware, validateBody(createCycleSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      if (await rejectStaleDatasetGeneration(req, res)) return;
      const targetId = req.body.id || (req.body.clientOperationId ? `cyc_${userId}_${req.body.clientOperationId}` : undefined);
      if (targetId) {
        const existing = await getCycleById(userId, targetId);
        if (existing) {
          return res.status(200).json({ cycle: existing, deduplicated: true });
        }
      }
      // ADR-047: the season gate (free month, else pass months → 402 PASS_REQUIRED). The server
      // writes the open range. Start floor and ceiling are judged also when the day is left out.
      const newCycle = await startGatedSeason(
        userId,
        { ...req.body, clientLogicalToday: req.body.clientLogicalToday ?? UNKNOWN_DEVICE_DAY },
        res
      );
      if (newCycle) res.json({ cycle: newCycle });
    } catch (error: any) {
      if (error?.code === 'CYCLE_ID_COLLISION') {
        return res.status(409).json({
          code: 'CYCLE_ID_COLLISION',
          messageFa: 'شناسه فصل قبلاً توسط کاربر دیگری ثبت شده است.'
        });
      }
      // CYCLE_OVERLAP / VALIDATION_ERROR → 400 (offline replay quarantines it, never retries).
      if (isRepoError(error) && (error.code === 'CYCLE_OVERLAP' || error.code === 'VALIDATION_ERROR')) {
        return res.status(400).json({ code: error.code, messageFa: error.message });
      }
      next(error);
    }
  });
  
  /** Open the season's next month(s) from the pass (ADR-047 §1); a repeat of one tap spends nothing. */
  app.post('/api/cycles/:id/continue', authMiddleware, validateBody(continueCycleSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await continueGatedSeason(req.user!.userId, req.params.id, req.body.knownEndDate, res);
      if (result) res.json(result);
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/cycles/:id', authMiddleware, validateBody(updateCycleSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const cycleId = req.params.id;
      const expectedRevision = parseExpectedRevision(req);
      const updated = await updateCycle(userId, cycleId, req.body, expectedRevision);
  
      if (!updated) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'فصل مورد نظر یافت نشد.' });
      }
      res.json({ cycle: updated });
    } catch (error: any) {
      // CYCLE_OVERLAP (unarchive / longer range, ADR-026 §3) and VALIDATION_ERROR → 400.
      if (isRepoError(error) && (error.code === 'CYCLE_OVERLAP' || error.code === 'VALIDATION_ERROR')) {
        return res.status(400).json({ code: error.code, messageFa: error.message });
      }
      if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
        return res.status(428).json({
          code: 'PRECONDITION_REQUIRED',
          messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
          entityType: error.entityType,
          entityId: error.entityId
        });
      }
      if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
        return res.status(409).json({
          code: 'CONFLICT',
          messageFa: 'این فصل در دستگاه دیگری به‌روزرسانی شده است.',
          entityType: error.entityType,
          entityId: error.entityId,
          currentRevision: error.currentRevision,
          expectedRevision: error.expectedRevision
        });
      }
      next(error);
    }
  });
  
  app.put('/api/cycles/:id/archive', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const cycleId = req.params.id;
      const expectedRevision = parseExpectedRevision(req);
      const updated = await archiveCycle(userId, cycleId, expectedRevision);
      if (!updated) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'فصل مورد نظر یافت نشد.' });
      }
      res.json({ cycle: updated, success: true });
    } catch (error: any) {
      if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
        return res.status(428).json({
          code: 'PRECONDITION_REQUIRED',
          messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
          entityType: error.entityType,
          entityId: error.entityId
        });
      }
      if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
        return res.status(409).json({
          code: 'CONFLICT',
          messageFa: 'این فصل در دستگاه دیگری به‌روزرسانی شده است.',
          entityType: error.entityType,
          entityId: error.entityId,
          currentRevision: error.currentRevision,
          expectedRevision: error.expectedRevision
        });
      }
      next(error);
    }
  });
  
  app.put('/api/cycles/:id/restore', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const cycleId = req.params.id;
      const expectedRevision = parseExpectedRevision(req);
      const updated = await restoreCycle(userId, cycleId, expectedRevision);
      if (!updated) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'فصل مورد نظر یافت نشد.' });
      }
      res.json({ cycle: updated, success: true });
    } catch (error: any) {
      // CYCLE_OVERLAP (unarchive / longer range, ADR-026 §3) and VALIDATION_ERROR → 400.
      if (isRepoError(error) && (error.code === 'CYCLE_OVERLAP' || error.code === 'VALIDATION_ERROR')) {
        return res.status(400).json({ code: error.code, messageFa: error.message });
      }
      if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
        return res.status(428).json({
          code: 'PRECONDITION_REQUIRED',
          messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
          entityType: error.entityType,
          entityId: error.entityId
        });
      }
      if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
        return res.status(409).json({
          code: 'CONFLICT',
          messageFa: 'این فصل در دستگاه دیگری به‌روزرسانی شده است.',
          entityType: error.entityType,
          entityId: error.entityId,
          currentRevision: error.currentRevision,
          expectedRevision: error.expectedRevision
        });
      }
      next(error);
    }
  });
  
  app.delete('/api/cycles/:id', authMiddleware, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.user!.userId;
      const cycleId = req.params.id;
      const expectedRevision = parseExpectedRevision(req);
      const success = await deleteCycle(userId, cycleId, expectedRevision);
  
      if (!success) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'فصل مورد نظر برای حذف یافت نشد.' });
      }
      res.json({ success: true, messageFa: 'فصل و گزارش‌های مرتبط حذف شدند.' });
    } catch (error: any) {
      if (error instanceof PreconditionRequiredError || error?.code === 'PRECONDITION_REQUIRED') {
        return res.status(428).json({
          code: 'PRECONDITION_REQUIRED',
          messageFa: error.messageFa || 'ارسال expectedRevision برای این عملیات الزامی است.',
          entityType: error.entityType,
          entityId: error.entityId
        });
      }
      if (error instanceof ConcurrencyConflictError || error?.code === 'CONFLICT') {
        return res.status(409).json({
          code: 'CONFLICT',
          messageFa: 'این فصل در دستگاه دیگری تغییر یافته است.',
          entityType: error.entityType,
          entityId: error.entityId,
          currentRevision: error.currentRevision,
          expectedRevision: error.expectedRevision
        });
      }
      next(error);
    }
  });
}
