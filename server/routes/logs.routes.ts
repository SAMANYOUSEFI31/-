import express from 'express';
import {
  getUserDailyLogs,
  getDailyLogById,
  upsertDailyLog,
  updateDailyLog,
  deleteDailyLog,
  ConcurrencyConflictError,
  PreconditionRequiredError
} from '../db/index.js';
import {
  authMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import {
  validateBody,
  upsertDailyLogSchema,
  updateDailyLogSchema
} from '../utils/validation.js';
import { parseExpectedRevision } from './revision.js';
import { deviceLoggedOnDay, earliestLoggableDate, LATE_LOG_WINDOW_CLOSED, LATE_LOG_WINDOW_MESSAGE_FA } from '../utils/logDateWindow.js';
import { rejectStaleDatasetGeneration } from '../utils/datasetGeneration.js';

/**
 * Daily-log write-ahead routes (/api/logs and /api/daily-logs aliases).
 * Extension seam (cycle-journey): track daily_* / incomplete_* events after successful mutations.
 */
export function registerLogsRoutes(app: express.Express): void {
  /* =========================================================================
   * DAILY LOGS ENDPOINTS
   * ========================================================================= */
  
  const handleUpsertDailyLog = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    try {
      const userId = req.user!.userId;
      if (await rejectStaleDatasetGeneration(req, res)) return;
      const expectedRevision = parseExpectedRevision(req);
      const { clientLogicalToday, ...data } = req.body;
      const log = await upsertDailyLog(userId, data, expectedRevision, {
        lateWindowStart: earliestLoggableDate(Date.now(), clientLogicalToday),
        loggedOnDay: deviceLoggedOnDay(clientLogicalToday),
      });
      res.json({ log, success: true });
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
          messageFa: error.messageFa || error.message || 'این گزارش روزانه در دستگاه دیگری به‌روزرسانی شده است.',
          entityType: error.entityType,
          entityId: error.entityId,
          currentRevision: error.currentRevision,
          expectedRevision: error.expectedRevision
        });
      }
      if (error?.code === LATE_LOG_WINDOW_CLOSED) {
        return res.status(400).json({ code: LATE_LOG_WINDOW_CLOSED, messageFa: LATE_LOG_WINDOW_MESSAGE_FA });
      }
      if (error?.code === 'LOG_BEFORE_CYCLE_START') {
        return res.status(400).json({
          code: 'LOG_BEFORE_CYCLE_START',
          messageFa: 'این روز پیش از شروع فصل است؛ پایه‌های خانه از روز شروع فصل ثبت می‌شوند.'
        });
      }
      if (error?.code === 'CYCLE_NOT_FOUND' || error?.message?.includes('Cycle not found')) {
        return res.status(404).json({
          code: 'CYCLE_NOT_FOUND',
          messageFa: 'فصل مشخص شده یافت نشد یا متعلق به کاربر دیگری است.'
        });
      }
      next(error);
    }
  };
  
  const handleGetDailyLogs = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    try {
      const userId = req.user!.userId;
      const cycleId = typeof req.query.cycleId === 'string' ? req.query.cycleId.slice(0, 100) : undefined;
      const logs = await getUserDailyLogs(userId, cycleId);
      res.json({ logs, success: true });
    } catch (error) {
      next(error);
    }
  };
  
  const handleGetSingleDailyLog = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    try {
      const userId = req.user!.userId;
      const logId = req.params.id;
      const log = await getDailyLogById(userId, logId);
      if (!log) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'گزارش روزانه یافت نشد.' });
      }
      res.json({ log, success: true });
    } catch (error) {
      next(error);
    }
  };
  
  const handleUpdateDailyLog = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    try {
      const userId = req.user!.userId;
      const logId = req.params.id;
      const expectedRevision = parseExpectedRevision(req);
      const { clientLogicalToday, ...data } = req.body;
      const updated = await updateDailyLog(userId, logId, data, expectedRevision, {
        lateWindowStart: earliestLoggableDate(Date.now(), clientLogicalToday),
      });
      if (!updated) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'گزارش روزانه مورد نظر یافت نشد.' });
      }
      res.json({ log: updated, success: true });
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
          messageFa: 'این گزارش روزانه در دستگاه دیگری به‌روزرسانی شده است.',
          entityType: error.entityType,
          entityId: error.entityId,
          currentRevision: error.currentRevision,
          expectedRevision: error.expectedRevision
        });
      }
      if (error?.code === LATE_LOG_WINDOW_CLOSED) {
        return res.status(400).json({ code: LATE_LOG_WINDOW_CLOSED, messageFa: LATE_LOG_WINDOW_MESSAGE_FA });
      }
      if (error?.code === 'LOG_BEFORE_CYCLE_START') {
        return res.status(400).json({
          code: 'LOG_BEFORE_CYCLE_START',
          messageFa: 'این روز پیش از شروع فصل است؛ پایه‌های خانه از روز شروع فصل ثبت می‌شوند.'
        });
      }
      if (error?.code === 'CYCLE_NOT_FOUND' || error?.message?.includes('Cycle not found')) {
        return res.status(404).json({
          code: 'CYCLE_NOT_FOUND',
          messageFa: 'فصل مشخص شده یافت نشد یا متعلق به کاربر دیگری است.'
        });
      }
      next(error);
    }
  };
  
  const handleDeleteDailyLog = async (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
    try {
      const userId = req.user!.userId;
      const logId = req.params.id;
      const expectedRevision = parseExpectedRevision(req);
      const success = await deleteDailyLog(userId, logId, expectedRevision, {
        lateWindowStart: earliestLoggableDate(Date.now(), req.body?.clientLogicalToday),
      });
      if (!success) {
        return res.status(404).json({ code: 'NOT_FOUND', messageFa: 'گزارش روزانه برای حذف یافت نشد.' });
      }
      res.json({ success: true, messageFa: 'گزارش روزانه با موفقیت حذف شد.' });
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
          messageFa: 'این گزارش روزانه در دستگاه دیگری تغییر یافته است.',
          entityType: error.entityType,
          entityId: error.entityId,
          currentRevision: error.currentRevision,
          expectedRevision: error.expectedRevision
        });
      }
      if (error?.code === LATE_LOG_WINDOW_CLOSED) {
        return res.status(400).json({ code: LATE_LOG_WINDOW_CLOSED, messageFa: LATE_LOG_WINDOW_MESSAGE_FA });
      }
      next(error);
    }
  };
  
  app.get('/api/logs', authMiddleware, handleGetDailyLogs);
  app.get('/api/logs/:id', authMiddleware, handleGetSingleDailyLog);
  app.post('/api/logs', authMiddleware, validateBody(upsertDailyLogSchema), handleUpsertDailyLog);
  app.post('/api/logs/upsert', authMiddleware, validateBody(upsertDailyLogSchema), handleUpsertDailyLog);
  app.put('/api/logs/:id', authMiddleware, validateBody(updateDailyLogSchema), handleUpdateDailyLog);
  app.delete('/api/logs/:id', authMiddleware, handleDeleteDailyLog);
  
  app.get('/api/daily-logs', authMiddleware, handleGetDailyLogs);
  app.get('/api/daily-logs/:id', authMiddleware, handleGetSingleDailyLog);
  app.post('/api/daily-logs', authMiddleware, validateBody(upsertDailyLogSchema), handleUpsertDailyLog);
  app.put('/api/daily-logs/:id', authMiddleware, validateBody(updateDailyLogSchema), handleUpdateDailyLog);
  app.delete('/api/daily-logs/:id', authMiddleware, handleDeleteDailyLog);
}
