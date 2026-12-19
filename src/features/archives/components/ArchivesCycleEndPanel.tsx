import React from 'react';
import { AlertOctagon, Award, CheckCircle2, Flag, Lock as LockIcon, ShieldCheck, Trash2, Unlock } from 'lucide-react';
import type { Cycle } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../../shared/utils/dateUtils';
import { resolveCycleLengthDays } from '../../../../shared/config/cycleConfig';
import type { ArchiveLedgerCounts } from '../archiveLedger';
import { Button } from '../../../design-system';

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

function CountBadge({
  tone,
  icon,
  text,
}: {
  tone: string;
  icon: React.ReactNode;
  text: string;
}) {
  return (
    <span className={`entity-status-badge border ${tone}`}>
      {icon}
      <span className="whitespace-nowrap leading-none">{text}</span>
    </span>
  );
}

/**
 * Cycle record on «سوابق» (ADR-025). Counts are labeled.
 * The close step is «مرور پایان چرخه» once the period is over — not a grade.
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

  return (
    <div className="w-full surface-z1 border-standard radius-container p-4 sm:p-6 shadow-raised space-y-4" dir="rtl">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 radius-container surface-z2 border-standard flex items-center justify-center text-role-secondary shrink-0">
          <Flag className="w-5 h-5 text-role-secondary" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-bold text-role-primary leading-snug" style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}>
              {currentCycle.title}
            </h2>
            {currentCycle.isArchived ? (
              <span className="entity-status-badge border surface-z2 border-standard text-role-secondary">
                <LockIcon className="w-3.5 h-3.5 text-role-muted" aria-hidden="true" />
                <span className="whitespace-nowrap leading-none">بایگانی‌شده</span>
              </span>
            ) : null}
          </div>
          <p className="text-xs text-role-secondary mt-1 leading-relaxed">
            {formatPersianDate(currentCycle.startDate, { short: true })} تا {formatPersianDate(currentCycle.endDate, { short: true })}
            {currentCycle.endedEarlyAt ? ' (پایان زودهنگام)' : ''}
            {` · ${toPersianDigits(length)} روز`}
          </p>
        </div>
      </div>

      {pastDayCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2" aria-label="جمع روزهای گذشته">
          {counts.standard > 0 ? (
            <CountBadge
              tone="bg-success-subtle border-success-subtle text-success"
              icon={<CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              text={`${toPersianDigits(counts.standard)} روز استاندارد`}
            />
          ) : null}
          {counts.mastery > 0 ? (
            <CountBadge
              tone="bg-reward-subtle border-reward-subtle text-reward"
              icon={<Award className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              text={`${toPersianDigits(counts.mastery)} کمال تعهد`}
            />
          ) : null}
          {counts.incomplete > 0 ? (
            <CountBadge
              tone="bg-danger-subtle border-danger-subtle text-danger"
              icon={<AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              text={`${toPersianDigits(counts.incomplete)} روز ناقص`}
            />
          ) : null}
          {counts.reviewed > 0 ? (
            <CountBadge
              tone="bg-resolved-subtle border-resolved-subtle text-resolved"
              icon={<ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              text={`${toPersianDigits(counts.reviewed)} مرورشده`}
            />
          ) : null}
          {counts.unlogged > 0 ? (
            <CountBadge
              tone="surface-z2 border-standard text-role-secondary"
              icon={null}
              text={`${toPersianDigits(counts.unlogged)} ثبت‌نشده`}
            />
          ) : null}
        </div>
      ) : null}

      {waiting ? (
        <p className="text-xs text-role-secondary leading-relaxed">
          مرور پایان چرخه پس از تمام شدن دوره باز می‌شود. تا آن وقت جمع‌بندی اینجا نیست.
        </p>
      ) : null}

      {isReviewDue ? (
        <Button
          variant="primary"
          id="archives-cycle-end-review-btn"
          type="button"
          onClick={onOpenReview}
          className="w-full min-h-11 text-xs font-bold px-4 radius-control inline-flex items-center justify-center gap-2 focus-ring-tactical whitespace-nowrap"
        >
          <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>مرور پایان چرخه</span>
        </Button>
      ) : canViewReview ? (
        <Button
          variant="secondary"
          id="archives-cycle-end-review-view-btn"
          type="button"
          onClick={onOpenReview}
          className="w-full min-h-11 text-xs font-bold px-4 radius-control inline-flex items-center justify-center gap-2 focus-ring-tactical whitespace-nowrap"
        >
          <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>مشاهدهٔ مرور</span>
        </Button>
      ) : null}

      {(currentCycle.isArchived || onDelete) && (
        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            {currentCycle.isArchived ? (
              <Button
                variant="secondary"
                id="archives-unarchive-btn"
                type="button"
                onClick={onOpenUnarchive}
                disabled={Boolean(unarchiveBlockedReason)}
                aria-describedby={unarchiveBlockedReason ? 'archives-unarchive-blocked' : undefined}
                className="min-h-11 px-3 radius-control-sm font-bold inline-flex items-center gap-2 text-xs whitespace-nowrap focus-ring-tactical"
              >
                <Unlock className="w-4 h-4 text-role-secondary" aria-hidden="true" />
                <span>خروج از بایگانی</span>
              </Button>
            ) : null}
            {onDelete ? (
              <Button
                variant="danger-subtle"
                type="button"
                onClick={onDelete}
                className="min-h-11 px-3 radius-control-sm font-bold inline-flex items-center gap-2 text-xs whitespace-nowrap focus-ring-tactical"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span>حذف</span>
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

      {notice ? (
        <div role="status" className="bg-success-subtle border border-success-subtle text-success radius-control p-3 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-success" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      ) : null}
    </div>
  );
};
