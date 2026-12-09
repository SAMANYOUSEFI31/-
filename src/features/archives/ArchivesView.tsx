import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { DailyLog, Cycle, CycleMetrics, CycleVerdict } from '../../types';
import { computeDailyProperties } from '../../engine/bushidoCalculations';
import { formatPersianDate, getLogicalTodayDate, addDaysToDate, daysBetween } from '../../shared/utils/dateUtils';
import { toPersianDigits, toEnglishDigits, normalizeSearchText } from '../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { useBodyScrollLock } from '../../shared/hooks/useBodyScrollLock';
import { getDeterministicCourtVerdict } from '../../engine/deterministicSensei';
import { CompactEmptyCycleState } from '../cycles/CompactEmptyCycleState';
import { CustomHabitFields } from '../habits/CustomHabitFields';
import { 
  Archive, 
  Search, 
  Gavel, 
  Award, 
  Sparkles, 
  CheckCircle2, 
  AlertTriangle, 
  Calendar, 
  Plus, 
  Layers, 
  FileBadge, 
  ChevronLeft, 
  ChevronDown,
  ChevronUp,
  Scroll, 
  ShieldCheck, 
  Check, 
  Clock, 
  Trash2, 
  Lock, 
  Unlock, 
  PackageCheck,
  X
} from 'lucide-react';
import { ArchivesVerdictPanel } from './components/ArchivesVerdictPanel';
import { ArchivesLogsPanel } from './components/ArchivesLogsPanel';
import { ArchivesCycleModals } from './components/ArchivesCycleModals';

interface ArchivesViewProps {
  cycles: Cycle[];
  currentCycle?: Cycle | null;
  logs: DailyLog[];
  metrics?: CycleMetrics | null;
  onSelectCycle?: (cycle: Cycle) => void;
  onUpdateCycle: (updated: Cycle) => void;
  onDeleteCycle?: (cycleId: string) => void;
  onSelectDate: (date: string) => void;
  onOpenAutopsy: (log: DailyLog) => void;
  onCreateNewCycle: (input: {
    title: string;
    startDate: string;
    targetTheme: string;
    customHabitTitle?: string;
    customHabitSubtitle?: string;
  }) => void;
}

export const ArchivesView: React.FC<ArchivesViewProps> = ({
  cycles,
  currentCycle,
  logs,
  metrics,
  onUpdateCycle,
  onDeleteCycle,
  onSelectDate,
  onOpenAutopsy,
  onCreateNewCycle
}) => {
  const logicalToday = getLogicalTodayDate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isGeneratingVerdict, setIsGeneratingVerdict] = useState(false);
  const [isCourtDetailsOpen, setIsCourtDetailsOpen] = useState(false);
  const [showAllLogs, setShowAllLogs] = useState(false);
  
  // Modals state
  const [showNewCycleModal, setShowNewCycleModal] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showArchiveConfirmModal, setShowArchiveConfirmModal] = useState(false);
  const [showUnarchiveConfirmModal, setShowUnarchiveConfirmModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newStartDate, setNewStartDate] = useState(logicalToday);
  const [newTheme, setNewTheme] = useState('');
  const [newCustomHabitTitle, setNewCustomHabitTitle] = useState('');
  const [newCustomHabitSubtitle, setNewCustomHabitSubtitle] = useState('');
  const [modalOverlapError, setModalOverlapError] = useState<string | null>(null);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);

  useBodyScrollLock(showNewCycleModal || showDeleteConfirmModal || showArchiveConfirmModal || showUnarchiveConfirmModal);

  const handleOpenNewCycleModal = () => {
    soundFX.playCheck();
    setNewTitle(`چرخه ۹۰ روزه (دوره ${toPersianDigits(cycles.length + 1)})`);
    setNewStartDate(logicalToday);
    setNewTheme('');
    setNewCustomHabitTitle('');
    setNewCustomHabitSubtitle('');
    setModalOverlapError(null);
    setShowNewCycleModal(true);
  };

  const handleCreateCycleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newStartDate) return;

    const proposedStart = newStartDate;
    const proposedEnd = addDaysToDate(proposedStart, 89);

    const overlappingCycle = cycles.find(c => {
      const cStart = c.startDate;
      const cEnd = c.endDate || addDaysToDate(c.startDate, 89);
      return proposedStart <= cEnd && proposedEnd >= cStart;
    });

    if (overlappingCycle) {
      soundFX.playWarning();
      setModalOverlapError(
        `تداخل تقویمی: بازه زمانی این چرخه (${formatPersianDate(proposedStart)} تا ${formatPersianDate(proposedEnd)}) با چرخه «${overlappingCycle.title}» (${formatPersianDate(overlappingCycle.startDate)} تا ${formatPersianDate(overlappingCycle.endDate || addDaysToDate(overlappingCycle.startDate, 89))}) تداخل دارد.`
      );
      return;
    }

    onCreateNewCycle({
      title: newTitle.trim(),
      startDate: proposedStart,
      targetTheme: newTheme.trim() || 'انضباط پایدار و تمرکز روی یک هدف واقعی',
      customHabitTitle: newCustomHabitTitle.trim() || undefined,
      customHabitSubtitle: newCustomHabitSubtitle.trim() || undefined,
    });
    setShowNewCycleModal(false);
    setModalOverlapError(null);
  };

  // Guard against No Active Cycle / Empty State
  if (!currentCycle || !metrics) {
    return (
      <div className="space-y-6 animate-in fade-in duration-200" dir="rtl">
        <CompactEmptyCycleState
          title="هنوز چرخه‌ای نیست"
          description="چهار عادت اصلی + عادت پنجم شخصی. امتیاز کمتر از ۸ یعنی روز سوخته و پیشنهاد مرور اختیاری. عادت پنجم را هنگام بستن عهدنامه نام بگذار."
          buttonText="بستن عهدنامه و آغاز نبرد"
          onOpenCreateCycle={handleOpenNewCycleModal}
        />

        {/* New Cycle Modal when empty */}
        {showNewCycleModal && (
          <div className="fixed inset-0 z-50 surface-backdrop-modal backdrop-blur-md flex flex-col items-start sm:items-center justify-start sm:justify-center p-3 sm:p-4 pt-[max(1.25rem,calc(env(safe-area-inset-top,0px)+0.75rem))] pb-[max(1.25rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] overscroll-contain overflow-y-auto max-h-[100dvh]">
            <div className="surface-z2 border-standard radius-modal w-full max-w-lg p-5 sm:p-6 space-y-4 shadow-subtle animate-in zoom-in-95 duration-150 my-auto">
              <h3 className="font-bold text-base sm:text-lg text-role-primary flex items-center gap-2">
                <Layers className="w-5 h-5 text-role-secondary" />
                <span>تعریف چرخه ۹۰ روزه جدید</span>
              </h3>

              {modalOverlapError && (
                <div className="bg-debt-subtle border border-debt-subtle text-debt radius-component p-3 text-xs font-medium flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-debt shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{modalOverlapError}</span>
                </div>
              )}

              <form onSubmit={handleCreateCycleSubmit} className="space-y-3.5">
                <div>
                  <label className="text-xs text-role-secondary block mb-1">عنوان چرخه:</label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={e => setNewTitle(e.target.value)}
                    required
                    className="w-full surface-z0 border-standard radius-component p-2.5 text-xs text-role-primary focus:outline-none focus:border-focus-ring focus-ring-neutral transition"
                  />
                </div>

                <div>
                  <label className="text-xs text-role-secondary block mb-1">تاریخ شروع (YYYY-MM-DD):</label>
                  <input
                    type="date"
                    value={newStartDate}
                    onChange={e => setNewStartDate(e.target.value)}
                    required
                    className="w-full surface-z0 border-standard radius-component p-2.5 text-xs text-role-primary font-mono focus:outline-none focus:border-focus-ring focus-ring-neutral transition"
                  />
                </div>

                <div>
                  <label className="text-xs text-role-secondary block mb-1">هدف اصلی چرخه:</label>
                  <textarea
                    value={newTheme}
                    onChange={e => setNewTheme(e.target.value)}
                    rows={2}
                    className="w-full surface-z0 border-standard radius-component p-2.5 text-xs text-role-primary focus:outline-none focus:border-focus-ring focus-ring-neutral transition resize-none"
                  />
                </div>

                <div className="surface-z2 border-standard radius-card p-3">
                  <CustomHabitFields
                    idPrefix="archives-empty-habit"
                    title={newCustomHabitTitle}
                    subtitle={newCustomHabitSubtitle}
                    onTitleChange={setNewCustomHabitTitle}
                    onSubtitleChange={setNewCustomHabitSubtitle}
                  />
                </div>

                <div className="flex items-center justify-start gap-2 pt-3 border-t border-standard">
                  <button
                    type="button"
                    onClick={() => setShowNewCycleModal(false)}
                    className="btn-contract-secondary px-4 py-2 radius-component text-xs font-bold"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    className="btn-contract-primary font-bold px-5 py-2 radius-component text-xs flex items-center gap-1.5 shadow-subtle"
                  >
                    <Plus className="w-4 h-4" />
                    <span>ایجاد چرخه نبرد</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  const verdict = currentCycle.verdict;

  // Bushido Archiving Check:
  const is90DaysFinished = logicalToday > currentCycle.endDate || metrics.elapsedDays >= 90;
  const hasUnresolvedDebts = metrics.unresolvedDebtCount > 0;
  const canArchive = is90DaysFinished && !hasUnresolvedDebts && !!verdict && !currentCycle.isArchived;

  const handleOpenArchiveModal = () => {
    if (!is90DaysFinished) {
      soundFX.playWarning();
      setArchiveNotice('بایگانی فقط پس از اتمام دوره کامل ۹۰ روزه امکان‌پذیر است.');
      setTimeout(() => setArchiveNotice(null), 5000);
      return;
    }
    if (hasUnresolvedDebts) {
      soundFX.playWarning();
      setArchiveNotice(`شما ${toPersianDigits(metrics.unresolvedDebtCount)} روز بدهی باز دارید. ابتدا تمام روزهای سوخته را کالبدشکافی کنید.`);
      setTimeout(() => setArchiveNotice(null), 5000);
      return;
    }
    if (!verdict) {
      soundFX.playWarning();
      setArchiveNotice('پیش از بایگانی نهایی، باید حکم رسمی دادگاه بوشیدو صادر شده باشد.');
      setTimeout(() => setArchiveNotice(null), 5000);
      return;
    }

    setShowArchiveConfirmModal(true);
  };

  const handleConfirmArchive = () => {
    onUpdateCycle({
      ...currentCycle,
      isArchived: true,
      reportRead: true
    });
    soundFX.playStandardDay();
    setShowArchiveConfirmModal(false);
    setArchiveNotice('چرخه با موفقیت به بایگانی رسمی منتقل و قفل شد.');
    setTimeout(() => setArchiveNotice(null), 5000);
  };

  const handleOpenUnarchiveModal = () => {
    setShowUnarchiveConfirmModal(true);
  };

  const handleConfirmUnarchive = () => {
    onUpdateCycle({
      ...currentCycle,
      isArchived: false
    });
    soundFX.playCheck();
    setShowUnarchiveConfirmModal(false);
    setArchiveNotice('چرخه از بایگانی خارج شد و به حالت فعال بازگشت.');
    setTimeout(() => setArchiveNotice(null), 5000);
  };

  const handleDeleteCurrentCycle = () => {
    if (!onDeleteCycle) return;
    setShowDeleteConfirmModal(true);
  };

  const handleConfirmDelete = () => {
    if (!onDeleteCycle) return;
    soundFX.playSlash();
    onDeleteCycle(currentCycle.id);
    setShowDeleteConfirmModal(false);
  };

  const handleGenerateVerdict = async () => {
    setIsGeneratingVerdict(true);
    try {
      const courtResult = getDeterministicCourtVerdict({
        cycleTitle: currentCycle.title,
        standardDays: metrics.standardDaysCount,
        totalDays: metrics.logsCount || 90,
        maxStreak: metrics.maxPureStreak,
        disciplinePercentage: metrics.disciplinePercentage,
        vulnerableHabits: metrics.vulnerableHabits
      });

      const newVerdict: CycleVerdict = {
        verdict: courtResult.verdict,
        grade: courtResult.grade,
        senseiNotes: courtResult.senseiNotes,
        strengths: courtResult.strengths,
        weaknesses: courtResult.weaknesses,
        bushidoSealDate: new Date().toISOString(),
        tacticalPlanForNextCycle: courtResult.tacticalPlanForNextCycle
      };

      onUpdateCycle({
        ...currentCycle,
        verdict: newVerdict
      });

      // Automatically reveal the newly generated detailed report
      setIsCourtDetailsOpen(true);

      // Background AI analysis attempt
      const token = localStorage.getItem('bushido_auth_token');
      fetch('/api/ai/verdict', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          cycleTitle: currentCycle.title,
          standardDays: metrics.standardDaysCount,
          totalDays: metrics.logsCount || 90,
          maxStreak: metrics.maxPureStreak,
          disciplinePercentage: metrics.disciplinePercentage,
          vulnerableHabits: metrics.vulnerableHabits
        })
      }).catch(() => {});

      soundFX.playStandardDay();
      haptics.masterySuccess();
    } catch (e) {
      console.error('Court verdict generation error:', e);
    } finally {
      setIsGeneratingVerdict(false);
    }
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
      (qNorm.includes('بدهی') || qNorm.includes('سوخته') || qNorm.includes('شکست') || qNorm.includes('debt') || qNorm.includes('unresolved')) && 
      computed.statusType === 'burned_unresolved'
    ) return true;

    if (
      (qNorm.includes('کالبدشکافی') || qNorm.includes('حل شده') || qNorm.includes('حل‌') || qNorm.includes('تحلیل') || qNorm.includes('resolved') || qNorm.includes('autopsy')) && 
      computed.statusType === 'burned_resolved'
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
        <div id="archives-verdict-column" className="xl:col-span-5 min-w-0">
          <ArchivesVerdictPanel
            archiveNotice={archiveNotice}
            canArchive={canArchive}
            currentCycle={currentCycle}
            handleDeleteCurrentCycle={handleDeleteCurrentCycle}
            handleGenerateVerdict={handleGenerateVerdict}
            handleOpenArchiveModal={handleOpenArchiveModal}
            handleOpenNewCycleModal={handleOpenNewCycleModal}
            handleOpenUnarchiveModal={handleOpenUnarchiveModal}
            is90DaysFinished={is90DaysFinished}
            isCourtDetailsOpen={isCourtDetailsOpen}
            isGeneratingVerdict={isGeneratingVerdict}
            metrics={metrics}
            onDeleteCycle={onDeleteCycle}
            setIsCourtDetailsOpen={setIsCourtDetailsOpen}
            verdict={verdict}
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
        handleConfirmArchive={handleConfirmArchive}
        handleConfirmDelete={handleConfirmDelete}
        handleConfirmUnarchive={handleConfirmUnarchive}
        handleCreateCycleSubmit={handleCreateCycleSubmit}
        modalOverlapError={modalOverlapError}
        newCustomHabitSubtitle={newCustomHabitSubtitle}
        newCustomHabitTitle={newCustomHabitTitle}
        newStartDate={newStartDate}
        newTheme={newTheme}
        newTitle={newTitle}
        setNewCustomHabitSubtitle={setNewCustomHabitSubtitle}
        setNewCustomHabitTitle={setNewCustomHabitTitle}
        setNewStartDate={setNewStartDate}
        setNewTheme={setNewTheme}
        setNewTitle={setNewTitle}
        setShowArchiveConfirmModal={setShowArchiveConfirmModal}
        setShowDeleteConfirmModal={setShowDeleteConfirmModal}
        setShowNewCycleModal={setShowNewCycleModal}
        setShowUnarchiveConfirmModal={setShowUnarchiveConfirmModal}
        showArchiveConfirmModal={showArchiveConfirmModal}
        showDeleteConfirmModal={showDeleteConfirmModal}
        showNewCycleModal={showNewCycleModal}
        showUnarchiveConfirmModal={showUnarchiveConfirmModal}
      />

    </div>
  );
};
