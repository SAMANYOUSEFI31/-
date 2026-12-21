import React from 'react';
import { CheckCircle2, Flag, Lock as LockIcon, Trash2, Unlock } from 'lucide-react';
import type { Cycle } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import { resolveCycleLengthDays } from '../../../../shared/config/cycleConfig';
import type { ArchiveLedgerCounts } from '../archiveLedger';
import { Button, Card, Badge, SectionHeader } from '../../../design-system';
import { InlineNotice } from '../../../shared/components/feedback/InlineNotice';

export interface ArchivesCycleEndPanelProps {
  currentCycle: Cycle;
  counts: ArchiveLedgerCounts;
  pastDayCount: number;
  /** Period over (or ended early) and not archived: the review can be written. */
  isReviewDue: boolean;
  /** A cycle-end review exists or the cycle is archived: show it read-only. */
  canViewReview: boolean;
  /** Unarchive is refused while the restored range overlaps an active cycle. */
  unarchiveBlockedReason: string | null;
  notice: string | null;
  onOpenReview: () => void;
  onOpenUnarchive: () => void;
  onDelete?: () => void;
}

/**
 * Cycle record on «سوابق» (ADR-025). Counts are labeled.
 * The close step is «مرور پایان فصل» once the period is over — not a grade.
 * Creating the next cycle is not placed in this record.
 */
export const ArchivesCycleEndPanel: React.FC<ArchivesCycleEndPanelProps> = ({
  currentCycle,
  counts,
  pastDayCount,
  isReviewDue,
  canViewReview,
  unarchiveBlockedReason,
  notice,
  onOpenReview,
  onOpenUnarchive,
  onDelete,
}) => {
  const length = resolveCycleLengthDays(currentCycle);
  const waiting = !isReviewDue && !canViewReview;

  // Detail page type (ADR-039): the season record is one card with a title row, one neutral facts
  // line in the same subset language as the «مسیر» legend, then its actions. No icon box, no state color.
  const n = toPersianDigits;
  const standardAll = counts.standard + counts.mastery;
  const incompleteAll = counts.incomplete + counts.reviewed;
  const facts = [
    `${n(standardAll)} استاندارد${counts.mastery > 0 ? ` (${n(counts.mastery)} پیشرو)` : ''}`,
    `${n(incompleteAll)} ناقص${counts.reviewed > 0 ? ` (${n(counts.reviewed)} مرورشده)` : ''}`,
    `${n(counts.unlogged)} ثبت‌نشده`,
  ].join('، ');

  return (
    <section aria-labelledby="archives-season-title" className="space-y-2" dir="rtl">
      <SectionHeader
        id="archives-season-title"
        icon={<Flag aria-hidden="true" />}
        title={<span style={{ unicodeBidi: 'plaintext' }}>{currentCycle.title}</span>}
        trailing={currentCycle.isArchived ? (
          <Badge>
            <LockIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="whitespace-nowrap leading-none">بایگانی‌شده</span>
          </Badge>
        ) : undefined}
      />
      <Card className="w-full space-y-4">
        <div className="space-y-1">
          <p className="text-sm text-role-secondary leading-relaxed">
            {formatPersianDate(currentCycle.startDate, { short: true })} تا {formatPersianDate(currentCycle.endDate, { short: true })}
            {currentCycle.endedEarlyAt ? ' (پایان زودهنگام)' : ''}
            {`، ${n(length)} روز`}
          </p>
          {pastDayCount > 0 ? (
            <p className="text-sm text-role-primary leading-relaxed" id="archives-season-facts" aria-label="جمع روزهای گذشته">
              {facts}
            </p>
          ) : null}
        </div>

        {waiting ? (
          <p className="text-sm text-role-secondary leading-relaxed">
            مرور پایان فصل پس از تمام شدن دوره باز می‌شود. تا آن وقت جمع‌بندی اینجا نیست.
          </p>
        ) : null}

        {isReviewDue ? (
          <Button
            variant="primary"
            id="archives-cycle-end-review-btn"
            type="button"
            onClick={onOpenReview}
            className="w-full"
          >
            <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>مرور پایان فصل</span>
          </Button>
        ) : canViewReview ? (
          <Button
            variant="secondary"
            id="archives-cycle-end-review-view-btn"
            type="button"
            onClick={onOpenReview}
            className="w-full"
          >
            <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>مشاهدهٔ مرور</span>
          </Button>
        ) : null}

        {(currentCycle.isArchived || onDelete) && (
          <div className="flex flex-col gap-2 border-t border-standard pt-4">
            <div className="flex items-center gap-2 flex-wrap">
              {currentCycle.isArchived ? (
                <Button
                  variant="secondary"
                  id="archives-unarchive-btn"
                  type="button"
                  onClick={onOpenUnarchive}
                  disabled={Boolean(unarchiveBlockedReason)}
                  aria-describedby={unarchiveBlockedReason ? 'archives-unarchive-blocked' : undefined}
                >
                  <Unlock className="w-4 h-4" aria-hidden="true" />
                  <span>خروج از بایگانی</span>
                </Button>
              ) : null}
              {onDelete ? (
                <Button variant="danger-subtle" type="button" onClick={onDelete}>
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>حذف فصل</span>
                </Button>
              ) : null}
            </div>
            {unarchiveBlockedReason ? (
              <p id="archives-unarchive-blocked" className="text-xs text-role-secondary leading-relaxed">
                {unarchiveBlockedReason}
              </p>
            ) : null}
          </div>
        )}

        {notice ? <InlineNotice icon={CheckCircle2} tone="success" title={notice} /> : null}
      </Card>
    </section>
  );
};
