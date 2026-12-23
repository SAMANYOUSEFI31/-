import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { DailyLog, Cycle, CycleMetrics, Review } from '../../../shared/types';
import { DEFAULT_NIGHT_OWL_CUTOFF_HOUR, formatPersianDate } from '../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../shared/utils/logicalDayLock';
import { isSampleCycle } from '../../../shared/engine/sampleData';
import { useGoalFocus } from '../goals/GoalFocusContext';
import { soundFX } from '../../utils/audioEffects';
import { Button, PageHeader } from '../../design-system';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';
import { ArchivesCycleEndPanel } from './components/ArchivesCycleEndPanel';
import { ArchivesLogsPanel } from './components/ArchivesLogsPanel';
import { ArchivesCycleModals } from './components/ArchivesCycleModals';
import { nextSeasonMonth } from '../../../shared/engine/seasonMonths';
import { findCycleEndReview, isCycleEndReviewAvailable, isSeasonOver, resolveReturnToSeason } from '../../../shared/engine/cycleEnd';
import {
  buildArchiveLedger,
  countArchiveLedger,
  filterArchiveRows,
  queryAsksForToday,
  type ArchiveStatusFilter,
} from './archiveLedger';

interface ArchivesViewProps {
  cycles: Cycle[];
  currentCycle?: Cycle | null;
  logs: DailyLog[];
  metrics?: CycleMetrics | null;
  reviews?: Review[];
  nightOwlCutoffHour?: number;
  onSelectCycle?: (cycle: Cycle) => void;
  onUpdateCycle: (updated: Cycle) => void;
  onDeleteCycle?: (cycleId: string) => void;
  onSelectDate: (date: string) => void;
  onOpenAutopsy: (log: DailyLog) => void;
  /** Opens the shared CreateCycleModal (ADR-026 §3: one create-cycle form). */
  onOpenCreateCycle: () => void;
  /** ADR-025: the cycle-end review (editable when due, read-only after). */
  onOpenCycleEndReview?: (cycleId: string) => void;
}

export const ArchivesView: React.FC<ArchivesViewProps> = ({
  cycles,
  currentCycle,
  logs,
  metrics,
  reviews = [],
  nightOwlCutoffHour = DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
  onUpdateCycle,
  onDeleteCycle,
  onSelectDate,
  onOpenAutopsy,
  onOpenCreateCycle,
  onOpenCycleEndReview,
}) => {
  const logicalToday = openLogicalTodayDate(nightOwlCutoffHour);
  const goalFocus = useGoalFocus();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ArchiveStatusFilter>('all');
  const [showAllLogs, setShowAllLogs] = useState(false);

  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showReturnConfirmModal, setShowReturnConfirmModal] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);

  const ledger = useMemo(
    () => (currentCycle ? buildArchiveLedger(currentCycle, logs, logicalToday, goalFocus) : []),
    [currentCycle, logs, logicalToday, goalFocus]
  );
  const counts = useMemo(() => countArchiveLedger(ledger), [ledger]);
  const visibleRows = useMemo(
    () =>
      currentCycle
        ? filterArchiveRows(ledger, logs, statusFilter, search, currentCycle.startDate)
        : [],
    [currentCycle, ledger, logs, statusFilter, search]
  );

  if (!currentCycle || !metrics) {
    return (
      <div className="ds-page-stack animate-in fade-in motion-reduce:animate-none duration-200" dir="rtl">
        <PageHeader id="archives-page-header" title="سوابق" subtitle="روزهای گذشته و مرور هر فصل، بعد از ساخت فصل اینجا می‌مانند." />
        <CompactEmptyCycleState
          title="هنوز سابقه‌ای نیست"
          description="یک فصل بساز. ثبت امروز روی میدان می‌ماند و روزهای گذشته‌اش بعداً اینجا می‌آیند."
          buttonText="شروع فصل"
          onOpenCreateCycle={onOpenCreateCycle}
        />
      </div>
    );
  }

  const savedReview = findCycleEndReview(currentCycle, reviews);
  const isReviewDue = isCycleEndReviewAvailable(currentCycle, logicalToday) && !savedReview;
  const isMonthDue = nextSeasonMonth(currentCycle, cycles, logicalToday) !== null;
  const canViewReview = Boolean(savedReview) || Boolean(currentCycle.isArchived);

  // ADR-046 §4: archiving only puts a finished season aside; undoing an early end is its own action.
  const canArchive = !isSampleCycle(currentCycle) && isSeasonOver(currentCycle, logicalToday);
  const returnToSeason = resolveReturnToSeason(currentCycle, cycles, logicalToday);
  const returnConflict = returnToSeason && 'conflict' in returnToSeason ? returnToSeason.conflict : null;
  const restoredCycle = returnToSeason && 'next' in returnToSeason ? returnToSeason.next : null;
  const returnBlockedReason = returnConflict
    ? `بازگشت ممکن نیست: بازهٔ این فصل با «${returnConflict.title}» (${formatPersianDate(returnConflict.startDate, { short: true })} تا ${formatPersianDate(returnConflict.endDate, { short: true })}) تداخل پیدا می‌کند.`
    : null;

  const showNotice = (msg: string) => {
    setArchiveNotice(msg);
    setTimeout(() => setArchiveNotice(null), 5000);
  };

  // Reversible in place (the same button turns back), so no confirmation.
  const handleSetArchived = (isArchived: boolean) => {
    onUpdateCycle({ ...currentCycle, isArchived });
    showNotice(isArchived ? 'فصل بایگانی شد.' : 'فصل از بایگانی خارج شد.');
  };

  const handleConfirmReturn = () => {
    if (!restoredCycle) return;
    onUpdateCycle(restoredCycle);
    soundFX.playCheck();
    setShowReturnConfirmModal(false);
    showNotice('به فصل برگشتی.');
  };

  const handleConfirmDelete = () => {
    if (!onDeleteCycle) return;
    soundFX.playSlash();
    onDeleteCycle(currentCycle.id);
    setShowDeleteConfirmModal(false);
  };

  const openAutopsy = (rowId: string) => {
    const log = logs.find((item) => item.id === rowId);
    if (log) onOpenAutopsy(log);
  };

  return (
    <div id="archives-adaptive-layout" className="ds-page-stack animate-in fade-in duration-200 touch-pan-y w-full select-none" dir="rtl">
      <PageHeader id="archives-page-header" title="سوابق" subtitle="روزهای گذشتهٔ این فصل. ثبت امروز در میدان است." />

      <ArchivesCycleEndPanel
        currentCycle={currentCycle}
        counts={counts}
        pastDayCount={ledger.length}
        isReviewDue={isReviewDue && Boolean(onOpenCycleEndReview)}
        isMonthDue={isMonthDue}
        canViewReview={canViewReview && Boolean(onOpenCycleEndReview)}
        isCompleted={Boolean(savedReview)}
        canArchive={canArchive}
        canReturn={returnToSeason !== null}
        returnBlockedReason={returnBlockedReason}
        notice={archiveNotice}
        onOpenReview={() => onOpenCycleEndReview?.(currentCycle.id)}
        onSetArchived={handleSetArchived}
        onOpenReturn={() => setShowReturnConfirmModal(true)}
        onDelete={onDeleteCycle ? () => setShowDeleteConfirmModal(true) : undefined}
      />

      <ArchivesLogsPanel
        rows={visibleRows}
        totalPast={ledger.length}
        search={search}
        statusFilter={statusFilter}
        showAllLogs={showAllLogs}
        todayQuery={queryAsksForToday(search)}
        onSearch={(value) => {
          setSearch(value);
          if (value.trim()) setShowAllLogs(true);
        }}
        onStatusFilter={(filter) => {
          setStatusFilter(filter);
          if (filter !== 'all') setShowAllLogs(true);
        }}
        onToggleShowAll={setShowAllLogs}
        onSelectDate={onSelectDate}
        onOpenAutopsy={(row) => openAutopsy(row.id)}
      />

      <div className="flex justify-start">
        <Button
          variant="ghost"
          id="archives-new-cycle-btn"
          type="button"
          onClick={onOpenCreateCycle}
        >
          <Plus className="w-4 h-4 text-role-secondary shrink-0" aria-hidden="true" />
          <span>فصل تازه</span>
        </Button>
      </div>

      <ArchivesCycleModals
        currentCycle={currentCycle}
        restoredEndDate={restoredCycle ? restoredCycle.endDate : null}
        handleConfirmDelete={handleConfirmDelete}
        handleConfirmReturn={handleConfirmReturn}
        setShowDeleteConfirmModal={setShowDeleteConfirmModal}
        setShowReturnConfirmModal={setShowReturnConfirmModal}
        showDeleteConfirmModal={showDeleteConfirmModal}
        showReturnConfirmModal={showReturnConfirmModal}
      />
    </div>
  );
};
