import React, { useEffect, useRef } from 'react';
import { DailyLog } from '../../../shared/types';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { trackProductEvent } from '../../shared/analytics';
import { Compass } from 'lucide-react';
import { LATE_LOG_LABEL_FA } from '../../../shared/engine/dayEditWindow';
import { Disclosure } from '../../shared/components/layout/Disclosure';

import { Button, DueCard } from '../../design-system';
export type MissedDayReviewVariant = 'incomplete' | 'unlogged';

export interface MissedDayReviewCardProps {
  unresolvedLogs: DailyLog[];
  onReview: (log: DailyLog) => void;
  onDismiss: () => void;
  /** unlogged = no real row; incomplete = real incomplete (optional autopsy; no debt). */
  variant?: MissedDayReviewVariant;
  /** Unlogged: mark day as absent without creating a failure row. */
  onMarkAbsent?: (log: DailyLog) => void;
  /**
   * ADR-023 §2: the optional «حرکت بعدی» for today, folded inside this card (collapsed) so the
   * battlefield never shows two return cards at once.
   */
  nextMove?: React.ReactNode;
  /**
   * PRD 2.3: yesterday's pillars as check tiles inside the card, so a forgotten tick is fixed in
   * place (late label, ADR-038 window) instead of sending the user to yesterday.
   */
  pillars?: React.ReactNode;
  /** `isLoneSlip`: the days before yesterday were all standard, so the calm line about one day is true. */
  loneSlip?: boolean;
}

/**
 * Calm, dismissible Confront/Return entry for optional incomplete / unlogged review.
 * Does not block today's habit toggles; no debt count or pressure (S2b D9).
 * ADR-039: like every due card, «بعداً» is the header X only (never a second text button).
 */
export const MissedDayReviewCard: React.FC<MissedDayReviewCardProps> = ({
  unresolvedLogs,
  onReview,
  onDismiss,
  variant = 'incomplete',
  onMarkAbsent,
  nextMove,
  pillars,
  loneSlip = false,
}) => {
  const primaryLog = unresolvedLogs[0];
  const dayCount = unresolvedLogs.length;
  const isUnlogged = variant === 'unlogged';
  const shownRef = useRef(false);

  useEffect(() => {
    if (!isUnlogged || unresolvedLogs.length === 0 || shownRef.current) return;
    shownRef.current = true;
    trackProductEvent({
      name: 'unlogged_prompt_shown',
      props: {
        days_count: Math.min(dayCount, 99),
      },
    });
  }, [isUnlogged, dayCount, unresolvedLogs.length, primaryLog?.date]);

  if (unresolvedLogs.length === 0 || !primaryLog) return null;

  // S2b: invitation without count pressure — soft labels only.
  const countLabel = isUnlogged
    ? dayCount === 1
      ? 'یک روز ثبت‌نشده'
      : `${toPersianDigits(dayCount)} روز ثبت‌نشده`
    : 'مرور اختیاری';

  const resolveUnlogged = (resolution: 'did_it' | 'absent' | 'later') => {
    trackProductEvent({
      name: 'unlogged_resolved',
      props: {
        resolution,
      },
    });
  };

  const dismissLater = () => {
    if (isUnlogged) resolveUnlogged('later');
    onDismiss();
  };

  return (
    <DueCard
      id="battlefield-missed-day-review-card"
      titleId="missed-day-review-title"
      descriptionId="missed-day-review-description"
      icon={<Compass />}
      title={isUnlogged ? 'دیروز ثبت نشد' : 'دیروز ناقص ماند'}
      meta={pillars ? LATE_LOG_LABEL_FA : countLabel}
      description={
        pillars
          ? isUnlogged
            ? loneSlip
              ? 'اگر انجامش دادی همین‌جا تیک بزن. یک روز جاافتاده عادت را از بین نمی‌برد؛ مهم امروز است.'
              : 'اگر انجامش دادی همین‌جا تیک بزن. ثبت‌نشدن یعنی شکست نیست.'
            : loneSlip
              ? 'پایه‌ای که انجام دادی و جا ماند را همین‌جا تیک بزن. یک روز ناقص عادت را از بین نمی‌برد؛ مهم امروز است.'
              : 'پایه‌ای که انجام دادی و جا ماند را همین‌جا تیک بزن؛ مرور اختیاری است.'
          : isUnlogged
            ? 'برای این روز هنوز ثبتی نیست. ثبت‌نشدن یعنی شکست نیست — فقط هنوز مشخص نکرده‌ای.'
            : 'ثبت امروز باز است. اگر می‌خواهی، یک روز ناقص را کوتاه مرور کن — دلیل اختیاری است.'
      }
      dismiss={{
        id: 'battlefield-missed-day-review-dismiss-btn',
        label: 'بعداً این مرور را پنهان کن',
        title: 'بعداً',
        onDismiss: dismissLater,
      }}
    >
      {pillars}
      <div className="ds-due-card__actions">
        {isUnlogged ? (
          <>
            {pillars ? null : (
              <Button variant="secondary"
                id="battlefield-unlogged-did-it-btn"
                onClick={() => {
                  resolveUnlogged('did_it');
                  onReview(primaryLog);
                }}
              >
                انجام دادم، ثبت نکردم
              </Button>
            )}
            <Button variant="secondary"
              id="battlefield-unlogged-absent-btn"
              onClick={() => {
                resolveUnlogged('absent');
                if (onMarkAbsent) onMarkAbsent(primaryLog);
                else onDismiss();
              }}
            >
              نبودم
            </Button>
          </>
        ) : (
          <Button variant="secondary"
            id="battlefield-missed-day-review-open-btn"
            onClick={() => onReview(primaryLog)}
          >
            {`مرور ${formatPersianDate(primaryLog.date, { short: true })}`}
          </Button>
        )}
      </div>

      {nextMove ? (
        <Disclosure
          id="battlefield-missed-day-next-move-toggle"
          panelId="battlefield-missed-day-next-move-panel"
          data-testid="missed-day-next-move"
          summary="یک حرکت کوتاه برای امروز (اختیاری)"
        >
          {nextMove}
        </Disclosure>
      ) : null}
    </DueCard>
  );
};
