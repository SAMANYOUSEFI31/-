import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { DailyLog, Cycle, CycleMetrics, Review } from '../../../shared/types';
import { DEFAULT_NIGHT_OWL_CUTOFF_HOUR, formatPersianDate } from '../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../shared/utils/logicalDayLock';
import { useGoalFocus } from '../goals/GoalFocusContext';
import { soundFX } from '../../utils/audioEffects';
import { Button } from '../../design-system';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';
import { ArchivesCycleEndPanel } from './components/ArchivesCycleEndPanel';
import { ArchivesLogsPanel } from './components/ArchivesLogsPanel';
import { ArchivesCycleModals } from './components/ArchivesCycleModals';
import { findCycleEndReview, isCycleEndReviewAvailable, resolveUnarchive } from '../../../shared/engine/cycleEnd';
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
  const [showUnarchiveConfirmModal, setShowUnarchiveConfirmModal] = useState(false);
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
        <header className="space-y-1">
          <h1 className="ds-page-title">سوابق</h1>
          <p className="text-xs text-role-secondary leading-relaxed">
            روزهای گذشته و بستن پروندهٔ چرخه، بعد از ساخت چرخه اینجا می‌مانند.
          </p>
        </header>
        <CompactEmptyCycleState
          title="هنوز سابقه‌ای نیست"
          description="یک چرخه بساز. ثبت امروز روی میدان می‌ماند و روزهای گذشته‌اش بعداً اینجا می‌آیند."
          buttonText="شروع چرخه"
          onOpenCreateCycle={onOpenCreateCycle}
        />
      </div>
    );
  }

  const savedReview = findCycleEndReview(currentCycle, reviews);
  const isReviewDue = isCycleEndReviewAvailable(currentCycle, logicalToday) && !savedReview;
  const canViewReview = Boolean(savedReview) || Boolean(currentCycle.isArchived);

  const unarchive = currentCycle.isArchived ? resolveUnarchive(currentCycle, cycles) : null;
  const unarchiveConflict = unarchive && 'conflict' in unarchive ? unarchive.conflict : null;
  const restoredCycle = unarchive && 'next' in unarchive ? unarchive.next : null;
  const unarchiveBlockedReason = unarchiveConflict
    ? `خروج ممکن نیست: بازهٔ این چرخه با «${unarchiveConflict.title}» (${formatPersianDate(unarchiveConflict.startDate, { short: true })} تا ${formatPersianDate(unarchiveConflict.endDate, { short: true })}) تداخل پیدا می‌کند.`
    : null;

  const showNotice = (msg: string) => {
    setArchiveNotice(msg);
    setTimeout(() => setArchiveNotice(null), 5000);
  };

  const handleConfirmUnarchive = () => {
    if (!restoredCycle) return;
    onUpdateCycle(restoredCycle);
    soundFX.playCheck();
    setShowUnarchiveConfirmModal(false);
    showNotice('چرخه از بایگانی خارج شد.');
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
      <header className="space-y-1">
        <h1 className="ds-page-title">سوابق</h1>
        <p className="text-xs text-role-secondary leading-relaxed">
          روزهای گذشتهٔ این چرخه، با نام وضعیت هر روز. ثبت امروز در میدان است.
        </p>
      </header>

      <ArchivesCycleEndPanel
        currentCycle={currentCycle}
        counts={counts}
        pastDayCount={ledger.length}
        isReviewDue={isReviewDue && Boolean(onOpenCycleEndReview)}
        canViewReview={canViewReview && Boolean(onOpenCycleEndReview)}
        unarchiveBlockedReason={unarchiveBlockedReason}
        notice={archiveNotice}
        onOpenReview={() => onOpenCycleEndReview?.(currentCycle.id)}
        onOpenUnarchive={() => setShowUnarchiveConfirmModal(true)}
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
          <span>چرخهٔ تازه</span>
        </Button>
      </div>

      <ArchivesCycleModals
        currentCycle={currentCycle}
        restoredEndDate={restoredCycle ? restoredCycle.endDate : null}
        handleConfirmDelete={handleConfirmDelete}
        handleConfirmUnarchive={handleConfirmUnarchive}
        setShowDeleteConfirmModal={setShowDeleteConfirmModal}
        setShowUnarchiveConfirmModal={setShowUnarchiveConfirmModal}
        showDeleteConfirmModal={showDeleteConfirmModal}
        showUnarchiveConfirmModal={showUnarchiveConfirmModal}
      />
    </div>
  );
};
