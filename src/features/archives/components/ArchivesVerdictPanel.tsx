import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { soundFX } from '../../../utils/audioEffects';
import { resolveCycleLengthDays } from '../../../config/cycleConfig';
import {
  Scale, ChevronDown, ChevronUp, Archive, ArchiveRestore, Trash2, Layers, Sparkles,
  CheckCircle2, AlertTriangle, Target, Award, Flame, Shield, Calendar, Info,
  Gavel, Plus, PackageCheck, Unlock, Scroll, ShieldCheck, Lock as LockIcon
} from 'lucide-react';

export interface ArchivesVerdictPanelProps {
  [key: string]: any;
}

export const ArchivesVerdictPanel: React.FC<ArchivesVerdictPanelProps> = (props) => {
  const {
    archiveNotice,
    canArchive,
    currentCycle,
    handleDeleteCurrentCycle,
    handleGenerateVerdict,
    handleOpenArchiveModal,
    handleOpenNewCycleModal,
    handleOpenUnarchiveModal,
    is90DaysFinished,
    isCourtDetailsOpen,
    isGeneratingVerdict,
    metrics,
    onDeleteCycle,
    setIsCourtDetailsOpen,
    verdict
  } = props;

  return (
    <>
      {/* 1. Top Section: Bushido Court & Verdict with Progressive Disclosure */}
      <div className="w-full max-w-full surface-z1 border-standard radius-modal p-3.5 sm:p-6 shadow-subtle relative space-y-3.5 sm:space-y-5">
        {/* Header stacked so dual-pane xl column never crushes the title (AGENTS §14: no border-b) */}
        <div className="flex flex-col gap-3.5">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 radius-card surface-z2 border-standard flex items-center justify-center text-role-secondary shadow-subtle shrink-0">
              <Gavel className="w-5 h-5 sm:w-6 sm:h-6 text-role-secondary" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-black text-role-primary leading-snug">
                  دادگاه بوشیدو و کارنامه چرخه
                </h2>
                {currentCycle.isArchived ? (
                  <span className="surface-z2 border-standard text-role-secondary text-micro px-2.5 py-0.5 radius-badge font-bold flex items-center gap-1 select-none pointer-events-none cursor-default shrink-0">
                    <LockIcon className="w-3 h-3 text-role-muted" />
                    بایگانی‌شده
                  </span>
                ) : verdict ? (
                  <span className="bg-emerald-subtle border border-emerald-subtle text-emerald text-micro px-2.5 py-0.5 radius-badge font-bold select-none pointer-events-none cursor-default shrink-0">
                    حکم صادر شده
                  </span>
                ) : (
                  <span className="surface-z2 border-standard text-role-secondary text-micro px-2.5 py-0.5 radius-badge font-bold select-none pointer-events-none cursor-default shrink-0">
                    در جریان ارزیابی
                  </span>
                )}
              </div>
              <p className="text-micro text-role-secondary mt-0.5 leading-relaxed text-right">
                ارزیابی عملکرد چرخه بر مبنای انضباط و ثبات تعهد
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full">
            <button
              type="button"
              onClick={handleGenerateVerdict}
              disabled={isGeneratingVerdict || currentCycle.isArchived}
              className="btn-contract-mastery flex-1 min-w-[10rem] min-h-[44px] text-xs px-3.5 py-2 radius-component flex items-center justify-center gap-1.5 shadow-subtle whitespace-nowrap focus-ring-tactical touch-manipulation"
            >
              <Sparkles className="w-3.5 h-3.5 text-black shrink-0" />
              <span>{verdict ? 'ارزیابی مجدد حکم' : 'صدور حکم دادگاه'}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenNewCycleModal}
              className="btn-contract-secondary flex-1 min-w-[10rem] min-h-[44px] text-xs font-bold px-3 py-2 radius-component flex items-center justify-center gap-1.5 whitespace-nowrap shadow-subtle focus-ring-tactical touch-manipulation"
              title="تعریف چرخه جدید"
            >
              <Plus className="w-3.5 h-3.5 text-role-secondary shrink-0" />
              <span>تعریف چرخه جدید</span>
            </button>
          </div>
        </div>

        {/* Compact Cycle Management Bar */}
        <div className="w-full surface-z2 radius-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2 text-role-secondary min-w-0">
            <PackageCheck className="w-4 h-4 text-role-muted shrink-0" />
            <div className="space-y-0.5 min-w-0">
              <p className="text-micro text-role-secondary leading-relaxed text-right">
                {currentCycle.isArchived 
                  ? 'این چرخه در بایگانی رسمی قفل شده است.' 
                  : is90DaysFinished 
                    ? `دوره ${toPersianDigits(resolveCycleLengthDays(currentCycle))} روزه تکمیل شده و آماده بایگانی رسمی است.` 
                    : `روز ${toPersianDigits(metrics.elapsedDays)} از ${toPersianDigits(resolveCycleLengthDays(currentCycle))} روز (${toPersianDigits(metrics.standardDaysCount)} روز استاندارد).`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {!currentCycle.isArchived ? (
              <button
                onClick={handleOpenArchiveModal}
                disabled={!canArchive}
                title={!canArchive ? `شرایط بایگانی: اتمام ${toPersianDigits(resolveCycleLengthDays(currentCycle))} روز، تسویه بدهی‌ها و صدور حکم دادگاه` : 'بایگانی و قفل رسمی این چرخه'}
                className="btn-contract-secondary px-3 py-1.5 radius-control font-bold flex items-center gap-1.5 text-micro whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5 text-role-muted" />
                <span>بایگانی چرخه</span>
              </button>
            ) : (
              <button
                onClick={handleOpenUnarchiveModal}
                className="btn-contract-secondary px-3 py-1.5 radius-control font-bold flex items-center gap-1.5 text-micro whitespace-nowrap shadow-subtle"
              >
                <Unlock className="w-3.5 h-3.5 text-role-secondary" />
                <span>خروج از بایگانی</span>
              </button>
            )}

            {onDeleteCycle && (
              <button
                onClick={handleDeleteCurrentCycle}
                className="btn-contract-danger-subtle px-2.5 py-1.5 radius-control font-bold flex items-center gap-1 text-micro whitespace-nowrap focus-ring-tactical"
                title="حذف این چرخه"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف</span>
              </button>
            )}
          </div>
        </div>

        {/* Feedback notice if any */}
        {archiveNotice && (
          <div className="bg-amber-subtle border border-amber-subtle text-amber radius-component p-2.5 text-xs font-medium flex items-center gap-2 animate-in fade-in">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber" />
            <span>{archiveNotice}</span>
          </div>
        )}

        {/* Verdict Summary & Progressive Accordion */}
        {verdict ? (
          <div className="space-y-3">
            {/* Executive Compact Verdict Strip */}
            <div className="surface-z0 border-standard radius-card p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-subtle">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-12 h-12 radius-component border border-amber-subtle bg-amber-subtle flex items-center justify-center shadow-subtle shrink-0 mt-0.5 sm:mt-0">
                  <span className="text-xl sm:text-2xl font-black text-amber font-mono tracking-tighter">
                    {verdict.grade}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <h4 className="text-xs sm:text-sm font-black text-role-primary leading-snug">
                      {verdict.verdict}
                    </h4>
                    <span className="text-micro bg-amber-subtle text-amber border border-amber-subtle px-2 py-0.5 radius-control font-mono shrink-0 whitespace-nowrap">
                      مهر دادگاه بوشیدو
                    </span>
                  </div>
                  <p className="text-micro text-role-secondary leading-relaxed">
                    {verdict.senseiNotes}
                  </p>
                </div>
              </div>

              {/* Toggle Deep Report Button */}
              <button
                type="button"
                onClick={() => setIsCourtDetailsOpen(!isCourtDetailsOpen)}
                className="btn-contract-secondary w-full sm:w-auto h-9 px-3.5 radius-component text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap shadow-subtle"
              >
                <span>{isCourtDetailsOpen ? 'بستن تحلیل' : 'مشاهده گزارش کامل'}</span>
                {isCourtDetailsOpen ? <ChevronUp className="w-4 h-4 text-role-muted" /> : <ChevronDown className="w-4 h-4 text-role-muted" />}
              </button>
            </div>

            {/* Expandable Deep Analysis (Progressive Disclosure) */}
            <AnimatePresence>
              {isCourtDetailsOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                  className="overflow-hidden space-y-3 pt-1"
                >
                  <div className="surface-z0 border-standard radius-card p-3.5 space-y-2">
                    <h4 className="text-xs font-bold text-amber flex items-center gap-1.5">
                      <Scroll className="w-3.5 h-3.5" />
                      <span>تحلیل سنسی بوشیدو:</span>
                    </h4>
                    <p className="text-xs text-role-secondary leading-relaxed">
                      {verdict.senseiNotes}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Strengths */}
                    <div className="bg-emerald-subtle border border-emerald-subtle radius-card p-3.5">
                      <h5 className="text-xs font-bold text-emerald flex items-center gap-1.5 mb-2">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>نقاط قوت و پیروزی‌ها</span>
                      </h5>
                      <ul className="space-y-1.5">
                        {verdict.strengths.map((s, idx) => (
                          <li key={idx} className="text-micro text-role-secondary flex items-start gap-1.5">
                            <span className="text-emerald font-bold">•</span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Weaknesses */}
                    <div className="bg-debt-subtle border border-debt-subtle radius-card p-3.5">
                      <h5 className="text-xs font-bold text-debt flex items-center gap-1.5 mb-2">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>آسیب‌پذیری‌ها و نقاط شکست</span>
                      </h5>
                      <ul className="space-y-1.5">
                        {verdict.weaknesses.map((w, idx) => (
                          <li key={idx} className="text-micro text-role-secondary flex items-start gap-1.5">
                            <span className="text-debt font-bold">•</span>
                            <span>{w}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {verdict.tacticalPlanForNextCycle && (
                    <div className="surface-z0 border-standard radius-card p-3.5 flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-role-muted shrink-0 mt-0.5" />
                      <div>
                        <span className="text-xs font-bold text-role-primary block mb-0.5">
                          استراتژی پیشنهادی برای چرخه بعدی:
                        </span>
                        <p className="text-micro text-role-secondary leading-relaxed">
                          {verdict.tacticalPlanForNextCycle}
                        </p>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : (
          <div className="surface-z0 border border-dashed border-standard radius-card p-4 sm:p-5 text-center space-y-1.5">
            <Award className="w-8 h-8 text-role-muted mx-auto" />
            <h4 className="text-xs sm:text-sm font-bold text-role-primary">
              هنوز حکمی برای این چرخه صادر نشده است
            </h4>
            <p className="text-micro text-role-secondary max-w-sm mx-auto">
              با کلیک روی «صدور حکم دادگاه»، کارنامه رسمی و تحلیل نقاط قوت/ضعف چرخه صادر می‌شود.
            </p>
          </div>
        )}
      </div>
    </>
  );
};
