import React, { useState, useRef } from 'react';
import { CreateCycleInput, Cycle } from '../../types';
import { getLogicalTodayDate, addDaysToDate, formatPersianDate } from '../../shared/utils/dateUtils';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { useBodyScrollLock } from '../../shared/hooks/useBodyScrollLock';
import { useModalAccessibility } from '../../shared/hooks/useModalAccessibility';
import { findOverlappingCycle } from '../../utils/cycleValidation';
import { DisciplineRulesModal } from '../court/DisciplineRulesModal';
import { CustomHabitFields } from '../habits/CustomHabitFields';
import { validateCustomHabitTitle } from '../habits/customHabitDefaults';
import { 
  Sparkles, 
  Target, 
  AlertTriangle, 
  X, 
  ShieldCheck,
  Swords,
  BookOpen
} from 'lucide-react';

interface CreateCycleModalProps {
  isOpen: boolean;
  existingCycles: Cycle[];
  onClose: () => void;
  onCreateCycle: (input: CreateCycleInput) => void;
  onOpenDisciplineRules?: () => void;
}

export const CreateCycleModal: React.FC<CreateCycleModalProps> = ({
  isOpen,
  existingCycles,
  onClose,
  onCreateCycle,
  onOpenDisciplineRules
}) => {
  useBodyScrollLock(isOpen);

  const { containerRef, handleBackdropClick, stopDialogPropagation } = useModalAccessibility<HTMLDivElement>({
    isOpen,
    onClose
  });

  const startDateInputRef = useRef<HTMLInputElement>(null);

  const logicalToday = getLogicalTodayDate();
  const nonDemoCycles = existingCycles.filter(c => c.id !== 'cycle-1' && !c.title.includes('(نمونه)'));
  const defaultTitle = `چرخه نبرد ۹۰ روزه (دوره ${toPersianDigits(nonDemoCycles.length + 1)})`;
  
  const [title, setTitle] = useState(defaultTitle);
  const [startDate, setStartDate] = useState(logicalToday);
  const [targetTheme, setTargetTheme] = useState('');
  const [customHabitTitle, setCustomHabitTitle] = useState('');
  const [customHabitSubtitle, setCustomHabitSubtitle] = useState('');
  const [habitError, setHabitError] = useState<string | null>(null);
  const [overlapError, setOverlapError] = useState<string | null>(null);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);

  if (!isOpen) return null;

  const endDate = addDaysToDate(startDate, 89);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate) return;

    const habitValidation = validateCustomHabitTitle(customHabitTitle);
    if (habitValidation) {
      soundFX.playWarning();
      haptics.warningAlert();
      setHabitError(habitValidation);
      return;
    }
    setHabitError(null);

    const proposedStart = startDate;
    const proposedEnd = endDate;

    // Check for overlap against existing non-demo cycles
    const overlappingCycle = findOverlappingCycle(proposedStart, proposedEnd, existingCycles);

    if (overlappingCycle) {
      soundFX.playWarning();
      haptics.warningAlert();
      setOverlapError(
        `تداخل تقویمی: بازه زمانی این چرخه (${formatPersianDate(proposedStart)} تا ${formatPersianDate(proposedEnd)}) با چرخه «${overlappingCycle.title}» (${formatPersianDate(overlappingCycle.startDate)} تا ${formatPersianDate(overlappingCycle.endDate || addDaysToDate(overlappingCycle.startDate, 89))}) تداخل دارد.`
      );
      // Move focus to start date input so user can immediately correct the date
      setTimeout(() => {
        startDateInputRef.current?.focus();
      }, 50);
      return;
    }

    soundFX.playStandardDay();
    haptics.masterySuccess();
    onCreateCycle({
      title: title.trim(),
      startDate,
      targetTheme: targetTheme.trim() || 'انضباط پایدار و تمرکز روی یک هدف واقعی',
      customHabitTitle: customHabitTitle.trim() || undefined,
      customHabitSubtitle: customHabitSubtitle.trim() || undefined,
    });
    onClose();
  };

  return (
    <>
      <div 
        className="fixed inset-0 z-50 surface-backdrop-modal backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-4 pt-safe overscroll-contain overflow-y-auto modal-overlay-resilient"
        dir="rtl"
        onClick={handleBackdropClick}
      >
        <div 
          ref={containerRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-cycle-title"
          aria-describedby="create-cycle-description"
          tabIndex={-1}
          className="surface-z3 border-standard radius-modal w-full max-w-lg shadow-subtle animate-in zoom-in-95 motion-reduce:animate-none motion-fast relative my-auto focus:outline-none modal-dialog-resilient overflow-hidden flex flex-col"
          onClick={stopDialogPropagation}
        >
          {/* Modal Header */}
          <div className="px-5 sm:px-7 py-4 border-b border-standard flex items-center justify-between surface-z3 shrink-0 relative">
            <div className="flex items-center gap-3.5 pr-1 min-w-0">
              <div className="w-12 h-12 radius-component bg-amber-subtle border border-amber-subtle flex items-center justify-center text-amber shrink-0 shadow-subtle">
                <Swords className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h3 id="create-cycle-title" className="text-base sm:text-lg font-black text-role-primary flex items-center gap-2 truncate">
                  <span>شروع چرخه ۹۰ روزه</span>
                </h3>
                <p id="create-cycle-description" className="text-xs text-role-secondary mt-0.5 truncate">
                  هدف، عادت پنجم و ریتم روزانه را روشن کن
                </p>
              </div>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="btn-contract-ghost w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center radius-component shrink-0 touch-manipulation focus-ring-tactical"
              title="بستن"
              aria-label="بستن"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Cycle Form */}
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {/* Scrollable Form Body */}
            <div className="p-5 sm:p-7 space-y-4 sm:space-y-5 overflow-y-auto overscroll-contain flex-1 min-h-0">
              {/* Overlap Error Alert if any */}
              {overlapError && (
                <div 
                  id="create-cycle-overlap-error"
                  role="alert" 
                  aria-live="assertive"
                  className="bg-debt-subtle border border-debt-subtle text-debt radius-card p-3.5 text-xs font-medium flex items-start gap-2.5 animate-in fade-in motion-reduce:animate-none"
                >
                  <AlertTriangle className="w-4 h-4 text-debt shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{overlapError}</span>
                </div>
              )}

              <div>
                <label htmlFor="create-cycle-title-input" className="text-xs font-bold text-role-secondary block mb-1.5">
                  عنوان چرخه نبرد:
                </label>
                <input
                  id="create-cycle-title-input"
                  type="text"
                  value={title}
                  onChange={e => {
                    setTitle(e.target.value);
                    if (overlapError) setOverlapError(null);
                  }}
                  placeholder="مثال: چرخه اول — تسلط بر سحرخیزی و کار عمیق"
                  required
                  className="w-full surface-z2 border-standard focus:border-standard focus-ring-neutral radius-component p-3 text-xs sm:text-sm text-role-primary focus:outline-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="create-cycle-start-date-input" className="text-xs font-bold text-role-secondary block mb-1.5">
                    تاریخ شروع چرخه:
                  </label>
                  <input
                    ref={startDateInputRef}
                    id="create-cycle-start-date-input"
                    type="date"
                    value={startDate}
                    aria-invalid={Boolean(overlapError)}
                    aria-describedby={overlapError ? "create-cycle-overlap-error create-cycle-start-date-helper" : "create-cycle-start-date-helper"}
                    onChange={e => {
                      setStartDate(e.target.value);
                      if (overlapError) setOverlapError(null);
                    }}
                    required
                    className={`w-full surface-z2 border ${overlapError ? 'border-debt' : 'border-standard'} focus:border-standard focus-ring-neutral radius-component p-2.5 text-xs sm:text-sm text-role-primary font-mono focus:outline-none transition-colors text-right`}
                  />
                  <span id="create-cycle-start-date-helper" className="text-[10px] text-role-muted mt-1 block">
                    معادل: {formatPersianDate(startDate)}
                  </span>
                </div>

                <div>
                  <label htmlFor="create-cycle-end-date-output" className="text-xs font-bold text-role-muted block mb-1.5">
                    پایان دوره ({toPersianDigits(90)} روزه):
                  </label>
                  <output 
                    id="create-cycle-end-date-output"
                    htmlFor="create-cycle-start-date-input"
                    aria-describedby="create-cycle-end-date-helper"
                    className="w-full surface-z2 border-standard radius-component p-2.5 text-xs sm:text-sm text-role-muted font-mono select-none flex items-center justify-between block"
                  >
                    <span>{endDate}</span>
                    <span className="text-[10px] text-amber font-sans font-bold">{toPersianDigits(90)} روز</span>
                  </output>
                  <span id="create-cycle-end-date-helper" className="text-[10px] text-role-muted mt-1 block">
                    معادل: {formatPersianDate(endDate)}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="create-cycle-theme-input" className="text-xs font-bold text-role-primary flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-amber" />
                    <span>هدف اصلی این چرخه</span>
                  </label>
                  <span className="text-[10px] text-amber font-bold bg-amber-subtle border border-amber-subtle px-1.5 py-0.5 radius-capsule whitespace-nowrap">
                    ماموریت ویژه
                  </span>
                </div>
                <textarea
                  id="create-cycle-theme-input"
                  value={targetTheme}
                  onChange={e => setTargetTheme(e.target.value)}
                  rows={2}
                  placeholder="مثال: ثبات سحرخیزی و اتمام یک پروژه اصلی"
                  className="w-full surface-z2 border-standard focus:border-standard focus-ring-neutral radius-component p-3 text-xs sm:text-sm text-role-primary focus:outline-none transition-colors resize-none leading-relaxed"
                />
                <span className="text-[11px] text-role-muted mt-1 block leading-relaxed">
                  هر روز که یک قدم واقعی برای این هدف برداری، ماموریت ویژه را تیک بزن.
                </span>
              </div>

              <div className="surface-z2 border-standard radius-card p-3.5 space-y-2">
                <CustomHabitFields
                  idPrefix="create-cycle-habit"
                  title={customHabitTitle}
                  subtitle={customHabitSubtitle}
                  onTitleChange={(value) => {
                    setCustomHabitTitle(value);
                    if (habitError) setHabitError(null);
                  }}
                  onSubtitleChange={setCustomHabitSubtitle}
                  onUseDefault={() => {
                    setCustomHabitTitle('');
                    setCustomHabitSubtitle('');
                    setHabitError(null);
                  }}
                />
                {habitError && (
                  <p role="alert" className="text-[11px] text-debt leading-relaxed text-right">
                    {habitError}
                  </p>
                )}
              </div>

              <div className="surface-z2 border-standard radius-card p-3 text-[11px] text-role-secondary flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 select-none pointer-events-none min-w-0">
                  <ShieldCheck className="w-4 h-4 text-emerald shrink-0" />
                  <span className="truncate">چهار عادت اصلی + عادت پنجم + ماموریت ویژه.</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenDisciplineRules) {
                      onOpenDisciplineRules();
                    } else {
                      setIsRulesModalOpen(true);
                    }
                  }}
                  className="text-amber hover:underline text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap self-end sm:self-auto focus-ring-tactical py-1 px-1.5 radius-control transition-colors hover:surface-z3"
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber shrink-0" />
                  <span>راهنمای کوتاه قوانین</span>
                </button>
              </div>
            </div>

            {/* Action Buttons Sticky/Pinned Footer */}
            <div className="px-5 sm:px-7 py-3.5 sm:py-4 surface-z3 border-t border-standard flex items-center justify-start gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="btn-contract-secondary px-4 py-2.5 min-h-[44px] radius-component text-xs font-bold touch-manipulation focus-ring-tactical"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="btn-contract-primary px-6 py-2.5 min-h-[44px] radius-component text-xs font-bold shadow-subtle flex items-center gap-1.5 touch-manipulation focus-ring-tactical"
              >
                <Sparkles className="w-4 h-4" />
                <span>شروع چرخه</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Internal Discipline Rules Modal */}
      {isRulesModalOpen && (
        <DisciplineRulesModal
          isOpen={isRulesModalOpen}
          onClose={() => setIsRulesModalOpen(false)}
        />
      )}
    </>
  );
};
