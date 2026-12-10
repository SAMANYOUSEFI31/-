import React, { useEffect, useRef, useState } from 'react';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { REVIEW_CONFIG } from '../../config/reviewConfig';
import { trackProductEvent } from '../../shared/analytics';
import { ClipboardList, X } from 'lucide-react';

export interface WeeklyReviewCounts {
  standard: number;
  incomplete: number;
  unlogged: number;
}

export interface WeeklyReviewCardProps {
  cycleId: string;
  periodStart: string;
  periodEnd: string;
  meaningLine: string;
  counts: WeeklyReviewCounts;
  onContinue: (note?: string) => void;
  onAdjust: (note?: string) => void;
  onLater: () => void;
}

/**
 * Non-blocking weekly review card on Battlefield (rolling 7-day window).
 */
export const WeeklyReviewCard: React.FC<WeeklyReviewCardProps> = ({
  cycleId,
  periodStart,
  periodEnd,
  meaningLine,
  counts,
  onContinue,
  onAdjust,
  onLater,
}) => {
  const [note, setNote] = useState('');
  const shownRef = useRef(false);

  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    trackProductEvent({
      name: 'review_shown',
      props: {
        scope: 'weekly',
        cycle_id_present: true,
        period_days: REVIEW_CONFIG.weeklyWindowDays,
      },
    });
  }, [cycleId, periodStart, periodEnd]);

  const trimmedNote = note.trim().slice(0, REVIEW_CONFIG.noteMaxChars);

  return (
    <div
      id="battlefield-weekly-review-card"
      role="region"
      aria-labelledby="weekly-review-title"
      aria-describedby="weekly-review-description"
      className="surface-z1 border-standard radius-card p-3.5 sm:p-4 text-role-primary shadow-subtle"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 radius-component surface-z2 text-zinc-300 border-standard flex items-center justify-center shrink-0">
          <ClipboardList className="w-4 h-4 text-zinc-300" aria-hidden="true" />
        </div>

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <h3 id="weekly-review-title" className="text-xs sm:text-sm font-bold text-role-primary">
                مرور هفتگی چرخه
              </h3>
              <p
                id="weekly-review-description"
                className="text-xs text-zinc-300 leading-relaxed text-right"
              >
                بازهٔ {toPersianDigits(periodStart)} تا {toPersianDigits(periodEnd)}: استاندارد{' '}
                {toPersianDigits(counts.standard)}، ناقص {toPersianDigits(counts.incomplete)}،
                ثبت‌نشده {toPersianDigits(counts.unlogged)}.
              </p>
              {meaningLine.trim() ? (
                <p className="text-xs text-zinc-300 leading-relaxed text-right">
                  معنا یا چرایی چرخه: {meaningLine.trim()}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onLater}
              className="btn-contract-ghost w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center radius-component shrink-0 touch-manipulation focus-ring-tactical"
              title="بعداً"
              aria-label="بعداً این مرور را پنهان کن"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <textarea
            id="weekly-review-note"
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, REVIEW_CONFIG.noteMaxChars))}
            rows={2}
            placeholder="یادداشت کوتاه (اختیاری)"
            className="w-full surface-z2 border-standard focus:border-standard focus-ring-neutral radius-component p-2.5 text-xs text-role-primary focus:outline-none transition-colors resize-none leading-relaxed"
          />

          <div className="flex flex-wrap items-center gap-1.5" data-action-row="primary-last">
            <button
              type="button"
              onClick={onLater}
              className="btn-contract-ghost min-h-[44px] text-xs font-medium px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
            >
              بعداً مرور کن
            </button>
            <button
              type="button"
              onClick={() => onAdjust(trimmedNote || undefined)}
              className="btn-contract-ghost min-h-[44px] text-xs font-medium px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
            >
              بازتنظیم چرخه
            </button>
            <button
              type="button"
              onClick={() => onContinue(trimmedNote || undefined)}
              className="btn-contract-secondary min-h-[44px] text-xs font-bold px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
            >
              ادامه با همین
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
