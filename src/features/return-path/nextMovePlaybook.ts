/**
 * Minimal detachable differentiator: short next-move after a miss.
 * Core Discipline OS does not depend on this module.
 */

export type MissContextId = 'time' | 'postpone' | 'external' | 'unknown';

export interface NextMoveOption {
  id: MissContextId;
  labelFa: string;
  nextMoveFa: string;
}

export const NEXT_MOVE_PLAYBOOK: readonly NextMoveOption[] = [
  {
    id: 'time',
    labelFa: 'کمبود وقت',
    nextMoveFa: 'کوچک‌ترین نسخهٔ معتبر یک عادت اصلی را همین امروز در ۱۵ دقیقه ببند.',
  },
  {
    id: 'postpone',
    labelFa: 'عقب انداختن شروع',
    nextMoveFa: 'الان فقط شروع ۲ دقیقه‌ای را انجام بده؛ تکمیل کامل را بعد از آن تصمیم بگیر.',
  },
  {
    id: 'external',
    labelFa: 'شرایط بیرونی',
    nextMoveFa: 'اگر موجه است فریز اضطراری را ثبت کن؛ وگرنه یک عادت اصلی غیرقابل‌حذف را انتخاب و اجرا کن.',
  },
  {
    id: 'unknown',
    labelFa: 'هنوز مشخص نیست',
    nextMoveFa: 'بدون توضیح طولانی، نزدیک‌ترین عادت اصلی را الان تیک بزن یا برای فردا یک زمان ثابت بگذار.',
  },
] as const;

export function getNextMoveByContext(id: MissContextId): NextMoveOption {
  return NEXT_MOVE_PLAYBOOK.find((item) => item.id === id) ?? NEXT_MOVE_PLAYBOOK[3];
}
