import React from 'react';
import { Compass, ShieldCheck } from 'lucide-react';
import type { DailyLog } from '../../../../shared/types';
import { Button, DueCard } from '../../../design-system';

/** The optional review of a day that did not become standard; never blocks anything. */
export function DayReviewCard({ log, isReviewed: hasAutopsy, isToday, onOpenAutopsy }: {
  log: DailyLog;
  isReviewed: boolean;
  isToday: boolean;
  onOpenAutopsy: (log: DailyLog) => void;
}) {
  const hasFailureReason = !!(log.failureReason && log.failureReason.trim() !== '');
  const hasCountermeasure = !!(log.countermeasure && log.countermeasure.trim() !== '');
  const cleanFailureReason = hasFailureReason ? log.failureReason.trim() : '';
  const cleanCountermeasure = hasCountermeasure ? log.countermeasure.trim() : '';
  return (
    <DueCard
      id="battlefield-autopsy-section"
      titleId="battlefield-autopsy-title"
      icon={hasAutopsy ? <ShieldCheck className="icon-resolved" /> : <Compass />}
      title={hasAutopsy
        ? (hasFailureReason ? `پرونده بسته شد: ${cleanFailureReason}` : 'پروندهٔ این روز بسته شد')
        : (isToday ? 'کالبدشکافی امروز (اختیاری)' : 'مرور این روز (اختیاری)')}
      description={<p>{hasAutopsy
        ? (hasCountermeasure ? `حرکت بعدی: ${cleanCountermeasure}` : 'پرونده بسته است؛ علت افت اختیاری بود.')
        : 'اگر می‌خواهی یک مانع را علامت بزن؛ رد کردن هم مجاز است.'}</p>}
    >
      <div className="ds-due-card__actions">
        <Button variant="secondary" id="battlefield-autopsy-action-btn" onClick={() => onOpenAutopsy(log)}>
          {hasFailureReason ? 'مشاهده و ویرایش کالبدشکافی' : (isToday ? 'ثبت کالبدشکافی امروز' : 'مرور و بستن پرونده')}
        </Button>
      </div>
    </DueCard>
  );
}
