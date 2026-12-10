import React from 'react';
import { Flag, Plus, Unlock, Trash2, Lock as LockIcon, AlertTriangle } from 'lucide-react';
import type { Cycle, CycleMetrics } from '../../../types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { resolveCycleLengthDays } from '../../../config/cycleConfig';

export interface ArchivesCycleEndPanelProps {
  currentCycle: Cycle;
  metrics: CycleMetrics;
  /** Period over (or ended early) and not archived: the review can be written. */
  isReviewDue: boolean;
  /** A cycle-end review exists or the cycle is archived: show it read-only. */
  canViewReview: boolean;
  /** Unarchive is refused while the restored range overlaps an active cycle. */
  unarchiveBlockedReason: string | null;
  notice: string | null;
  onOpenReview: () => void;
  onOpenNewCycle: () => void;
  onOpenUnarchive: () => void;
  onDelete?: () => void;
}

/**
 * Cycle record header in «سوابق» (ADR-025). No mid-cycle judgment (ADR-023 §5):
 * the review opens only once the period is over or the cycle was ended early.
 */
export const ArchivesCycleEndPanel: React.FC<ArchivesCycleEndPanelProps> = ({
  currentCycle,
  metrics,
  isReviewDue,
  canViewReview,
  unarchiveBlockedReason,
  notice,
  onOpenReview,
  onOpenNewCycle,
  onOpenUnarchive,
  onDelete,
}) => {
  const length = resolveCycleLengthDays(currentCycle);
  const statusLine = currentCycle.isArchived
    ? 'این چرخه بایگانی شده است.'
    : isReviewDue
      ? 'دورهٔ این چرخه تمام شده و مرور پایان چرخه آماده است.'
      : `روز ${toPersianDigits(metrics.elapsedDays)} از ${toPersianDigits(length)} (${toPersianDigits(metrics.standardDaysCount)} روز استاندارد).`;

  return (
    <div className="w-full max-w-full surface-z1 border-standard radius-modal p-3.5 sm:p-6 shadow-subtle space-y-3.5 sm:space-y-5" dir="rtl">
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 sm:w-11 sm:h-11 radius-card surface-z2 border-standard flex items-center justify-center text-role-secondary shadow-subtle shrink-0">
          <Flag className="w-5 h-5 text-role-secondary" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm sm:text-base font-black text-role-primary leading-snug" style={{ unicodeBidi: 'plaintext', textAlign: 'start' }}>
              {currentCycle.title}
            </h2>
            {currentCycle.isArchived ? (
              <span className="surface-z2 border-standard text-role-secondary text-micro px-2.5 py-0.5 radius-badge font-bold flex items-center gap-1 shrink-0">
                <LockIcon className="w-3 h-3 text-role-muted" aria-hidden="true" />
                بایگانی‌شده
              </span>
            ) : null}
          </div>
          <p className="text-micro text-role-secondary mt-0.5 leading-relaxed">
            {formatPersianDate(currentCycle.startDate, { short: true })} تا {formatPersianDate(currentCycle.endDate, { short: true })}
            {currentCycle.endedEarlyAt ? ' (پایان زودهنگام)' : ''}
          </p>
          <p className="text-xs text-role-secondary mt-1 leading-relaxed">{statusLine}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 w-full">
        {isReviewDue ? (
          <button
            id="archives-cycle-end-review-btn"
            type="button"
            onClick={onOpenReview}
            className="btn-contract-primary flex-1 min-w-[10rem] min-h-[44px] text-xs font-bold px-3.5 py-2 radius-component inline-flex items-center justify-center gap-1.5 focus-ring-tactical"
          >
            <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>مرور پایان چرخه</span>
          </button>
        ) : canViewReview ? (
          <button
            id="archives-cycle-end-review-view-btn"
            type="button"
            onClick={onOpenReview}
            className="btn-contract-secondary flex-1 min-w-[10rem] min-h-[44px] text-xs font-bold px-3.5 py-2 radius-component inline-flex items-center justify-center gap-1.5 focus-ring-tactical"
          >
            <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>مشاهدهٔ مرور</span>
          </button>
        ) : null}
        <button
          type="button"
          onClick={onOpenNewCycle}
          className="btn-contract-secondary flex-1 min-w-[10rem] min-h-[44px] text-xs font-bold px-3 py-2 radius-component inline-flex items-center justify-center gap-1.5 focus-ring-tactical"
        >
          <Plus className="w-3.5 h-3.5 text-role-secondary shrink-0" aria-hidden="true" />
          <span>چرخهٔ تازه</span>
        </button>
      </div>

      {(currentCycle.isArchived || onDelete) && (
        <div className="w-full surface-z2 radius-card p-3 flex flex-col gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            {currentCycle.isArchived ? (
              <button
                id="archives-unarchive-btn"
                type="button"
                onClick={onOpenUnarchive}
                disabled={Boolean(unarchiveBlockedReason)}
                aria-describedby={unarchiveBlockedReason ? 'archives-unarchive-blocked' : undefined}
                className="btn-contract-secondary min-h-[44px] px-3 py-1.5 radius-control font-bold inline-flex items-center gap-1.5 text-micro whitespace-nowrap focus-ring-tactical"
              >
                <Unlock className="w-3.5 h-3.5 text-role-secondary" aria-hidden="true" />
                <span>خروج از بایگانی</span>
              </button>
            ) : null}
            {onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                className="btn-contract-danger-subtle min-h-[44px] px-2.5 py-1.5 radius-control font-bold inline-flex items-center gap-1 text-micro whitespace-nowrap focus-ring-tactical"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>حذف</span>
              </button>
            ) : null}
          </div>
          {unarchiveBlockedReason ? (
            <p id="archives-unarchive-blocked" className="text-micro text-role-secondary leading-relaxed">
              {unarchiveBlockedReason}
            </p>
          ) : null}
        </div>
      )}

      {notice && (
        <div role="status" className="bg-amber-subtle border border-amber-subtle text-amber radius-component p-2.5 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
};
