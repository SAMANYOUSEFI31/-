import express from 'express';
import {
  authMiddleware,
  AuthenticatedRequest
} from '../auth.js';
import {
  validateBody,
  autopsySchema
} from '../utils/validation.js';

/**
 * Deterministic autopsy stub (no external model calls).
 * Extension seam: cycle-journey can observe autopsy/coach outcomes without changing payloads.
 */
export function registerAiRoutes(app: express.Express): void {
  /* =========================================================================
   * DETERMINISTIC REASONING ENGINE
   * ========================================================================= */

  app.post('/api/ai/autopsy', authMiddleware, validateBody(autopsySchema), (req: AuthenticatedRequest, res, next) => {
    try {
      const { missedHabits, failureReason, failureTime, userNotes } = req.body;
      
      if (failureReason === 'دلایل شخصی') {
        return res.json({
          analysis: 'شرایط بیرونی یا رویداد غیرمنتظره مسیر روز را قطع کرده است.',
          psychologicalTrap: 'تله سرزنش بیهوده',
          countermeasure: 'قانون مقابله: بازگشت پرقدرت به ریتم اصلی از فردا صبح.',
          tacticalActionTomorrow: 'اجرای بدون درنگ اولین فونداسیون روز در ثانیه اول بیداری.'
        });
      }

      let trap = 'تله توهم کنترل زمان';
      let analysis = 'عدم مرزبندی مشخص میان ساعات تمرکز باعث فرسایش اراده شده است.';
      let countermeasure = 'قانون مقابله: مسدودسازی کلیه عوامل حواس‌پرتی.';
      let tacticalActionTomorrow = 'تعیین دقیق سنگین‌ترین وظیفه فردا روی کاغذ.';

      if (failureTime === 'اول روز') {
        trap = 'تله اینرسی صبحگاهی';
        countermeasure = 'قانون ۳۰ دقیقه اول: ورود مستقیم به روتین فونداسیون.';
      } else if (failureTime === 'وسط روز') {
        trap = 'تله افت دوپامین پس از ظهر';
        countermeasure = 'قانون بلوک عمیق ۹۰ دقیقه‌ای.';
      } else if (failureTime === 'آخر روز') {
        trap = 'تله تخلیه مخزن اراده';
        countermeasure = 'قانون خط قرمز ساعت ۲۱: هیچ عادتی نباید پس از ۹ شب بماند.';
      }

      if (missedHabits && missedHabits.length > 0) {
        analysis += ` عدم اجرای «${missedHabits.join('، ')}» مستقیماً ساختار روز را تضعیف کرده است.`;
      }

      res.json({ analysis, psychologicalTrap: trap, countermeasure, tacticalActionTomorrow });
    } catch (error) {
      next(error);
    }
  });

  // /api/ai/coach and /api/ai/verdict were removed (2026-12-13): no client called them, and their
  // copy invented grades and «دیوان» verdicts (ADR-023 §5, ADR-025). Only the autopsy seam remains.
}
