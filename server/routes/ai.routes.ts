import express from 'express';
import {
  authMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import {
  validateBody,
  autopsySchema
} from '../utils/validation.js';
import { getDeterministicAutopsy } from '../../src/engine/deterministicSensei.js';

/**
 * Deterministic autopsy (no external model calls). The client computes the same result locally
 * and, since 2026-12-15, no longer calls this route. It stays only as a thin compatibility seam
 * for older cached clients and delegates to the single rule set (getDeterministicAutopsy —
 * One Base): no second copy of the autopsy text lives on the server.
 */
export function registerAiRoutes(app: express.Express): void {
  app.post('/api/ai/autopsy', authMiddleware, validateBody(autopsySchema), (req: AuthenticatedRequest, res, next) => {
    try {
      const { date, missedHabits, failureReason, failureTime, userNotes, cycleTheme } = req.body;
      res.json(
        getDeterministicAutopsy({
          date: date ?? '',
          missedHabits: Array.isArray(missedHabits) ? missedHabits : [],
          failureReason: failureReason ?? '',
          failureTime: failureTime ?? '',
          userNotes,
          cycleTheme,
        })
      );
    } catch (error) {
      next(error);
    }
  });

  // /api/ai/coach and /api/ai/verdict were removed (2026-12-13): no client called them, and their
  // copy invented grades and «دیوان» verdicts (ADR-023 §5, ADR-025). Only the autopsy seam remains.
}
