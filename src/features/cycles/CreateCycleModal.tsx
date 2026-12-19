import React, { useMemo, useState, useRef, useEffect } from 'react';
import { JalaliDateInput } from '../../shared/components/form/JalaliDateInput';
import { CreateCycleInput, Cycle } from '../../../shared/types';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../shared/utils/logicalDayLock';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { findOverlappingCycle, defaultCycleStartDate } from '../../../shared/engine/cycleValidation';
import { isSampleCycle } from '../../../shared/engine/sampleData';
import { canEndCycleEarly, type CreateCyclePrefill } from '../../../shared/engine/cycleEnd';
import { readCreateCycleDraft, writeCreateCycleDraft } from './createCycleDraft';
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
} from '../../../shared/config/cycleConfig';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';
import { 
  Sparkles, 
  Target, 
  AlertTriangle, 
  X, 
  ShieldCheck,
  Swords,
  BookOpen
} from 'lucide-react';

import { Button, OptionButton, RowButton, TextArea, TextField } from '../../design-system';
const defaultCycleTitle = (days: number, ordinal: number) =>
  `چرخه نبرد ${toPersianDigits(days)} روزه (دوره ${toPersianDigits(ordinal)})`;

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
  /** Owner scope for the persisted draft (ADR-027 §4). */
  draftOwnerId?: string | null;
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
  onOpenDisciplineRules,
  draftOwnerId = null
}) => {
  const startDateInputRef = useRef<HTMLSelectElement>(null);
  const allowThirty = isFeatureEnabled(featureFlags, 'cycleLength30');

  const logicalToday = openLogicalTodayDate(nightOwlCutoffHour);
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
  /** Title and dates have defaults: shown on demand, never asked (ADR-027 §4). */
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [titleTouched, setTitleTouched] = useState(false);
  const [startTouched, setStartTouched] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setHydrated(false);
      return;
    }
    // Prefill (cycle-end «ادامه») is an explicit intent; otherwise the owner's draft comes back.
    const draft = prefill ? null : readCreateCycleDraft(draftOwnerId);
    const source = prefill ?? draft;
    const wantedLength = source?.lengthDays;
    const restoredLength = allowThirty && (wantedLength === 30 || wantedLength === 90)
      ? (wantedLength as CycleLengthDays)
      : null;
    if (restoredLength) setLengthDays(restoredLength);
    const days = restoredLength ?? (allowThirty ? lengthDays : DEFAULT_CYCLE_LENGTH_DAYS);
    const draftTitle = draft?.title?.trim() ? draft.title : null;
    setTitle(draftTitle ?? defaultCycleTitle(days, nonDemoCycles.length + 1));
    setTitleTouched(Boolean(draftTitle));
    // ADR-026 §3: never pre-fill a date that collides with an active cycle.
    setStartDate(draft?.startDate || defaultCycleStartDate(existingCycles, openLogicalTodayDate(nightOwlCutoffHour), days));
    setStartTouched(Boolean(draft?.startDate));
    setTargetTheme(source?.targetTheme ?? '');
    setCustomHabitTitle(source?.customHabitTitle ?? '');
    setCustomHabitSubtitle(source?.customHabitSubtitle ?? '');
    setCustomHabitBankId(source?.customHabitBankId ?? null);
    setDetailsOpen(false);
    setMeaningError(null);
    setOverlapError(null);
    setOverlapCycleId(null);
    setHabitError(null);
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset form when modal opens
  }, [isOpen, allowThirty, nightOwlCutoffHour, prefill, draftOwnerId]);

  // Persist every edit so closing, sign-in, 401 or a server rollback never loses input.
  useEffect(() => {
    if (!isOpen || !hydrated) return;
    writeCreateCycleDraft(draftOwnerId, {
      lengthDays,
      title: titleTouched ? title : null,
      startDate: startTouched ? startDate : null,
      targetTheme,
      customHabitTitle,
      customHabitSubtitle,
      customHabitBankId,
    });
  }, [
    isOpen,
    hydrated,
    draftOwnerId,
    lengthDays,
    title,
    titleTouched,
    startDate,
    startTouched,
    targetTheme,
    customHabitTitle,
    customHabitSubtitle,
    customHabitBankId,
  ]);

  const effectiveLength: CycleLengthDays = allowThirty ? lengthDays : DEFAULT_CYCLE_LENGTH_DAYS;
  const endDate = cycleEndDateFromStart(startDate, effectiveLength);

  const referenceMeaning = useMemo(() => {
    const trimmed = (previousMeaning || '').trim();
    return trimmed.length > 0 ? trimmed : null;
  }, [previousMeaning]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate) {
      setDetailsOpen(true);
      setTimeout(() => startDateInputRef.current?.focus(), 50);
      return;
    }
    const finalTitle = title.trim() || defaultCycleTitle(effectiveLength, nonDemoCycles.length + 1);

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
        canEndCycleEarly(overlappingCycle, openLogicalTodayDate(nightOwlCutoffHour)) ? overlappingCycle.id : null
      );
      setOverlapError(
        `تداخل تقویمی: بازه زمانی این چرخه (${formatPersianDate(proposedStart)} تا ${formatPersianDate(proposedEnd)}) با چرخه «${overlappingCycle.title}» (${formatPersianDate(overlappingCycle.startDate)} تا ${formatPersianDate(peerEnd)}) تداخل دارد.`
      );
      setDetailsOpen(true);
      setTimeout(() => {
        startDateInputRef.current?.focus();
      }, 50);
      return;
    }

    soundFX.playStandardDay();
    haptics.masterySuccess();
    onCreateCycle({
      title: finalTitle,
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
            <div className="flex items-center gap-4 ps-1 min-w-0">
              <div className="w-12 h-12 radius-control surface-z2 border-standard flex items-center justify-center text-role-primary shrink-0 shadow-raised">
                <Swords className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h3 id="create-cycle-title" className="text-lg font-bold text-role-primary flex items-center gap-2 truncate">
                  <span>شروع چرخه {toPersianDigits(effectiveLength)} روزه</span>
                </h3>
                <p id="create-cycle-description" className="text-xs text-role-secondary mt-0.5 leading-relaxed text-start">
                  {prefill
                    ? 'معنا و عادت پنجم از چرخهٔ قبل آمده؛ پیش از ساخت می‌توانی عوض کنی. روز خانه استاندارد جعلی نمی‌شود.'
                    : 'معنا یا چرایی چرخه، عادت پنجم و ریتم روزانه را روشن کن'}
                </p>
              </div>
            </div>

            <Button variant="ghost"
              type="button"
              onClick={onClose}
              className="w-11 h-11 min-w-11 min-h-11 flex items-center justify-center radius-control shrink-0 touch-manipulation focus-ring-tactical"
              title="بستن"
              aria-label="بستن"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="p-5 sm:p-7 space-y-4 sm:space-y-5 overflow-y-auto overscroll-contain flex-1 min-h-0">
              {overlapError && (
                <div 
                  id="create-cycle-overlap-error"
                  role="alert" 
                  aria-live="assertive"
                  className="bg-danger-subtle border border-danger-subtle text-danger radius-container p-4 text-xs font-semibold flex items-start gap-2"
                >
                  <span className="inline-flex h-[1lh] shrink-0 items-center"><AlertTriangle className="w-4 h-4 text-danger" aria-hidden="true" /></span>
                  <div className="space-y-2 min-w-0">
                    <span className="leading-relaxed block">{overlapError}</span>
                    {onRequestEarlyEnd && overlapCycleId ? (
                      <Button variant="secondary"
                        id="create-cycle-end-active-early-btn"
                        type="button"
                        onClick={() => onRequestEarlyEnd(overlapCycleId)}
                        className="min-h-11 px-3 radius-control-sm text-xs font-bold focus-ring-tactical"
                      >
                        پایان زودهنگام
                      </Button>
                    ) : null}
                  </div>
                </div>
              )}

              {allowThirty && (
                <div>
                  <span className="text-xs font-bold text-role-secondary block mb-2">طول چرخه:</span>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="طول چرخه">
                    {([90, 30] as const).map((days) => {
                      const active = effectiveLength === days;
                      return (
                        <OptionButton
                          key={days}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            setLengthDays(days);
                            if (!titleTouched) setTitle(defaultCycleTitle(days, nonDemoCycles.length + 1));
                            if (overlapError) setOverlapError(null);
                          }}
                          className="min-h-9 px-3 py-2 text-xs font-bold whitespace-nowrap inline-flex items-center justify-center focus-ring-tactical"
                        >
                          {toPersianDigits(days)} روز
                        </OptionButton>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                  <label htmlFor="create-cycle-theme-input" className="text-xs font-bold text-role-primary inline-flex items-center gap-2 leading-none">
                    <Target className="w-3.5 h-3.5 text-role-secondary" />
                    <span>معنا یا چرایی چرخه</span>
                  </label>
                  <span className="text-xs text-reward font-bold bg-reward-subtle border border-reward-subtle px-2 py-0.5 radius-pill whitespace-nowrap cursor-default select-none pointer-events-none">
                    ماموریت ویژه
                  </span>
                </div>
                <TextArea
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
                  
                />
                {meaningError && (
                  <p id="create-cycle-meaning-error" role="alert" className="text-xs text-danger leading-relaxed text-start mt-1">
                    {meaningError}
                  </p>
                )}
                <span id="create-cycle-theme-helper" className="text-xs text-role-muted mt-1 block leading-relaxed">
                  هر روز که یک قدم واقعی برای این معنا برداری، ماموریت ویژه را تیک بزن.
                </span>

                {referenceMeaning && (
                  <div className="mt-2 surface-z2 border-standard radius-container p-3 space-y-2">
                    <p className="text-xs text-role-secondary leading-relaxed text-start">
                      معنای چرخهٔ قبل (فقط مرجع؛ خودکار کپی نمی‌شود):
                    </p>
                    <p className="text-xs text-role-secondary leading-relaxed text-start">{referenceMeaning}</p>
                    <Button variant="ghost"
                      type="button"
                      onClick={() => {
                        setTargetTheme(referenceMeaning);
                        setMeaningError(null);
                      }}
                      className="min-h-9 text-xs font-bold px-3 py-2 radius-control-sm inline-flex items-center justify-center whitespace-nowrap focus-ring-tactical"
                    >
                      همین را ادامه می‌دهم
                    </Button>
                  </div>
                )}
              </div>

              <div className="surface-z2 border-standard radius-container p-4 space-y-2">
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
                  <p role="alert" className="text-xs text-danger leading-relaxed text-start">
                    {habitError}
                  </p>
                )}
              </div>

              <div id="create-cycle-details" className="surface-z2 border-standard radius-container">
                <RowButton
                  id="create-cycle-details-toggle"
                  type="button"
                  aria-expanded={detailsOpen}
                  aria-controls="create-cycle-details-panel"
                  onClick={() => setDetailsOpen((v) => !v)}
                  className="w-full min-h-11 px-4 py-3 flex items-center justify-between gap-3 text-start focus-ring-tactical radius-container"
                >
                  <span className="text-xs font-bold text-role-secondary">جزئیات</span>
                  <span className="text-xs text-role-muted truncate min-w-0">
                    {formatPersianDate(startDate)} تا {formatPersianDate(endDate)}
                  </span>
                </RowButton>
                <div id="create-cycle-details-panel" hidden={!detailsOpen} className="px-4 pb-4 space-y-4">
              <div>
                <label htmlFor="create-cycle-title-input" className="text-xs font-bold text-role-secondary block mb-2">
                  عنوان چرخه نبرد:
                </label>
                <TextField
                  id="create-cycle-title-input"
                  type="text"
                  value={title}
                  onChange={e => {
                    setTitle(e.target.value);
                    setTitleTouched(true);
                    if (overlapError) setOverlapError(null);
                  }}
                  placeholder="مثال: چرخه اول — تنظیم خواب و کار عمیق"
                  
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="create-cycle-start-date-input" className="text-xs font-bold text-role-secondary block mb-2">
                    تاریخ شروع چرخه:
                  </label>
                  <JalaliDateInput
                    ref={startDateInputRef}
                    id="create-cycle-start-date-input"
                    value={startDate}
                    invalid={Boolean(overlapError)}
                    describedBy={overlapError ? "create-cycle-overlap-error" : undefined}
                    onChange={iso => {
                      setStartDate(iso);
                      setStartTouched(true);
                      if (overlapError) setOverlapError(null);
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="create-cycle-end-date-output" className="text-xs font-bold text-role-muted block mb-2">
                    پایان دوره ({toPersianDigits(effectiveLength)} روزه):
                  </label>
                  <output 
                    id="create-cycle-end-date-output"
                    htmlFor="create-cycle-start-date-input"
                    className="w-full min-h-11 surface-z2 border-standard radius-control p-2 text-sm text-role-muted select-none flex items-center justify-between block"
                  >
                    <span>{formatPersianDate(endDate)}</span>
                    <span className="text-xs text-role-secondary font-sans font-bold">{toPersianDigits(effectiveLength)} روز</span>
                  </output>
                </div>
              </div>

                </div>
              </div>

              <div className="surface-z2 border-standard radius-container p-3 text-xs text-role-secondary flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 select-none pointer-events-none min-w-0">
                  <ShieldCheck className="w-4 h-4 text-role-secondary shrink-0" />
                  <span className="truncate">چهار عادت اصلی + عادت پنجم + ماموریت ویژه.</span>
                </div>
                <Button variant="link"
                  type="button"
                  onClick={() => {
                    if (onOpenDisciplineRules) {
                      onOpenDisciplineRules();
                    } else {
                      setIsRulesModalOpen(true);
                    }
                  }}
                  className="text-xs font-bold shrink-0 whitespace-nowrap self-end sm:self-auto focus-ring-tactical"
                >
                  <BookOpen className="w-3.5 h-3.5 text-role-secondary shrink-0" />
                  <span>راهنمای کوتاه قوانین</span>
                </Button>
              </div>
            </div>

            <div className="px-5 sm:px-7 py-4 surface-z3 border-t border-standard flex items-center justify-start gap-2 shrink-0">
              <Button variant="secondary"
                type="button"
                onClick={onClose}
                className="px-4 py-3 min-h-11 radius-control text-xs font-bold touch-manipulation focus-ring-tactical"
              >
                انصراف
              </Button>
              <Button variant="primary"
                id="create-cycle-submit-btn"
                type="submit"
                disabled={targetTheme.trim().length === 0}
                className="disabled:opacity-50 disabled:cursor-not-allowed px-6 py-3 min-h-11 radius-control text-xs font-bold shadow-raised flex items-center gap-2 touch-manipulation focus-ring-tactical"
              >
                <Sparkles className="w-4 h-4" />
                <span>شروع چرخه</span>
              </Button>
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
