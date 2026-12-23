import React, { useMemo, useState, useRef, useEffect } from 'react';
import { JalaliDateInput } from '../../shared/components/form/JalaliDateInput';
import { CreateCycleInput, Cycle } from '../../../shared/types';
import { SEASON_DAYS, SEASON_MONTH_DAYS } from '../../../shared/engine/seasonMonths';
import { DEFAULT_NIGHT_OWL_CUTOFF_HOUR, daysBetween, formatPersianDate } from '../../../shared/utils/dateUtils';
import { openLogicalTodayDate } from '../../shared/utils/logicalDayLock';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../utils/audioEffects';
import { haptics } from '../../utils/haptics';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { findOverlappingCycle, defaultCycleStartDate } from '../../../shared/engine/cycleValidation';
import {
  earliestSeasonStartDate,
  latestSeasonStartDate,
  SEASON_START_TOO_EARLY_FA,
  SEASON_START_TOO_LATE_FA,
} from '../../../shared/engine/dayEditWindow';
import { isSampleCycle } from '../../../shared/engine/sampleData';
import { judgeSharedStart, SHARED_START_PAST_FA } from '../../../shared/engine/sharedStart';
import { canEndCycleEarly, type CreateCyclePrefill } from '../../../shared/engine/cycleEnd';
import { readCreateCycleDraft, writeCreateCycleDraft } from './createCycleDraft';
import { MissionField } from '../goals/MissionField';
import { emptyMission, missionTextIssue, type MissionDraft } from '../goals/missionGoal';
import { DisciplineRulesModal } from '../court/DisciplineRulesModal';
import {
  cycleEndDateFromStart,
  isValidCycleMeaning,
  resolveCycleLengthDays,
  SAMPLE_MEANING_EXAMPLES,
  MEANING_SUGGESTIONS,
} from '../../../shared/config/cycleConfig';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';
import { 
  Sparkles, 
  Target, 
  AlertTriangle, 
  X, 
  ShieldCheck,
  Flag,
  BookOpen
} from 'lucide-react';

import { Button, OptionButton, RowButton, TextArea, TextField, Badge, Card, DialogHeader, DialogActions } from '../../design-system';
const defaultCycleTitle = (ordinal: number) => `فصل ${toPersianDigits(ordinal)}`;

interface CreateCycleModalProps {
  isOpen: boolean;
  existingCycles: Cycle[];
  nightOwlCutoffHour?: number;
  featureFlags?: FeatureFlags | null;
  /** Previous cycle meaning shown as read-only reference (never silent-copied). */
  previousMeaning?: string | null;
  /** Cycle-end review «ادامه» (ADR-025): same meaning and 5th habit; dates stay the form's own. */
  prefill?: CreateCyclePrefill | null;
  /** «ادامه»: the previous season's one mission, offered again (missionGoal.ts). */
  missionPrefill?: MissionDraft | null;
  /** The date a shared start link brought (ADR-052 §۷); a season's own prefill or draft date wins. */
  sharedStartDate?: string | null;
  /** Overlap error action (ADR-023 §4): opens the early-end confirmation for the overlapping cycle. */
  onRequestEarlyEnd?: (cycleId: string) => void;
  onClose: () => void;
  onCreateCycle: (input: CreateCycleInput) => void;
  onOpenDisciplineRules?: () => void;
  /** Owner scope for the persisted draft (ADR-027 §4). */
  draftOwnerId?: string | null;
  /** Last open day of a season starting on this date, and the sentence that says why (src/app). */
  describeOpening: (startDate: string) => { endDate: string; termsFa: string };
}

export const CreateCycleModal: React.FC<CreateCycleModalProps> = ({
  isOpen,
  existingCycles,
  nightOwlCutoffHour = DEFAULT_NIGHT_OWL_CUTOFF_HOUR,
  featureFlags = null,
  previousMeaning = null,
  prefill = null,
  missionPrefill = null,
  sharedStartDate = null,
  onRequestEarlyEnd,
  onClose,
  onCreateCycle,
  onOpenDisciplineRules,
  draftOwnerId = null,
  describeOpening
}) => {
  const startDateInputRef = useRef<HTMLSelectElement>(null);
  const missionsOn = isFeatureEnabled(featureFlags, 'goals');

  const logicalToday = openLogicalTodayDate(nightOwlCutoffHour);
  const nonDemoCycles = existingCycles.filter(c => !isSampleCycle(c));
  
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(logicalToday);
  const [targetTheme, setTargetTheme] = useState('');
  const [mission, setMission] = useState<MissionDraft>(emptyMission);
  const [missionError, setMissionError] = useState<string | null>(null);
  const [meaningError, setMeaningError] = useState<string | null>(null);
  const [overlapError, setOverlapError] = useState<string | null>(null);
  const [overlapCycleId, setOverlapCycleId] = useState<string | null>(null);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);
  /** Title and dates have defaults: shown on demand, never asked (ADR-027 §4). */
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [titleTouched, setTitleTouched] = useState(false);
  const [startTouched, setStartTouched] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [sharedStartPassed, setSharedStartPassed] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setHydrated(false);
      return;
    }
    // Prefill (cycle-end «ادامه») is an explicit intent; otherwise the owner's draft comes back.
    const draft = prefill ? null : readCreateCycleDraft(draftOwnerId);
    const source = prefill ?? draft;
    const draftTitle = draft?.title?.trim() ? draft.title : null;
    setTitle(draftTitle ?? defaultCycleTitle(nonDemoCycles.length + 1));
    setTitleTouched(Boolean(draftTitle));
    // ADR-026 §3: never pre-fill a date that collides with an active cycle.
    const today = openLogicalTodayDate(nightOwlCutoffHour);
    const shared = prefill || draft?.startDate ? null : judgeSharedStart(sharedStartDate, today, existingCycles);
    setStartDate(draft?.startDate || shared?.startDate || defaultCycleStartDate(existingCycles, today, SEASON_MONTH_DAYS));
    setSharedStartPassed(shared?.passed ?? false);
    setStartTouched(Boolean(draft?.startDate));
    setTargetTheme(source?.targetTheme ?? '');
    const openingMission = prefill ? missionPrefill : draft?.mission;
    setMission(
      openingMission
        ? { text: openingMission.text, daysOfWeek: [...openingMission.daysOfWeek] }
        : emptyMission()
    );
    setMissionError(null);
    setDetailsOpen(false);
    setMeaningError(null);
    setOverlapError(null);
    setOverlapCycleId(null);
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset form when modal opens
  }, [isOpen, nightOwlCutoffHour, prefill, draftOwnerId]);

  // Persist every edit so closing, sign-in, 401 or a server rollback never loses input.
  useEffect(() => {
    if (!isOpen || !hydrated) return;
    writeCreateCycleDraft(draftOwnerId, {
      title: titleTouched ? title : null,
      startDate: startTouched ? startDate : null,
      targetTheme,
      mission,
    });
  }, [
    isOpen,
    hydrated,
    draftOwnerId,
    title,
    titleTouched,
    startDate,
    startTouched,
    targetTheme,
    mission,
  ]);

  // The open part of the season; the server decides it again with the same function.
  const opening = startDate ? describeOpening(startDate) : null;
  const endDate = opening?.endDate ?? startDate;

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
    const finalTitle = title.trim() || defaultCycleTitle(nonDemoCycles.length + 1);

    if (!isValidCycleMeaning(targetTheme)) {
      soundFX.playWarning();
      haptics.warningAlert();
      setMeaningError('معنا یا چرایی فصل باید حداقل ۳ نویسهٔ غیر فاصله باشد.');
      return;
    }
    setMeaningError(null);

    const missionIssue = missionsOn ? missionTextIssue(mission.text) : null;
    if (missionIssue) {
      soundFX.playWarning();
      haptics.warningAlert();
      setMissionError(missionIssue);
      document.getElementById('create-cycle-mission-input')?.focus();
      return;
    }
    setMissionError(null);

    // ت۶: never start on days that can no longer be logged (same floor as the late-log window).
    // ADR-044: and not parked in the far future. The server judges both with the same functions.
    const judgedToday = openLogicalTodayDate(nightOwlCutoffHour);
    const tooEarly = startDate < earliestSeasonStartDate(judgedToday);
    if (tooEarly || startDate > latestSeasonStartDate(judgedToday, existingCycles)) {
      soundFX.playWarning();
      haptics.warningAlert();
      setOverlapCycleId(null);
      setOverlapError(tooEarly ? SEASON_START_TOO_EARLY_FA : SEASON_START_TOO_LATE_FA);
      setDetailsOpen(true);
      setTimeout(() => startDateInputRef.current?.focus(), 50);
      return;
    }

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
        `تداخل تقویمی: بازه زمانی این فصل (${formatPersianDate(proposedStart)} تا ${formatPersianDate(proposedEnd)}) با فصل «${overlappingCycle.title}» (${formatPersianDate(overlappingCycle.startDate)} تا ${formatPersianDate(peerEnd)}) تداخل دارد.`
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
      meaningSource: 'user',
      ...(missionsOn && mission.text.trim()
        ? { mission: { text: mission.text.trim(), daysOfWeek: mission.daysOfWeek } }
        : {}),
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
          <DialogHeader
            titleId="create-cycle-title"
            title="شروع فصل"
            icon={<Flag aria-hidden="true" />}
            descriptionId="create-cycle-description"
            description={
              prefill && missionPrefill
                ? 'معنا و مأموریت از فصل قبل آمده‌اند؛ پیش از ساخت می‌توانی عوضشان کنی.'
                : prefill
                ? 'معنا از فصل قبل آمده؛ پیش از ساخت می‌توانی عوضش کنی.'
                : 'چهار پایه ثابت‌اند؛ فقط معنا لازم است.'
            }
            trailing={
              <Button variant="icon" type="button" onClick={onClose} title="بستن" aria-label="بستن">
                <X className="w-5 h-5" aria-hidden="true" />
              </Button>
            }
          />

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
            <div className="ds-panel-body flex-1 space-y-4">
              {overlapError && (
                <div 
                  id="create-cycle-overlap-error"
                  role="alert" 
                  aria-live="assertive"
                  className="ds-form-error"
                >
                  <span className="inline-flex h-[1lh] shrink-0 items-center"><AlertTriangle className="w-4 h-4 text-danger" aria-hidden="true" /></span>
                  <div className="space-y-2 min-w-0">
                    <span className="leading-relaxed block">{overlapError}</span>
                    {onRequestEarlyEnd && overlapCycleId ? (
                      <Button variant="secondary"
                        id="create-cycle-end-active-early-btn"
                        type="button"
                        onClick={() => onRequestEarlyEnd(overlapCycleId)}
                      >
                        پایان زودهنگام
                      </Button>
                    ) : null}
                  </div>
                </div>
              )}

              {/* The commitment is one month at a time, and what the later months need is said before the start (ADR-046 §1, ADR-047 §2). */}
              <Card nested layout="copy" id="create-cycle-months" className="space-y-1">
                <p className="text-sm text-role-primary leading-relaxed text-start">
                  فصل {toPersianDigits(SEASON_DAYS)} روز است، در سه ماه. پایان هر ماه تصمیم می‌گیری ادامه بدهی یا ببندی.
                </p>
                {opening ? (
                  <p id="create-cycle-terms" className="text-sm text-role-secondary leading-relaxed text-start">{opening.termsFa}</p>
                ) : null}
              </Card>

              <div>
                <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                  <label htmlFor="create-cycle-theme-input" className="text-xs font-bold text-role-primary inline-flex items-center gap-2 leading-none">
                    <Target className="w-3.5 h-3.5 text-role-secondary" />
                    <span>معنا یا چرایی فصل</span>
                  </label>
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
                  <p id="create-cycle-meaning-error" role="alert" className="ds-field-error">
                    {meaningError}
                  </p>
                )}
                {!referenceMeaning ? (
                  <div className="flex flex-wrap gap-2 mt-2" role="group" aria-label="پیشنهاد معنا" id="create-cycle-meaning-chips">
                    {MEANING_SUGGESTIONS.map((m) => (
                      <OptionButton
                        key={m}
                        type="button"
                        aria-pressed={targetTheme.trim() === m}
                        onClick={() => {
                          setTargetTheme(m);
                          setMeaningError(null);
                        }}
                      >
                        {m}
                      </OptionButton>
                    ))}
                  </div>
                ) : null}
                <span id="create-cycle-theme-helper" className="text-xs text-role-muted mt-1 block leading-relaxed">
                  معنا چرایی این فصل است؛ مأموریت، کار هر روزش.
                </span>

                {referenceMeaning && referenceMeaning !== targetTheme.trim() && (
                  <Card nested className="mt-2 space-y-2">
                    <p className="text-xs text-role-secondary leading-relaxed text-start">
                      معنای فصل قبل (فقط مرجع):
                    </p>
                    <p className="text-xs text-role-secondary leading-relaxed text-start">{referenceMeaning}</p>
                    <Button variant="ghost"
                      type="button"
                      onClick={() => {
                        setTargetTheme(referenceMeaning);
                        setMeaningError(null);
                      }}
                    >
                      همین را ادامه می‌دهم
                    </Button>
                  </Card>
                )}
              </div>

              {missionsOn ? (
                <MissionField
                  id="create-cycle-mission-input"
                  label="مأموریت این فصل (اختیاری)"
                  value={mission}
                  onChange={(next) => {
                    setMission(next);
                    if (missionError) setMissionError(null);
                  }}
                  error={missionError}
                />
              ) : null}

              {sharedStartPassed && !startTouched ? (
                <p id="create-cycle-shared-start-passed" className="text-sm text-role-secondary leading-relaxed text-start">
                  {SHARED_START_PAST_FA}
                </p>
              ) : null}

              <Card nested id="create-cycle-details" >
                <RowButton
                  id="create-cycle-details-toggle"
                  type="button"
                  aria-expanded={detailsOpen}
                  aria-controls="create-cycle-details-panel"
                  onClick={() => setDetailsOpen((v) => !v)}
                  className="w-full"
                >
                  <span className="text-xs font-bold text-role-secondary">جزئیات</span>
                  <span className="text-xs text-role-muted truncate min-w-0">
                    {formatPersianDate(startDate)} تا {formatPersianDate(endDate)}
                  </span>
                </RowButton>
                <div id="create-cycle-details-panel" hidden={!detailsOpen} className="px-4 pb-4 space-y-4">
              <div>
                <label htmlFor="create-cycle-title-input" className="text-xs font-bold text-role-secondary block mb-2">
                  عنوان فصل:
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
                  placeholder="مثال: فصل اول — تنظیم خواب و کار عمیق"
                  
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="create-cycle-start-date-input" className="text-xs font-bold text-role-secondary block mb-2">
                    تاریخ شروع فصل:
                  </label>
                  <JalaliDateInput
                    ref={startDateInputRef}
                    id="create-cycle-start-date-input"
                    value={startDate}
                    min={earliestSeasonStartDate(logicalToday)}
                    max={latestSeasonStartDate(logicalToday, existingCycles)}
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
                    روزهای باز تا:
                  </label>
                  <output 
                    id="create-cycle-end-date-output"
                    htmlFor="create-cycle-start-date-input"
                    className="w-full min-h-11 surface-z2 border-standard radius-control p-2 text-sm text-role-muted select-none flex items-center justify-between block"
                  >
                    <span>{formatPersianDate(endDate)}</span>
                    <span className="text-xs text-role-secondary font-sans font-bold">{toPersianDigits(daysBetween(startDate, endDate) + 1)} روز</span>
                  </output>
                </div>
              </div>

                </div>
              </Card>

              <Card nested layout="copy" className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 select-none pointer-events-none min-w-0">
                  <ShieldCheck className="w-4 h-4 text-role-secondary shrink-0" />
                  <span className="truncate">چهار پایهٔ روزانه + مأموریت امروز از هدف‌ها.</span>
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
                  className="shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5 text-role-secondary shrink-0" />
                  <span>قوانین روز در یک نگاه</span>
                </Button>
              </Card>
            </div>

            <DialogActions>
              <Button variant="primary"
                id="create-cycle-submit-btn"
                type="submit"
                disabled={targetTheme.trim().length === 0}
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>شروع فصل</span>
              </Button>
              <Button variant="ghost"
                type="button"
                onClick={onClose}
              >
                انصراف
              </Button>
            </DialogActions>
          </form>
      </Dialog>

      <DisciplineRulesModal
        isOpen={isRulesModalOpen}
        onClose={() => setIsRulesModalOpen(false)}
      />
    </>
  );
};
