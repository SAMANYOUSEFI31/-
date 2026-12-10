import React, { useState } from 'react';
import { DailyLog, Cycle, CycleMetrics, Review } from '../../types';
import { computeDailyProperties } from '../../engine/bushidoCalculations';
import { formatPersianDate, getLogicalTodayDate, daysBetween } from '../../shared/utils/dateUtils';
import { toPersianDigits, toEnglishDigits, normalizeSearchText } from '../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';
import { ArchivesCycleEndPanel } from './components/ArchivesCycleEndPanel';
import { ArchivesLogsPanel } from './components/ArchivesLogsPanel';
import { ArchivesCycleModals } from './components/ArchivesCycleModals';
import { findCycleEndReview, isCycleEndReviewAvailable, resolveUnarchive } from '../../engine/cycleEnd';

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
  nightOwlCutoffHour = 4,
  onUpdateCycle,
  onDeleteCycle,
  onSelectDate,
  onOpenAutopsy,
  onOpenCreateCycle,
  onOpenCycleEndReview
}) => {
  const logicalToday = getLogicalTodayDate(nightOwlCutoffHour);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showAllLogs, setShowAllLogs] = useState(false);

  // Modals state
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showUnarchiveConfirmModal, setShowUnarchiveConfirmModal] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);

  const handleOpenNewCycleModal = () => {
    soundFX.playCheck();
    onOpenCreateCycle();
  };

  // Guard against No Active Cycle / Empty State
  if (!currentCycle || !metrics) {
    return (
      <div className="space-y-6 animate-in fade-in motion-reduce:animate-none duration-200" dir="rtl">
        <CompactEmptyCycleState
          title="هنوز چرخه‌ای نیست"
          description="چهار عادت اصلی + عادت پنجم. عهدنامه را ببند و نبرد را آغاز کن."
          buttonText="بستن عهدنامه و آغاز نبرد"
          onOpenCreateCycle={handleOpenNewCycleModal}
        />
      </div>
    );
  }

  const savedReview = findCycleEndReview(currentCycle, reviews);
  const isReviewDue = isCycleEndReviewAvailable(currentCycle, logicalToday) && !savedReview;
  const canViewReview = Boolean(savedReview) || Boolean(currentCycle.isArchived);

  // Unarchive is a state rule (ADR-023 §4): restore the planned end unless it would overlap.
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

  // High-Precision Comprehensive Search Engine for Bushido Daily Logs
  const matchLogWithQuery = (log: DailyLog, computed: ReturnType<typeof computeDailyProperties>, query: string): boolean => {
    if (!query.trim()) return true;
    const rawQ = query.trim();
    const qNorm = normalizeSearchText(rawQ);
    const qDigitsEn = toEnglishDigits(qNorm);
    const qDigitsFa = toPersianDigits(qDigitsEn);

    // 1. Day number calculation within current cycle (e.g., "روز ۱۵", "15", "۱۵", "روز اول")
    const dayNumber = Math.max(1, daysBetween(currentCycle.startDate, log.date) + 1);
    const dayNumberStrEn = String(dayNumber);
    const dayNumberStrFa = toPersianDigits(dayNumber);

    if (
      qDigitsEn === dayNumberStrEn || 
      qNorm === `روز ${dayNumberStrEn}` || 
      qNorm === `روز ${dayNumberStrFa}` ||
      qNorm.includes(`روز ${dayNumberStrEn}`) ||
      qNorm.includes(`روز ${dayNumberStrFa}`)
    ) {
      return true;
    }

    // 2. Dates (Persian full with weekday, short, and ISO Gregorian)
    const persianFull = normalizeSearchText(formatPersianDate(log.date, { withWeekday: true }));
    const persianShort = normalizeSearchText(formatPersianDate(log.date));
    const rawIso = log.date.toLowerCase();

    if (persianFull.includes(qNorm) || persianShort.includes(qNorm) || rawIso.includes(qDigitsEn)) {
      return true;
    }

    // 3. Temporal relative words ("امروز", "دیروز", "روز جاری")
    if (qNorm === 'امروز' || qNorm === 'روز جاری' || qNorm === 'today') {
      if (log.date === logicalToday) return true;
    }
    if (qNorm === 'دیروز' || qNorm === 'yesterday') {
      if (daysBetween(log.date, logicalToday) === 1) return true;
    }

    // 4. Status types & Persian keywords
    if (
      (qNorm.includes('استاندارد') || qNorm.includes('کامل') || qNorm.includes('تعهد') || qNorm.includes('پیروزی') || qNorm.includes('standard')) && 
      (computed.isStandard || computed.statusType === 'standard')
    ) return true;

    if (
      (qNorm.includes('سوخته') ||
        qNorm.includes('شکست') ||
        qNorm.includes('ناقص') ||
        qNorm.includes('unresolved') ||
        qNorm.includes('incomplete')) &&
      computed.statusType === 'incomplete'
    )
      return true;

    if (
      (qNorm.includes('کالبدشکافی') || qNorm.includes('حل شده') || qNorm.includes('حل‌') || qNorm.includes('تحلیل') || qNorm.includes('resolved') || qNorm.includes('autopsy')) && 
      computed.statusType === 'reviewed'
    ) return true;

    // 5. Score matching (e.g. "۱۰", "10", "امتیاز ۱۰", "۱۰ از ۱۰", "10/10")
    const scoreEn = String(computed.score);
    const scoreFa = toPersianDigits(computed.score);
    if (
      qDigitsEn === scoreEn ||
      qNorm === `امتیاز ${scoreEn}` ||
      qNorm === `امتیاز ${scoreFa}` ||
      qNorm === `${scoreEn} از ۱۰` ||
      qNorm === `${scoreFa} از ۱۰` ||
      qNorm === `${scoreEn}/10` ||
      qNorm === `${scoreFa}/10` ||
      (computed.score === 10 && (qNorm.includes('کمال') || qNorm.includes('شاهکار') || qNorm.includes('۱۰ از ۱۰') || qNorm.includes('10/10')))
    ) {
      return true;
    }

    // 6. Foundation habits & special mission keywords
    if (
      (qNorm.includes('سحر') || qNorm.includes('بیدار') || qNorm.includes('صبح') || qNorm.includes('wakeup')) &&
      log.wakeUp
    ) return true;

    if (
      (qNorm.includes('ورزش') || qNorm.includes('تمرین') || qNorm.includes('باشگاه') || qNorm.includes('workout')) &&
      log.workout
    ) return true;

    if (
      (qNorm.includes('مطالعه') || qNorm.includes('کتاب') || qNorm.includes('study') || qNorm.includes('reading')) &&
      log.study
    ) return true;

    if (
      (qNorm.includes('ژورنال') || qNorm.includes('یادداشت') || qNorm.includes('دفتر') || qNorm.includes('journal')) &&
      log.journal
    ) return true;

    if (
      (qNorm.includes('عادت پنجم') || qNorm.includes('کار سخت') || qNorm.includes('تسک') || qNorm.includes('عمیق') || qNorm.includes('پروژه') || qNorm.includes('hard')) &&
      log.hardTask
    ) return true;

    if (
      (qNorm.includes('ماموریت') || qNorm.includes('ویژه') || qNorm.includes('special') || qNorm.includes('mission')) &&
      log.specialMission
    ) return true;

    // 7. Textual fields (Notes, Failure reasons, Countermeasures, Failure times, Autopsy notes)
    const normReason = normalizeSearchText(log.failureReason);
    const normNotes = normalizeSearchText(log.notes);
    const normCountermeasure = normalizeSearchText(log.countermeasure);
    const normAutopsy = normalizeSearchText(log.autopsyNotes);
    const normTime = normalizeSearchText(log.failureTime);

    if (
      normReason.includes(qNorm) ||
      normNotes.includes(qNorm) ||
      normCountermeasure.includes(qNorm) ||
      normAutopsy.includes(qNorm) ||
      normTime.includes(qNorm)
    ) {
      return true;
    }

    return false;
  };

  const filteredLogs = logs
    .filter(l => l.cycleId === currentCycle.id || (l.date >= currentCycle.startDate && l.date <= currentCycle.endDate))
    .filter(l => {
      const computed = computeDailyProperties(l, logs, logicalToday);
      if (statusFilter !== 'all' && computed.statusType !== statusFilter) return false;
      return matchLogWithQuery(l, computed, search);
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200 touch-pan-y w-full layout-view-wide select-none" dir="rtl">
      
      <div
        id="archives-adaptive-layout"
        className="grid grid-cols-1 xl:grid-cols-12 xl:gap-6 xl:items-start space-y-4 sm:space-y-6 xl:space-y-0"
      >
        <div id="archives-cycle-column" className="xl:col-span-5 min-w-0">
          <ArchivesCycleEndPanel
            currentCycle={currentCycle}
            metrics={metrics}
            isReviewDue={isReviewDue && Boolean(onOpenCycleEndReview)}
            canViewReview={canViewReview && Boolean(onOpenCycleEndReview)}
            unarchiveBlockedReason={unarchiveBlockedReason}
            notice={archiveNotice}
            onOpenReview={() => onOpenCycleEndReview?.(currentCycle.id)}
            onOpenNewCycle={handleOpenNewCycleModal}
            onOpenUnarchive={() => setShowUnarchiveConfirmModal(true)}
            onDelete={onDeleteCycle ? () => setShowDeleteConfirmModal(true) : undefined}
          />
        </div>

        <div id="archives-logs-column" className="xl:col-span-7 min-w-0">
          <ArchivesLogsPanel
            filteredLogs={filteredLogs}
            logicalToday={logicalToday}
            logs={logs}
            onOpenAutopsy={onOpenAutopsy}
            onSelectDate={onSelectDate}
            search={search}
            setSearch={setSearch}
            setShowAllLogs={setShowAllLogs}
            setStatusFilter={setStatusFilter}
            showAllLogs={showAllLogs}
            statusFilter={statusFilter}
          />
        </div>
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
