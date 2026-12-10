import React, { useMemo, useState, useRef, useEffect } from 'react';
import { CreateCycleInput, Cycle } from '../../types';
import { getLogicalTodayDate, formatPersianDate } from '../../shared/utils/dateUtils';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { findOverlappingCycle, defaultCycleStartDate } from '../../utils/cycleValidation';
import { isSampleCycle } from '../../engine/sampleData';
import { canEndCycleEarly, type CreateCyclePrefill } from '../../engine/cycleEnd';
import { DisciplineRulesModal } from '../court/DisciplineRulesModal';
import { CustomHabitFields } from '../habits/CustomHabitFields';
import { validateCustomHabitTitle } from '../habits/customHabitDefaults';
import { HomeFifthHabitBankPicker } from '../goals/HomeFifthHabitBankPicker';
import {
  cycleEndDateFromStart,
  DEFAULT_CYCLE_LENGTH_DAYS,
  isValidCycleMeaning,
  resolveCycleLengthDays,
  SAMPLE_MEANING_EXAMPLES,
  type CycleLengthDays,
} from '../../config/cycleConfig';
import { isFeatureEnabled, type FeatureFlags } from '../../config/featureFlags';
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
  nightOwlCutoffHour?: number;
  featureFlags?: FeatureFlags | null;
  /** Previous cycle meaning shown as read-only reference (never silent-copied). */
  previousMeaning?: string | null;
  /** Cycle-end review «ادامه» (ADR-025): same meaning and 5th habit; dates stay the form's own. */
  prefill?: CreateCyclePrefill | null;
  /** Overlap error action (ADR-023 §4): opens the early-end confirmation for the overlapping cycle. */
  onRequestEarlyEnd?: (cycleId: string) => void;
  onClose: () => void;
  onCreateCycle: (input: CreateCycleInput) => void;
  onOpenDisciplineRules?: () => void;
}

export const CreateCycleModal: React.FC<CreateCycleModalProps> = ({
  isOpen,
  existingCycles,
  nightOwlCutoffHour = 4,
  featureFlags = null,
  previousMeaning = null,
  prefill = null,
  onRequestEarlyEnd,
  onClose,
  onCreateCycle,
  onOpenDisciplineRules
}) => {
  const startDateInputRef = useRef<HTMLInputElement>(null);
  const allowThirty = isFeatureEnabled(featureFlags, 'cycleLength30');

  const logicalToday = getLogicalTodayDate(nightOwlCutoffHour);
  const nonDemoCycles = existingCycles.filter(c => !isSampleCycle(c));
  
  const [lengthDays, setLengthDays] = useState<CycleLengthDays>(DEFAULT_CYCLE_LENGTH_DAYS);
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(logicalToday);
  const [targetTheme, setTargetTheme] = useState('');
  const [customHabitTitle, setCustomHabitTitle] = useState('');
  const [customHabitSubtitle, setCustomHabitSubtitle] = useState('');
  const [customHabitBankId, setCustomHabitBankId] = useState<string | null>(null);
  const [habitError, setHabitError] = useState<string | null>(null);
  const [meaningError, setMeaningError] = useState<string | null>(null);
  const [overlapError, setOverlapError] = useState<string | null>(null);
  const [overlapCycleId, setOverlapCycleId] = useState<string | null>(null);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const prefillLength = prefill && allowThirty && (prefill.lengthDays === 30 || prefill.lengthDays === 90)
      ? (prefill.lengthDays as CycleLengthDays)
      : null;
    if (prefillLength) setLengthDays(prefillLength);
    const days = prefillLength ?? (allowThirty ? lengthDays : DEFAULT_CYCLE_LENGTH_DAYS);
    setTitle(`چرخه نبرد ${toPersianDigits(days)} روزه (دوره ${toPersianDigits(nonDemoCycles.length + 1)})`);
    // ADR-026 §3: never pre-fill a date that collides with an active cycle.
    setStartDate(defaultCycleStartDate(existingCycles, getLogicalTodayDate(nightOwlCutoffHour), days));
    setTargetTheme(prefill?.targetTheme ?? '');
    setCustomHabitTitle(prefill?.customHabitTitle ?? '');
    setCustomHabitSubtitle(prefill?.customHabitSubtitle ?? '');
    setCustomHabitBankId(prefill?.customHabitBankId ?? null);
    setMeaningError(null);
    setOverlapError(null);
    setOverlapCycleId(null);
    setHabitError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset form when modal opens
  }, [isOpen, allowThirty, nightOwlCutoffHour, prefill]);

  const effectiveLength: CycleLengthDays = allowThirty ? lengthDays : DEFAULT_CYCLE_LENGTH_DAYS;
  const endDate = cycleEndDateFromStart(startDate, effectiveLength);

  const referenceMeaning = useMemo(() => {
    const trimmed = (previousMeaning || '').trim();
    return trimmed.length > 0 ? trimmed : null;
  }, [previousMeaning]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !startDate) return;

    if (!isValidCycleMeaning(targetTheme)) {
      soundFX.playWarning();
      haptics.warningAlert();
      setMeaningError('معنا یا چرایی چرخه باید حداقل ۳ نویسهٔ غیر فاصله باشد.');
      return;
    }
    setMeaningError(null);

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

    const overlappingCycle = findOverlappingCycle(proposedStart, proposedEnd, existingCycles);

    if (overlappingCycle) {
      soundFX.playWarning();
      haptics.warningAlert();
      const peerEnd =
        overlappingCycle.endDate ||
        cycleEndDateFromStart(
          overlappingCycle.startDate,
          resolveCycleLengthDays(overlappingCycle)
        );
      setOverlapCycleId(
        canEndCycleEarly(overlappingCycle, getLogicalTodayDate(nightOwlCutoffHour)) ? overlappingCycle.id : null
      );
      setOverlapError(
        `تداخل تقویمی: بازه زمانی این چرخه (${formatPersianDate(proposedStart)} تا ${formatPersianDate(proposedEnd)}) با چرخه «${overlappingCycle.title}» (${formatPersianDate(overlappingCycle.startDate)} تا ${formatPersianDate(peerEnd)}) تداخل دارد.`
      );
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
      targetTheme: targetTheme.trim(),
      lengthDays: effectiveLength,
      meaningSource: 'user',
      customHabitTitle: customHabitTitle.trim() || undefined,
      customHabitSubtitle: customHabitSubtitle.trim() || undefined,
      customHabitBankId: customHabitBankId || null,
    });
    onClose();
  };

  return (
    <>
      <Dialog
        open={isOpen}
        onClose={onClose}
        size="lg"
        titleId="create-cycle-title"
        descriptionId="create-cycle-description"
        panelClassName="overflow-hidden"
      >
          <div className="px-5 sm:px-7 py-4 border-b border-standard flex items-center justify-between surface-z3 shrink-0 relative">
            <div className="flex items-center gap-3.5 pr-1 min-w-0">
              <div className="w-12 h-12 radius-component bg-crimson-subtle border border-crimson-subtle flex items-center justify-center text-crimson shrink-0 shadow-subtle">
                <Swords className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h3 id="create-cycle-title" className="text-base sm:text-lg font-black text-role-primary flex items-center gap-2 truncate">
                  <span>شروع چرخه {toPersianDigits(effectiveLength)} روزه</span>
                </h3>
                <p id="create-cycle-description" className="text-xs text-role-secondary mt-0.5 leading-relaxed text-right">
                  معنا یا چرایی چرخه، عادت پنجم و ریتم روزانه را روشن کن
                </p>
              </div>
            </div>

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

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="p-5 sm:p-7 space-y-4 sm:space-y-5 overflow-y-auto overscroll-contain flex-1 min-h-0">
              {overlapError && (
                <div 
                  id="create-cycle-overlap-error"
                  role="alert" 
                  aria-live="assertive"
                  className="bg-alert-subtle border border-alert-subtle text-alert radius-card p-3.5 text-xs font-medium flex items-start gap-2.5"
                >
                  <AlertTriangle className="w-4 h-4 text-alert shrink-0 mt-0.5" />
                  <div className="space-y-2 min-w-0">
                    <span className="leading-relaxed block">{overlapError}</span>
                    {onRequestEarlyEnd && overlapCycleId ? (
                      <button
                        id="create-cycle-end-active-early-btn"
                        type="button"
                        onClick={() => onRequestEarlyEnd(overlapCycleId)}
                        className="btn-contract-secondary min-h-[44px] px-3 radius-control text-xs font-bold focus-ring-tactical"
                      >
                        پایان زودهنگام
                      </button>
                    ) : null}
                  </div>
                </div>
              )}

              {allowThirty && (
                <div>
                  <span className="text-xs font-bold text-role-secondary block mb-1.5">طول چرخه:</span>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="طول چرخه">
                    {([90, 30] as const).map((days) => {
                      const active = effectiveLength === days;
                      return (
                        <button
                          key={days}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            setLengthDays(days);
                            setTitle(`چرخه نبرد ${toPersianDigits(days)} روزه (دوره ${toPersianDigits(nonDemoCycles.length + 1)})`);
                            if (overlapError) setOverlapError(null);
                          }}
                          className={`min-h-[36px] px-3 py-1.5 radius-control text-xs font-bold whitespace-nowrap inline-flex items-center justify-center border transition-colors focus-ring-tactical ${
                            active
                              ? 'bg-amber-subtle border-amber-subtle text-amber'
                              : 'surface-z2 border-standard text-role-secondary cursor-pointer'
                          }`}
                        >
                          {toPersianDigits(days)} روز
                        </button>
                      );
                    })}
                  </div>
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
                  placeholder="مثال: چرخه اول — تنظیم خواب و کار عمیق"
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
                    className={`w-full surface-z2 border ${overlapError ? 'border-alert' : 'border-standard'} focus:border-standard focus-ring-neutral radius-component p-2.5 text-xs sm:text-sm text-role-primary font-mono focus:outline-none transition-colors text-right`}
                  />
                  <span id="create-cycle-start-date-helper" className="text-[10px] text-role-muted mt-1 block">
                    معادل: {formatPersianDate(startDate)}
                  </span>
                </div>

                <div>
                  <label htmlFor="create-cycle-end-date-output" className="text-xs font-bold text-role-muted block mb-1.5">
                    پایان دوره ({toPersianDigits(effectiveLength)} روزه):
                  </label>
                  <output 
                    id="create-cycle-end-date-output"
                    htmlFor="create-cycle-start-date-input"
                    aria-describedby="create-cycle-end-date-helper"
                    className="w-full surface-z2 border-standard radius-component p-2.5 text-xs sm:text-sm text-role-muted font-mono select-none flex items-center justify-between block"
                  >
                    <span>{endDate}</span>
                    <span className="text-[10px] text-role-secondary font-sans font-bold">{toPersianDigits(effectiveLength)} روز</span>
                  </output>
                  <span id="create-cycle-end-date-helper" className="text-[10px] text-role-muted mt-1 block">
                    معادل: {formatPersianDate(endDate)}
                  </span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
                  <label htmlFor="create-cycle-theme-input" className="text-xs font-bold text-role-primary inline-flex items-center gap-1.5 leading-none">
                    <Target className="w-3.5 h-3.5 text-role-secondary" />
                    <span>معنا یا چرایی چرخه</span>
                  </label>
                  <span className="text-[10px] text-amber font-bold bg-amber-subtle border border-amber-subtle px-1.5 py-0.5 radius-capsule whitespace-nowrap cursor-default select-none pointer-events-none">
                    ماموریت ویژه
                  </span>
                </div>
                <textarea
                  id="create-cycle-theme-input"
                  value={targetTheme}
                  onChange={e => {
                    setTargetTheme(e.target.value);
                    if (meaningError) setMeaningError(null);
                  }}
                  rows={2}
                  required
                  aria-invalid={Boolean(meaningError)}
                  aria-describedby={meaningError ? 'create-cycle-meaning-error create-cycle-theme-helper' : 'create-cycle-theme-helper'}
                  placeholder={`مثال: ${SAMPLE_MEANING_EXAMPLES[1]}`}
                  className={`w-full surface-z2 border ${meaningError ? 'border-alert' : 'border-standard'} focus:border-standard focus-ring-neutral radius-component p-3 text-xs sm:text-sm text-role-primary focus:outline-none transition-colors resize-none leading-relaxed`}
                />
                {meaningError && (
                  <p id="create-cycle-meaning-error" role="alert" className="text-[11px] text-alert leading-relaxed text-right mt-1">
                    {meaningError}
                  </p>
                )}
                <span id="create-cycle-theme-helper" className="text-[11px] text-role-muted mt-1 block leading-relaxed">
                  هر روز که یک قدم واقعی برای این معنا برداری، ماموریت ویژه را تیک بزن.
                </span>

                {referenceMeaning && (
                  <div className="mt-2.5 surface-z2 border-standard radius-card p-3 space-y-2">
                    <p className="text-[11px] text-role-secondary leading-relaxed text-right">
                      معنای چرخهٔ قبل (فقط مرجع؛ خودکار کپی نمی‌شود):
                    </p>
                    <p className="text-xs text-zinc-300 leading-relaxed text-right">{referenceMeaning}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setTargetTheme(referenceMeaning);
                        setMeaningError(null);
                      }}
                      className="btn-contract-ghost min-h-[36px] text-xs font-bold px-3 py-1.5 radius-control inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
                    >
                      همین را ادامه می‌دهم
                    </button>
                  </div>
                )}
              </div>

              <div className="surface-z2 border-standard radius-card p-3.5 space-y-2">
                <CustomHabitFields
                  idPrefix="create-cycle-habit"
                  title={customHabitTitle}
                  subtitle={customHabitSubtitle}
                  onTitleChange={(value) => {
                    setCustomHabitTitle(value);
                    setCustomHabitBankId(null);
                    if (habitError) setHabitError(null);
                  }}
                  onSubtitleChange={setCustomHabitSubtitle}
                  onUseDefault={() => {
                    setCustomHabitTitle('');
                    setCustomHabitSubtitle('');
                    setCustomHabitBankId(null);
                    setHabitError(null);
                  }}
                />
                <HomeFifthHabitBankPicker
                  featureFlags={featureFlags}
                  selectedBankItemId={customHabitBankId}
                  onPick={(item) => {
                    setCustomHabitTitle(item.titleFa);
                    setCustomHabitSubtitle(item.doneFa);
                    setCustomHabitBankId(item.id);
                    setHabitError(null);
                  }}
                />
                {habitError && (
                  <p role="alert" className="text-[11px] text-alert leading-relaxed text-right">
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
                  className="text-role-primary hover:underline text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap self-end sm:self-auto focus-ring-tactical py-1 px-1.5 radius-control transition-colors hover:surface-z3"
                >
                  <BookOpen className="w-3.5 h-3.5 text-role-secondary shrink-0" />
                  <span>راهنمای کوتاه قوانین</span>
                </button>
              </div>
            </div>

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
      </Dialog>

      <DisciplineRulesModal
        isOpen={isRulesModalOpen}
        onClose={() => setIsRulesModalOpen(false)}
      />
    </>
  );
};
