import { RESET_DATA_CONFIRM_PHRASE } from '../../shared/config/resetData.js';
// Zod 4.6.7+ clears the high-severity advisory; keep Zod 3 APIs via the
// compatibility entry so Persian required_error / flatten contracts stay intact.
import { z, ZodSchema } from 'zod/v3';
import { Request, Response, NextFunction } from 'express';
import { toEnglishDigits } from '../config/security.js';
import { normalizePhoneNumber } from './phone';
import {
  isBeforeLateLogWindow,
  deviceLoggedOnDay,
  isFutureLogDate,
  FUTURE_LOG_DATE_MESSAGE_FA,
  LATE_LOG_WINDOW_MESSAGE_FA,
} from './logDateWindow';
import { daysBetween, isValidIanaTimeZone, MAX_NIGHT_OWL_CUTOFF_HOUR } from '../../shared/utils/dateUtils.js';
import { isAllowedCycleLengthDays } from '../../shared/config/cycleConfig.js';
import { GUIDE_NOTE_MAX_CHARS } from '../../shared/offer/guideProgram.js';
import { RETURN_MOVE_MAX_CHARS } from '../../shared/engine/returnMove.js';
import { ANALYTICS_CONFIG } from '../../shared/config/analyticsConfig.js';
import { reviewNoteCeiling } from '../../shared/config/reviewConfig.js';
import { toPersianDigits } from '../../shared/utils/numberUtils.js';

/**
 * تابع کمکی پاک‌سازی و تبدیل اعداد فارسی/عربی به انگلیسی
 */
const cleanDigits = (val: string) => toEnglishDigits(val ? val.trim() : '');

/**
 * اعتبارسنجی و نرمال‌سازی سخت‌گیرانه شماره موبایل ایران
 */
export const iranianPhoneSchema = z
  .string()
  .min(1, { message: 'ورود شماره موبایل الزامی است.' })
  .transform((val, ctx) => {
    const normalized = normalizePhoneNumber(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'فرمت شماره موبایل نامعتبر است. نمونه صحیح: ۰۹۱۲۳۴۵۶۷۸۹',
      });
      return z.NEVER;
    }
    return normalized;
  });

/**
 * True when YYYY-MM-DD is a real Gregorian calendar day (rejects 2026-02-31).
 */
export function isRealCalendarDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(5, 7));
  const day = Number(ymd.slice(8, 10));
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}

/**
 * Standard date string format validator (YYYY-MM-DD)
 * تبدیل خودکار اعداد فارسی در تاریخ و اعتبارسنجی فرمت و روز تقویمی واقعی
 */
export const dateStringSchema = z
  .string()
  .transform(cleanDigits)
  .pipe(
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, {
      message: 'فرمت تاریخ باید به صورت YYYY-MM-DD باشد.',
    })
  )
  .refine(isRealCalendarDate, {
    message: 'تاریخ واردشده در تقویم معتبر نیست.',
  });

/**
 * A day the user can log (DailyLog / GoalCheckin): valid format AND not a future day anywhere
 * (server/utils/logDateWindow.ts). Reading and deleting stay on plain dateStringSchema.
 */
const loggableDateSchema = dateStringSchema.refine((d) => !isFutureLogDate(d), {
  message: FUTURE_LOG_DATE_MESSAGE_FA,
});

const optionalIanaTimeZoneSchema = z
  .string()
  .max(80)
  .refine(isValidIanaTimeZone, { message: 'منطقهٔ زمانی باید شناسهٔ IANA معتبر باشد.' })
  .optional();

function rejectFutureDateInClientZone(
  data: { date?: string; timeZone?: string },
  ctx: z.RefinementCtx
): void {
  if (!data.date || !data.timeZone) return;
  if (isFutureLogDate(data.date, Date.now(), data.timeZone)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: FUTURE_LOG_DATE_MESSAGE_FA,
      path: ['date'],
    });
  }
}

/**
 * The device's logical today when the user made the write (ADR-038 late-log window). Lenient
 * on purpose: an unusable value is ignored and the server judges leniently
 * (logDateWindow.lateWindowLogicalToday), so a queued write is never rejected for its shape.
 */
const clientLogicalTodaySchema = z.string().max(32).optional();

/** Goal check-ins are pure day facts: none is written before the late-log window (ADR-038). */
function rejectClosedLateLogWindow(
  data: { date?: string; clientLogicalToday?: string },
  ctx: z.RefinementCtx
): void {
  if (!data.date) return;
  if (isBeforeLateLogWindow(data.date, Date.now(), data.clientLogicalToday)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: LATE_LOG_WINDOW_MESSAGE_FA,
      path: ['date'],
    });
  }
}

/** «مأموریت امروز» pick; any id string, resolved by the engine against that day's due habits. */
const focusGoalHabitIdSchema = z.string().min(1).max(120).nullable().optional();

/** «حرکت بازگشت» (ADR-042 §1). Absent = keep the stored value; null = clear it. */
const returnMoveShape = {
  returnMove: z.string().trim().max(RETURN_MOVE_MAX_CHARS).nullable().optional(),
  returnMoveDone: z.boolean().nullable().optional(),
};

/**
 * Exact five-digit OTP format validator
 */
export const fiveDigitOtpSchema = z
  .string({ required_error: 'ورود کد تایید الزامی است.' })
  .transform(cleanDigits)
  .pipe(
    z.string().regex(/^\d{5}$/, { message: 'کد تایید باید دقیقاً ۵ رقم باشد.' })
  );

/**
 * Centralized password policy (minimum 8 characters)
 */
export const passwordSchema = z
  .string({ required_error: 'ورود رمز عبور الزامی است.' })
  .min(8, { message: 'رمز عبور باید حداقل ۸ کاراکتر باشد.' });

/* =========================================================================
 * ZOD SCHEMAS FOR API INPUT VALIDATION (Item B5)
 * ========================================================================= */

/**
 * Phone-First Registration: Step 1 (Request OTP)
 */
export const registerRequestOtpSchema = z
  .object({
    phoneNumber: iranianPhoneSchema,
  })
  .strict({ message: 'فیلدهای اضافی در بدنه درخواست مجاز نیست.' });

/**
 * Phone-First Registration: Step 2 (Verify OTP & Set Password)
 * Rejects unexpected privilege fields (isAdmin, pass fields, role) via .strict()
 */
export const registerVerifyOtpSchema = z
  .object({
    phoneNumber: iranianPhoneSchema,
    code: fiveDigitOtpSchema,
    password: passwordSchema,
    name: z.string().max(80, { message: 'نام کاربری حداکثر می‌تواند ۸۰ کاراکتر باشد.' }).optional(),
  })
  .strict({ message: 'فیلدهای اضافی یا ارتقای دسترسی در ثبت‌نام عمومی مجاز نیست.' });

/**
 * Phone-First Password Recovery: Step 1 (Request OTP)
 */
export const forgotPasswordRequestOtpSchema = z
  .object({
    phoneNumber: iranianPhoneSchema,
  })
  .strict({ message: 'فیلدهای اضافی در بدنه درخواست مجاز نیست.' });

/**
 * Phone-First Password Recovery: Step 2 (Reset Password with OTP)
 */
export const resetPasswordWithOtpSchema = z
  .object({
    phoneNumber: iranianPhoneSchema,
    code: fiveDigitOtpSchema,
    newPassword: passwordSchema,
  })
  .strict({ message: 'فیلدهای اضافی در بدنه درخواست مجاز نیست.' });

/**
 * POST /api/auth/send-otp — purpose-bound OTP dispatch.
 */
export const sendOtpSchema = z
  .object({
    phoneNumber: z.string().optional(),
    identifier: z.string().optional(),
    purpose: z.enum(['PHONE_REGISTRATION', 'PASSWORD_RESET'], {
      errorMap: () => ({
        message: 'ارسال کد تایید فقط برای مقاصد PHONE_REGISTRATION یا PASSWORD_RESET مجاز است.',
      }),
    }),
  })
  .strict({ message: 'فیلدهای اضافی در بدنه درخواست مجاز نیست.' })
  .transform((val, ctx) => {
    const normalized = normalizePhoneNumber(val.phoneNumber || val.identifier || '');
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'فرمت شماره موبایل نامعتبر است. نمونه صحیح: ۰۹۱۲۳۴۵۶۷۸۹',
      });
      return z.NEVER;
    }
    return { phoneNumber: normalized, purpose: val.purpose };
  });

/**
 * PUT /api/admin/users/:id — closed admin mutation body.
 */
export const adminUpdateUserSchema = z
  .object({
    isAdmin: z.boolean().optional(),
    name: z.string().max(80, { message: 'نام کاربری حداکثر می‌تواند ۸۰ کاراکتر باشد.' }).optional(),
    /** End the Cycle Pass now (records stay readable; ADR-040). */
    revokePass: z.boolean().optional(),
    /** Add days to the Cycle Pass with the purchase rule (ADR-040). */
    grantPassDays: z
      .number({ invalid_type_error: 'تمدید روز باید عدد باشد.' })
      .finite({ message: 'تمدید روز باید عدد متناهی باشد.' })
      .int({ message: 'تمدید روز باید عدد صحیح باشد.' })
      .min(0, { message: 'تمدید روز نمی‌تواند منفی باشد.' })
      .max(3650, { message: 'تمدید روز حداکثر ۳۶۵۰ روز است.' })
      .optional(),
  })
  .strict({ message: 'فیلدهای اضافی در بدنه درخواست مجاز نیست.' });

/**
 * User Registration Schema (Legacy / Direct Adapter)
 */
export const registerSchema = z.object({
  identifier: z
    .string()
    .optional()
    .transform((val) => (val ? cleanDigits(val) : val)),
  phoneNumber: z
    .string()
    .optional()
    .transform((val) => (val ? cleanDigits(val) : val)),
  password: z.string().min(8, { message: 'رمز عبور باید حداقل ۸ کاراکتر باشد.' }),
  name: z.string().max(80, { message: 'نام کاربری حداکثر می‌تواند ۸۰ کاراکتر باشد.' }).optional(),
  email: z.string().email({ message: 'فرمت ایمیل وارد شده نامعتبر است.' }).optional().or(z.literal('')),
  code: z.string().optional().transform((val) => (val ? cleanDigits(val) : val)),
});

/**
 * User Login Schema (Phone + Password or Super Admin)
 */
export const loginSchema = z.object({
  identifier: z
    .string()
    .optional()
    .transform((val) => (val ? cleanDigits(val) : val)),
  phoneNumber: z
    .string()
    .optional()
    .transform((val) => (val ? cleanDigits(val) : val)),
  password: z.string().min(1, { message: 'ورود رمز عبور الزامی است.' }),
});

/**
 * OTP Dispatch Request Schema
 */
export const otpRequestSchema = z.object({
  identifier: z
    .string()
    .optional()
    .transform((val) => (val ? cleanDigits(val) : val)),
  phoneNumber: z
    .string()
    .optional()
    .transform((val) => (val ? cleanDigits(val) : val)),
});

/**
 * Reset Password with OTP Schema
 */
export const resetPasswordSchema = z.object({
  identifier: z
    .string()
    .optional()
    .transform((val) => (val ? cleanDigits(val) : val)),
  phoneNumber: z
    .string()
    .optional()
    .transform((val) => (val ? cleanDigits(val) : val)),
  code: z
    .string()
    .transform(cleanDigits)
    .pipe(z.string().min(4, { message: 'کد تایید الزامی است.' })),
  newPassword: z.string().min(8, { message: 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.' }),
});

const meaningRequiredSchema = z
  .string({ required_error: 'معنا یا چرایی فصل الزامی است.' })
  .max(200, { message: 'معنا حداکثر ۲۰۰ کاراکتر می‌باشد.' })
  .refine((val) => val.replace(/\s/g, '').length >= 3, {
    message: 'معنا یا چرایی فصل باید حداقل ۳ نویسهٔ غیر فاصله باشد.',
  });

/**
 * Create Cycle Schema
 */
export const createCycleSchema = z.object({
  id: z.string().max(120).optional(),
  clientOperationId: z.string().max(120).optional(),
  title: z
    .string()
    .min(1, { message: 'عنوان فصل الزامی است.' })
    .max(120, { message: 'عنوان فصل حداکثر ۱۲۰ کاراکتر می‌باشد.' }),
  startDate: dateStringSchema,
  endDate: dateStringSchema,
  targetTheme: meaningRequiredSchema,
  lengthDays: z.union([z.literal(30), z.literal(90)]).optional(),
  meaningSource: z.enum(['user']).optional().default('user'),
  rules: z.array(z.string().max(200)).max(20).optional().default([]),
  /** The device's logical day when the season was made (ت۶ start floor; offline replay keeps it). */
  clientLogicalToday: dateStringSchema.optional(),
})
.superRefine((data, ctx) => {
  // The range is the length (cycleEndDateFromStart, inclusive): one season is 30 or 90 days, and
  // `lengthDays` can never say something else than the range (ADR-044).
  const span = daysBetween(data.startDate, data.endDate) + 1;
  if (!isAllowedCycleLengthDays(span) || (data.lengthDays !== undefined && data.lengthDays !== span)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'فصل ۳۰ یا ۹۰ روز است و تاریخ پایان باید با طول آن یکی باشد.',
      path: ['endDate'],
    });
  }
})
.transform((data) => ({ ...data, lengthDays: daysBetween(data.startDate, data.endDate) + 1 }));

/**
 * Update Cycle Schema
 */
export const updateCycleSchema = z.object({
  clientOperationId: z.string().max(120).optional(),
  title: z.string().min(1).max(120).optional(),
  targetTheme: meaningRequiredSchema.optional().nullable(),
  lengthDays: z.union([z.literal(30), z.literal(90)]).optional(),
  meaningSource: z.enum(['user']).optional(),
  rules: z.array(z.string().max(200)).max(20).optional(),
  /** Early end / restore (ADR-023 §4). Range guard in db updateCycle (isAllowedCycleEndDate). */
  endDate: dateStringSchema.optional(),
  plannedEndDate: dateStringSchema.optional().nullable(),
  endedEarlyAt: z.string().datetime({ offset: true }).optional().nullable(),
  isArchived: z.boolean().optional(),
  reportRead: z.boolean().optional(),
  expectedRevision: z.number().int().positive().optional(),
  revision: z.number().int().positive().optional(),
})
.superRefine((data, ctx) => {
  if (data.expectedRevision !== undefined && data.revision !== undefined && data.expectedRevision !== data.revision) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'ارسال همزمان revision و expectedRevision با مقادیر متفاوت نامعتبر است.',
      path: ['expectedRevision']
    });
  }
})
.transform((data) => {
  const expectedRevision = data.expectedRevision ?? data.revision;
  const { revision, ...rest } = data;
  return {
    ...rest,
    ...(expectedRevision !== undefined ? { expectedRevision } : {})
  };
});

/**
 * Daily Log Upsert Schema (Foundation Habits & Autopsy details)
 */
export const upsertDailyLogSchema = z.object({
  id: z.string().max(120).optional(),
  clientOperationId: z.string().max(120).optional(),
  cycleId: z.string().min(1, { message: 'شناسه فصل الزامی است.' }),
  date: loggableDateSchema,
  timeZone: optionalIanaTimeZoneSchema,
  clientLogicalToday: clientLogicalTodaySchema,
  wakeUp: z.boolean().default(false),
  workout: z.boolean().default(false),
  study: z.boolean().default(false),
  journal: z.boolean().default(false),
  focusGoalHabitId: focusGoalHabitIdSchema,
  failureReason: z.string().max(500).optional().nullable(),
  failureTime: z.string().max(100).optional().nullable(),
  autopsyNotes: z.string().max(2000).optional().nullable(),
  countermeasure: z.string().max(2000).optional().nullable(),
  aiFeedback: z.string().max(2000).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  ...returnMoveShape,
  expectedRevision: z.number().int().positive().optional(),
  revision: z.number().int().positive().optional(),
})
.superRefine((data, ctx) => {
  if (data.expectedRevision !== undefined && data.revision !== undefined && data.expectedRevision !== data.revision) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'ارسال همزمان revision و expectedRevision با مقادیر متفاوت نامعتبر است.',
      path: ['expectedRevision']
    });
  }
  rejectFutureDateInClientZone(data, ctx);
})
.transform((data) => {
  const expectedRevision = data.expectedRevision ?? data.revision;
  const { revision, timeZone: _timeZone, ...rest } = data;
  return {
    ...rest,
    ...(expectedRevision !== undefined ? { expectedRevision } : {})
  };
});

/**
 * Create Review Schema (weekly / goal_end / cycle_end)
 */
export const createReviewSchema = z
  .object({
    id: z.string().max(120).optional(),
    clientOperationId: z.string().max(120).optional(),
    scope: z.enum(['weekly', 'goal_end', 'cycle_end'], {
      errorMap: () => ({ message: 'دامنهٔ مرور نامعتبر است.' }),
    }),
    cycleId: z.string().max(120).optional().nullable(),
    goalId: z.string().max(120).optional().nullable(),
    periodStart: dateStringSchema,
    periodEnd: dateStringSchema,
    decision: z.enum(['continue', 'adjust', 'later', 'complete', 'stop', 'reset'], {
      errorMap: () => ({ message: 'تصمیم مرور نامعتبر است.' }),
    }),
    note: z.string().optional().nullable(),
  })
  .strict({ message: 'فیلدهای اضافی در بدنهٔ مرور مجاز نیست.' })
  .superRefine((data, ctx) => {
    // ADR-042 §4: the season-end note holds four answers, so its ceiling is its own.
    const noteCeiling = reviewNoteCeiling(data.scope);
    if (data.note && data.note.length > noteCeiling) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `یادداشت مرور حداکثر ${toPersianDigits(noteCeiling)} کاراکتر است.`,
        path: ['note'],
      });
    }
    if (data.periodEnd < data.periodStart) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'پایان بازه نمی‌تواند قبل از شروع باشد.',
        path: ['periodEnd'],
      });
    }
    if (data.scope !== 'goal_end' && !data.cycleId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'مرور هفتگی و مرور پایان فصل به شناسهٔ فصل نیاز دارند.',
        path: ['cycleId'],
      });
    }
    if (data.scope === 'goal_end' && !data.goalId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'مرور پایان هدف به شناسهٔ هدف نیاز دارد.',
        path: ['goalId'],
      });
    }
  });

/* =========================================================================
 * GOALS (S3) — placement rules enforced in db + zod duration guard
 * Max period: endDate - startDate <= 89 days (prompt §4). source: decided
 * Weekdays: JS getDay 0-6 (D3).
 * ========================================================================= */

const weekdaySchema = z
  .number({ invalid_type_error: 'روز هفته باید عدد باشد.' })
  .int()
  .min(0, { message: 'روز هفته باید بین ۰ تا ۶ باشد.' })
  .max(6, { message: 'روز هفته باید بین ۰ تا ۶ باشد.' });

const goalDimensionSchema = z
  .enum(['body', 'mind', 'work', 'money', 'relations', 'meaning', 'order'], {
    errorMap: () => ({ message: 'بُعد هدف نامعتبر است.' }),
  })
  .optional()
  .nullable();

const goalStatusSchema = z.enum(['active', 'completed', 'stopped', 'archived'], {
  errorMap: () => ({ message: 'وضعیت هدف نامعتبر است.' }),
});

function refineGoalDuration(
  startDate: string,
  endDate: string,
  ctx: z.RefinementCtx,
  endPath: (string | number)[] = ['endDate']
) {
  if (endDate < startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'پایان هدف نمی‌تواند قبل از شروع باشد.',
      path: endPath,
    });
    return;
  }
  const [y1, m1, d1] = startDate.split('-').map(Number);
  const [y2, m2, d2] = endDate.split('-').map(Number);
  const diff = Math.round(
    (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000
  );
  // source: decided (prompt §4 — reject duration > 89 days between start and end)
  if (diff > 89) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'بازهٔ هدف حداکثر ۹۰ روز است (اختلاف شروع و پایان ≤ ۸۹ روز).',
      path: endPath,
    });
  }
}

export const createGoalSchema = z
  .object({
    id: z.string().max(120).optional(),
    clientOperationId: z.string().max(120).optional(),
    parentId: z.string().max(120).optional().nullable(),
    title: z
      .string({ required_error: 'عنوان هدف الزامی است.' })
      .min(1, { message: 'عنوان هدف الزامی است.' })
      .max(120, { message: 'عنوان هدف حداکثر ۱۲۰ کاراکتر است.' }),
    meaning: z.string().max(500).optional().nullable(),
    dimension: goalDimensionSchema,
    startDate: dateStringSchema,
    endDate: dateStringSchema,
    status: goalStatusSchema.optional(),
  })
  .strict({ message: 'فیلدهای اضافی در بدنهٔ هدف مجاز نیست.' })
  .superRefine((data, ctx) => {
    refineGoalDuration(data.startDate, data.endDate, ctx);
    if (data.parentId && data.id && data.parentId === data.id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'هدف نمی‌تواند والد خودش باشد.',
        path: ['parentId'],
      });
    }
  });

export const updateGoalSchema = z
  .object({
    clientOperationId: z.string().max(120).optional(),
    parentId: z.string().max(120).optional().nullable(),
    title: z.string().min(1).max(120).optional(),
    meaning: z.string().max(500).optional().nullable(),
    dimension: goalDimensionSchema,
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    status: goalStatusSchema.optional(),
    /** The device's day when the user made the change (closed-day guard, ADR-042 §6). */
    clientLogicalToday: clientLogicalTodaySchema,
    expectedRevision: z.number().int().positive().optional(),
    revision: z.number().int().positive().optional(),
  })
  .strict({ message: 'فیلدهای اضافی در به‌روزرسانی هدف مجاز نیست.' })
  .superRefine((data, ctx) => {
    if (
      data.expectedRevision !== undefined &&
      data.revision !== undefined &&
      data.expectedRevision !== data.revision
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ارسال همزمان revision و expectedRevision با مقادیر متفاوت نامعتبر است.',
        path: ['expectedRevision'],
      });
    }
    if (data.startDate && data.endDate) {
      refineGoalDuration(data.startDate, data.endDate, ctx);
    }
  })
  .transform((data) => {
    const expectedRevision = data.expectedRevision ?? data.revision;
    const { revision, ...rest } = data;
    return {
      ...rest,
      ...(expectedRevision !== undefined ? { expectedRevision } : {}),
    };
  });

const intentionSlotSchema = z.string().max(120).optional().nullable();

export const createGoalHabitSchema = z
  .object({
    id: z.string().max(120).optional(),
    clientOperationId: z.string().max(120).optional(),
    title: z.string().min(1).max(120).optional(),
    doneDefinition: z.string().max(500).optional().nullable(),
    minimumVersion: z.string().max(500).optional().nullable(),
    bankItemId: z.string().max(120).optional().nullable(),
    bankVersion: z.number().int().positive().optional().nullable(),
    dimension: goalDimensionSchema,
    intentionCue: intentionSlotSchema,
    intentionAction: intentionSlotSchema,
    intentionObstacle: intentionSlotSchema,
    intentionFallback: intentionSlotSchema,
    daysOfWeek: z.array(weekdaySchema).min(1).max(7).optional(),
    /** M2: first counted day of the link this create makes (default: goal start). */
    countFrom: dateStringSchema.optional(),
  })
  .strict({ message: 'فیلدهای اضافی در عادت هدف مجاز نیست.' })
  .superRefine((data, ctx) => {
    if (!data.title && !data.bankItemId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'عنوان عادت یا شناسهٔ آیتم بانک الزامی است.',
        path: ['title'],
      });
    }
  });

export const updateGoalHabitSchema = z
  .object({
    clientOperationId: z.string().max(120).optional(),
    title: z.string().min(1).max(120).optional(),
    doneDefinition: z.string().max(500).optional().nullable(),
    minimumVersion: z.string().max(500).optional().nullable(),
    dimension: goalDimensionSchema,
    intentionCue: intentionSlotSchema,
    intentionAction: intentionSlotSchema,
    intentionObstacle: intentionSlotSchema,
    intentionFallback: intentionSlotSchema,
    daysOfWeek: z.array(weekdaySchema).min(1).max(7).optional(),
    archivedAt: z.string().datetime().optional().nullable(),
    // Archive history (YYYY-MM-DD; untilExclusive null = archived now). Shape-checked here.
    archivedPeriods: z
      .array(
        z
          .object({
            from: dateStringSchema,
            untilExclusive: dateStringSchema.nullable(),
          })
          .strict()
          .refine((p) => p.untilExclusive == null || p.untilExclusive > p.from, {
            message: 'بازهٔ بایگانی نامعتبر است.',
          })
      )
      .max(200)
      .optional(),
    expectedRevision: z.number().int().positive().optional(),
    revision: z.number().int().positive().optional(),
  })
  .strict({ message: 'فیلدهای اضافی در به‌روزرسانی عادت هدف مجاز نیست.' })
  .superRefine((data, ctx) => {
    if (
      data.expectedRevision !== undefined &&
      data.revision !== undefined &&
      data.expectedRevision !== data.revision
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ارسال همزمان revision و expectedRevision با مقادیر متفاوت نامعتبر است.',
        path: ['expectedRevision'],
      });
    }
  })
  .transform((data) => {
    const expectedRevision = data.expectedRevision ?? data.revision;
    const { revision, ...rest } = data;
    return {
      ...rest,
      ...(expectedRevision !== undefined ? { expectedRevision } : {}),
    };
  });

export const upsertGoalCheckinSchema = z
  .object({
    id: z.string().max(120).optional(),
    clientOperationId: z.string().max(120).optional(),
    goalHabitId: z.string().min(1, { message: 'شناسهٔ عادت هدف الزامی است.' }),
    date: loggableDateSchema,
    state: z.enum(['done', 'missed'], {
      errorMap: () => ({ message: 'وضعیت چک‌این باید done یا missed باشد.' }),
    }),
    timeZone: optionalIanaTimeZoneSchema,
    clientLogicalToday: clientLogicalTodaySchema,
    expectedRevision: z.number().int().positive().optional(),
    revision: z.number().int().positive().optional(),
  })
  .strict({ message: 'فیلدهای اضافی در چک‌این هدف مجاز نیست.' })
  .superRefine((data, ctx) => {
    if (
      data.expectedRevision !== undefined &&
      data.revision !== undefined &&
      data.expectedRevision !== data.revision
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ارسال همزمان revision و expectedRevision با مقادیر متفاوت نامعتبر است.',
        path: ['expectedRevision'],
      });
    }
    rejectFutureDateInClientZone(data, ctx);
    rejectClosedLateLogWindow(data, ctx);
  })
  .transform((data) => {
    const expectedRevision = data.expectedRevision ?? data.revision;
    const { revision, timeZone: _timeZone, clientLogicalToday, ...rest } = data;
    return {
      ...rest,
      loggedOnDay: deviceLoggedOnDay(clientLogicalToday),
      ...(expectedRevision !== undefined ? { expectedRevision } : {}),
    };
  });

/** Undo → unlogged: delete GoalCheckin with revision check (S5). */
export const deleteGoalCheckinSchema = z
  .object({
    id: z.string().max(120).optional(),
    clientOperationId: z.string().max(120).optional(),
    goalHabitId: z.string().min(1, { message: 'شناسهٔ عادت هدف الزامی است.' }),
    date: dateStringSchema,
    clientLogicalToday: clientLogicalTodaySchema,
    expectedRevision: z.number().int().positive().optional(),
    revision: z.number().int().positive().optional(),
  })
  .strict({ message: 'فیلدهای اضافی در حذف چک‌این هدف مجاز نیست.' })
  .superRefine((data, ctx) => {
    if (
      data.expectedRevision !== undefined &&
      data.revision !== undefined &&
      data.expectedRevision !== data.revision
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'ارسال همزمان revision و expectedRevision با مقادیر متفاوت نامعتبر است.',
        path: ['expectedRevision'],
      });
    }
    rejectClosedLateLogWindow(data, ctx);
  })
  .transform((data) => {
    const expectedRevision = data.expectedRevision ?? data.revision;
    const { revision, clientLogicalToday: _clientLogicalToday, ...rest } = data;
    return {
      ...rest,
      ...(expectedRevision !== undefined ? { expectedRevision } : {}),
    };
  });

/**
 * Daily Log Update Schema
 */
export const updateDailyLogSchema = z.object({
  id: z.string().max(120).optional(),
  clientOperationId: z.string().max(120).optional(),
  cycleId: z.string().min(1).optional(),
  wakeUp: z.boolean().optional(),
  workout: z.boolean().optional(),
  study: z.boolean().optional(),
  journal: z.boolean().optional(),
  focusGoalHabitId: focusGoalHabitIdSchema,
  clientLogicalToday: clientLogicalTodaySchema,
  failureReason: z.string().max(500).optional().nullable(),
  failureTime: z.string().max(100).optional().nullable(),
  autopsyNotes: z.string().max(2000).optional().nullable(),
  countermeasure: z.string().max(2000).optional().nullable(),
  aiFeedback: z.string().max(2000).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
  ...returnMoveShape,
  expectedRevision: z.number().int().positive().optional(),
  revision: z.number().int().positive().optional(),
})
.superRefine((data, ctx) => {
  if (data.expectedRevision !== undefined && data.revision !== undefined && data.expectedRevision !== data.revision) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'ارسال همزمان revision و expectedRevision با مقادیر متفاوت نامعتبر است.',
      path: ['expectedRevision']
    });
  }
})
.transform((data) => {
  const expectedRevision = data.expectedRevision ?? data.revision;
  const { revision, ...rest } = data;
  return {
    ...rest,
    ...(expectedRevision !== undefined ? { expectedRevision } : {})
  };
});

/**
 * User Profile Update Schema (Phase 3A.3 Allow-List)
 * Allows ONLY safe, client-editable preferences:
 * - name (string, max 80)
 * - nightOwlCutoffHour (integer, 0..4; ADR-038)
 * - accentTheme (enum: 'amber' | 'emerald' | 'crimson' | 'cyan')
 *
 * All privilege-bearing, identity, and internal fields are stripped or rejected.
 */
export const updateProfileSchema = z.object({
  clientOperationId: z.string().max(120).optional(),
  name: z.string().max(80, { message: 'نام کاربری حداکثر ۸۰ کاراکتر می‌باشد.' }).optional(),
  nightOwlCutoffHour: z
    .number()
    .int({ message: 'ساعت کات‌آف باید عدد صحیح باشد.' })
    .min(0, { message: 'ساعت کات‌آف شبانه باید عددی بین ۰ تا ۴ باشد.' })
    .max(MAX_NIGHT_OWL_CUTOFF_HOUR, { message: 'ساعت کات‌آف شبانه باید عددی بین ۰ تا ۴ باشد.' })
    .optional(),
  accentTheme: z.enum(['amber', 'emerald', 'crimson', 'cyan'], { message: 'تم انتخابی نامعتبر است.' }).optional(),
  analyticsOptOut: z.boolean({ message: 'مقدار خروج از آنالیتیکس باید بولین باشد.' }).optional(),
});

/* =========================================================================
 * PRODUCT EVENTS BATCH (S1)
 * ========================================================================= */

const eventPropValueSchema = z.union([
  z.boolean(),
  z.number().finite(),
  z.string().max(ANALYTICS_CONFIG.maxPropStringLength, {
    message: `مقدار رشته‌ای props حداکثر ${ANALYTICS_CONFIG.maxPropStringLength} کاراکتر است.`,
  }),
]);

const productEventItemSchema = z
  .object({
    name: z
      .string({ required_error: 'نام رویداد الزامی است.' })
      .regex(ANALYTICS_CONFIG.nameRegex, {
        message: 'نام رویداد باید snake_case پایدار با حداقل یک زیرخط باشد.',
      })
      .refine(
        (name) =>
          ANALYTICS_CONFIG.allowedNamePrefixes.some((prefix) => name.startsWith(prefix)),
        {
          message: 'پیشوند نام رویداد مجاز نیست.',
        }
      ),
    props: z
      .record(eventPropValueSchema, {
        message: 'props باید شیء تخت از boolean/number/string کوتاه باشد.',
      })
      .default({})
      .refine(
        (props) => !Array.isArray(props) && props !== null && typeof props === 'object',
        { message: 'props نباید آرایه باشد.' }
      )
      .refine(
        (props) =>
          Object.values(props).every(
            (v) =>
              typeof v === 'boolean' ||
              typeof v === 'number' ||
              (typeof v === 'string' && v.length <= ANALYTICS_CONFIG.maxPropStringLength)
          ),
        { message: 'متن آزاد یا مقدار تو در تو در props مجاز نیست.' }
      ),
    clientTs: z.union([
      z.string().datetime({ message: 'clientTs باید ISO datetime باشد.' }),
      z.number().finite(),
    ]),
    sessionId: z.string().max(120).optional().nullable(),
    appVersion: z.string().max(64).optional().nullable(),
  })
  .strict({ message: 'فیلدهای اضافی در رویداد مجاز نیست.' });

/**
 * POST /api/events/batch body.
 * Rejects free text (props strings > 64), nested objects, disallowed names.
 */
export const eventsBatchSchema = z
  .object({
    events: z
      .array(productEventItemSchema)
      .min(1, { message: 'حداقل یک رویداد لازم است.' })
      .max(ANALYTICS_CONFIG.maxBatchSize, {
        message: `حداکثر ${ANALYTICS_CONFIG.maxBatchSize} رویداد در هر دسته مجاز است.`,
      }),
  })
  .strict({ message: 'فیلدهای اضافی در بدنه درخواست مجاز نیست.' });

/**
 * Payment Request Schema
 * Client may request a planId. Amount is optional and validated server-side against authoritative catalog.
 */
export const paymentRequestSchema = z.object({
  planId: z.string().min(1, { message: 'شناسه طرح اشتراک الزامی است.' }),
  amount: z.number().positive({ message: 'مبلغ پرداخت باید یک عدد مثبت باشد.' }).optional(),
  description: z.string().max(200).optional(),
}).strict({ message: 'فیلدهای اضافی در درخواست پرداخت مجاز نیست.' });

/**
 * Lesson-read mark (POST /api/bootcamp/progress). `completedAt` and `revision` are the device's own
 * copy: accepted because the app sends them, never stored (the server sets both).
 */
export const bootcampProgressSchema = z
  .object({
    programId: z.string().min(1).max(60).optional(),
    dayIndex: z
      .number({ invalid_type_error: 'شمارهٔ درس باید عدد باشد.', required_error: 'شمارهٔ درس الزامی است.' })
      .int({ message: 'شمارهٔ درس نامعتبر است.' })
      .min(1, { message: 'شمارهٔ درس نامعتبر است.' }),
    completed: z.boolean().optional().default(true),
    completedAt: z.string().max(40).optional().nullable(),
    note: z
      .string()
      .max(GUIDE_NOTE_MAX_CHARS, { message: 'یادداشت درس بیش از حد طولانی است.' })
      .optional()
      .nullable(),
    revision: z.number().int().positive().optional(),
    lastClientOperationId: z.string().max(120).optional().nullable(),
  })
  .strict({ message: 'فیلدهای اضافی در علامت درس مجاز نیست.' });

/**
 * Payment Verification Schema
 */
export const paymentVerifySchema = z.object({
  authority: z
    .string()
    .transform(cleanDigits)
    .pipe(z.string().min(1, { message: 'شناسه مرجع (Authority) الزامی است.' })),
  amount: z.number().optional(),
});

/* =========================================================================
 * HELPER MIDDLEWARE FOR REQUEST BODY VALIDATION (Item B4/B5)
 * ========================================================================= */

/**
 * Express Middleware factory that parses and validates `req.body` using Zod.
 * Returns standardized API error responses (B4 Error format) upon validation failure.
 */
export function validateBody(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const formattedErrors = result.error.flatten();
      const firstError =
        result.error.issues[0]?.message || 'اطلاعات ورودی با الگوی استاندارد تطابق ندارد.';

      res.status(400).json({
        code: 'VALIDATION_ERROR',
        messageFa: firstError,
        message: 'Invalid request body payload.',
        details: formattedErrors.fieldErrors,
      });
      return;
    }

    // Replace request body with sanitised, digit-converted and validated data
    req.body = result.data;
    next();
  };
}

/* =========================================================================
 * M2 / ADR-024 — habit ↔ goal links and read-only home pillar links
 * Link / unlink are reversible state changes (Undo = link again the same day).
 * ========================================================================= */

export const GOAL_PILLAR_KEYS = ['wakeUp', 'workout', 'study', 'journal'] as const;

const linkIdSchema = z.string().min(1).max(120);

export const linkGoalHabitSchema = z
  .object({
    id: z.string().max(120).optional(),
    clientOperationId: z.string().max(120).optional(),
    goalId: linkIdSchema,
    goalHabitId: linkIdSchema,
    countFrom: dateStringSchema,
  })
  .strict({ message: 'فیلدهای اضافی در پیوند عادت مجاز نیست.' });

export const unlinkGoalHabitSchema = z
  .object({
    clientOperationId: z.string().max(120).optional(),
    goalId: linkIdSchema,
    goalHabitId: linkIdSchema,
    unlinkedOn: dateStringSchema,
  })
  .strict({ message: 'فیلدهای اضافی در جدا کردن عادت مجاز نیست.' });

const pillarKeySchema = z.enum(GOAL_PILLAR_KEYS, {
  errorMap: () => ({ message: 'پایهٔ خانه نامعتبر است.' }),
});

export const linkGoalPillarSchema = z
  .object({
    id: z.string().max(120).optional(),
    clientOperationId: z.string().max(120).optional(),
    goalId: linkIdSchema,
    pillarKey: pillarKeySchema,
    countFrom: dateStringSchema,
  })
  .strict({ message: 'فیلدهای اضافی در پیوند پایه مجاز نیست.' });

export const unlinkGoalPillarSchema = z
  .object({
    clientOperationId: z.string().max(120).optional(),
    goalId: linkIdSchema,
    pillarKey: pillarKeySchema,
    unlinkedOn: dateStringSchema,
  })
  .strict({ message: 'فیلدهای اضافی در جدا کردن پایه مجاز نیست.' });

/** ADR-027 §5: the reset body must carry this exact phrase, so no stray call can wipe data. */
export { RESET_DATA_CONFIRM_PHRASE };
export const deleteAccountSchema = z
  .object({
    confirm: z.literal('DELETE_ACCOUNT', {
      errorMap: () => ({ message: 'عبارت تأیید حذف حساب نادرست است.' }),
    }),
    password: z.string().min(1).max(200).optional(),
    otpCode: z.string().min(4).max(12).optional(),
  })
  .strict({ message: 'فیلدهای اضافی در بدنه درخواست مجاز نیست.' })
  .refine((val) => Boolean(val.password || val.otpCode), {
    message: 'برای حذف حساب رمز یا کد تأیید لازم است.',
  });

export const resetDataSchema = z.object({
  confirm: z.literal(RESET_DATA_CONFIRM_PHRASE),
}).strict();
