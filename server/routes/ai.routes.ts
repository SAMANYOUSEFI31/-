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
 * Deterministic Sensei/AI stubs (no external model calls).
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

  // Deterministic Sensei Coach
  app.post('/api/ai/coach', authMiddleware, (req, res, next) => {
    try {
      const { disciplinePercentage } = req.body;
      const pct = typeof disciplinePercentage === 'number' ? disciplinePercentage : 75;
      let coachVerdict = '';

      if (pct >= 80) {
        coachVerdict = 'دلاور، شاخص انضباط نشان‌دهنده شکل‌گیری دیسیپلین پولادین است.';
      } else if (pct >= 60) {
        coachVerdict = 'عملکرد شما در وضعیت انضباط پایدار ارزیابی می‌شود.';
      } else {
        coachVerdict = 'هشدار دیوان بوشیدو: اختلال در ساختار تعهدات مشاهده می‌شود.';
      }

      res.json({
        coachVerdict,
        keyAdvice: 'روی ساعت طلایی شروع روز تمرکز کن.',
        strategicWarning: 'روزهای ناقص مرورنشده را کوتاه ببین؛ فشار لازم نیست.',
        bushidoQuote: 'راه سامورایی در پایبندی بی‌چون‌وچرا به عهد خویش است.'
      });
    } catch (error) {
      next(error);
    }
  });

  // Court Verdict
  app.post('/api/ai/verdict', authMiddleware, (req, res, next) => {
    try {
      const { disciplinePercentage, cycleTitle } = req.body;
      const pct = typeof disciplinePercentage === 'number' ? disciplinePercentage : 70;
      
      let grade = 'B';
      let verdict = '';
      
      if (pct >= 85) grade = 'A+';
      else if (pct >= 70) grade = 'A';
      else if (pct >= 50) grade = 'B';
      else grade = 'C';

      verdict = `دیوان عالی بوشیدو چرخه «${cycleTitle || 'نبرد'}» را با شاخص ${pct}٪ در رتبه ${grade} تایید می‌کند.`;

      res.json({
        verdict,
        grade,
        senseiNotes: 'ساختار روزانه تثبیت شده است.',
        strengths: ['پایداری در شروع روز', 'بازیابی موثر'],
        weaknesses: ['نوسان مقطعی'],
        tacticalPlanForNextCycle: 'تثبیت روزهای استاندارد.'
      });
    } catch (error) {
      next(error);
    }
  });

}
