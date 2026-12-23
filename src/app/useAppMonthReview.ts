import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { Cycle, DailyLog, GoalHabit, Review, SystemState, UserProfile } from '../../shared/types';
import { findCycleEndReview, type CycleEndDecision, type EarlyEndRequest } from '../../shared/engine/cycleEnd';
import { composeCycleEndNote } from '../../shared/engine/cycleEndNote';
import type { GoalFocusLookup } from '../../shared/engine/dayFocus';
import { STREAK_BREATHER_DAYS } from '../../shared/engine/bushidoCalculations';
import { buildMonthReport } from '../../shared/engine/monthReport';
import { isMonthReviewed, monthReviewTarget, previousMonthNote, type MonthStation } from '../../shared/engine/reviewEngine';
import { countSeasonDays, seasonDays } from '../../shared/engine/seasonDays';
import { buildSeasonStory } from '../../shared/engine/seasonStory';
import { nextSeasonMonth, seasonMonthEnd, seasonMonthStart } from '../../shared/engine/seasonMonths';
import { MONTH_REVIEW_COPY } from '../../shared/config/reviewStrategicTurnCopy';
import { MONTH_RETURN_DAYS } from '../../shared/offer/entitlement';
import { addDaysToDate, daysBetween, formatPersianDate } from '../../shared/utils/dateUtils';
import type { MonthReviewDecision, MonthReviewProps } from '../features/reviews/MonthReview';
import { readGoOnRequest, writeGoOnRequest, writeMonthNote } from '../features/reviews/monthReviewDraft';
import { verifyActiveAccount } from '../sync/directMutationUtils';
import type { SyncTrigger } from '../sync/syncOrchestrator';
import { continueSeason } from './continueSeason';
import { openedMonthsFa, seasonGoOnTerms } from './passGateClient';
import type { ShowAppToast } from './useAppToasts';

/** An «ادامهٔ فصل» that waited for a purchase is carried out by itself only this many days. */
const GO_ON_REQUEST_DAYS = 1;

type CreateReviewInput = { scope: string; cycleId?: string; periodStart: string; periodEnd: string; decision: string; note?: string };

/**
 * The last day of a season closed in a month review while the next month is already open. In that
 * month's first days it is the month's own end, and the opened months go back to the pass
 * (MONTH_RETURN_DAYS); later it is an ordinary early end, today.
 */
export function monthCloseDate(station: Pick<MonthStation, 'periodEnd'>, logicalToday: string): string {
  return logicalToday <= addDaysToDate(station.periodEnd, MONTH_RETURN_DAYS) ? station.periodEnd : logicalToday;
}

/** Days between the open end and today, once there are more than the streak's breather (ADR-047 §2). */
export function monthGap(
  cycle: Cycle,
  logs: DailyLog[],
  logicalToday: string,
  goalFocus: GoalFocusLookup
): MonthReviewProps['gap'] {
  if (daysBetween(cycle.endDate, logicalToday) <= STREAK_BREATHER_DAYS) return null;
  const yesterday = addDaysToDate(logicalToday, -1);
  const between = seasonDays({ ...cycle, endDate: yesterday }, logs, logicalToday, goalFocus).filter((d) => d.date > cycle.endDate);
  const { unlogged } = countSeasonDays(between);
  return {
    fromDay: between[0].day,
    toDay: between[between.length - 1].day,
    logged: between.length - unlogged,
    unlogged,
  };
}

/** «مرور ماه» and «ادامهٔ فصل» (ADR-046 §3, ADR-047 §2): the dialog's content and its decisions. */
export function useAppMonthReview(options: {
  ownerId: string | null;
  authToken: string | null;
  userProfile: UserProfile | null | undefined;
  cycles: Cycle[];
  logs: DailyLog[];
  reviews: Review[];
  goalHabits: GoalHabit[];
  goalFocus: GoalFocusLookup;
  logicalToday: string;
  cycleId: string | null;
  setCycleId: (id: string | null) => void;
  setCycleEndReviewCycleId: (id: string | null) => void;
  setSystemState: Dispatch<SetStateAction<SystemState>>;
  activeAccountRef: MutableRefObject<string | null>;
  onCreateReview: (input: CreateReviewInput) => unknown;
  /** Saves the season-end review and completes the season (useAppCycleEnd). */
  onCycleEndDecide: (cycle: Cycle, decision: CycleEndDecision, note?: string) => void;
  onRequestEarlyEnd: (request: EarlyEndRequest) => void;
  onOpenCycleSettings: () => void;
  onOpenPayment: () => void;
  onOpenReminder: () => void;
  onAuthRequired: () => void;
  refreshPass: () => void;
  requestSync: (trigger: SyncTrigger, ownerId?: string | null, token?: string | null, force?: boolean) => unknown;
  showAppToast: ShowAppToast;
  /** The payment dialog is on screen: its receipt says what opened, so no toast covers it. */
  isPaymentOpen: boolean;
}): { monthReview: MonthReviewProps; openSeasonReview: (cycleId: string) => void } {
  const {
    ownerId, authToken, userProfile, cycles, logs, reviews, goalHabits, goalFocus, logicalToday, cycleId, setCycleId,
    setCycleEndReviewCycleId, setSystemState, activeAccountRef, onCreateReview, onCycleEndDecide, onRequestEarlyEnd, onOpenCycleSettings,
    onOpenPayment, onOpenReminder, onAuthRequired, refreshPass, requestSync, showAppToast, isPaymentOpen,
  } = options;
  const [busy, setBusy] = useState(false);
  const inFlightRef = useRef(false);
  const isPaymentOpenRef = useRef(isPaymentOpen);
  isPaymentOpenRef.current = isPaymentOpen;

  const cycle = useMemo(() => cycles.find((c) => c.id === cycleId) ?? null, [cycles, cycleId]);
  const target = useMemo(() => (cycle ? monthReviewTarget(cycle, cycles, logicalToday) : null), [cycle, cycles, logicalToday]);

  const content = useMemo(() => {
    if (!cycle || !target) return null;
    const { station, atOpenEnd } = target;
    const reportOf = (period: { periodStart: string; periodEnd: string }) =>
      buildMonthReport({ cycle, period, logs, logicalToday, goalFocus, habits: goalHabits });
    const before = station.month - 1;
    return {
      report: reportOf(station),
      previousReport:
        before > 0
          ? reportOf({ periodStart: seasonMonthStart(cycle.startDate, before), periodEnd: seasonMonthEnd(cycle.startDate, before) })
          : null,
      previousNote: previousMonthNote(cycle, station.periodStart, reviews),
      story: buildSeasonStory(cycle, logs, cycles, logicalToday, goalFocus, station),
      goOn: atOpenEnd ? seasonGoOnTerms(userProfile, cycles, cycle) : null,
      gap: atOpenEnd ? monthGap(cycle, logs, logicalToday, goalFocus) : null,
      isClosed: atOpenEnd && Boolean(findCycleEndReview(cycle, reviews)),
    };
  }, [cycle, target, cycles, logs, reviews, goalHabits, goalFocus, logicalToday, userProfile]);

  // The month moved on (another device, midnight): nothing is left to show, so nothing stays «open».
  useEffect(() => {
    if (cycleId !== null && content === null) setCycleId(null);
  }, [cycleId, content, setCycleId]);

  // A purchase opens the season on the server while this device also asks for it; both roads end
  // here before `reviews` shows the first save, and a month has one review.
  const savedMonthsRef = useRef(new Set<string>());
  const saveMonthReview = useCallback(
    (season: Cycle, station: Pick<MonthStation, 'periodStart' | 'periodEnd'>, decision: 'continue' | 'adjust', note: string) => {
      writeMonthNote(ownerId, season.id, { periodStart: station.periodStart, note: '' });
      const month = `${season.id}:${station.periodStart}`;
      if (savedMonthsRef.current.has(month) || isMonthReviewed(season.id, station as MonthStation, reviews)) return;
      savedMonthsRef.current.add(month);
      void onCreateReview({
        scope: 'monthly',
        cycleId: season.id,
        periodStart: station.periodStart,
        periodEnd: station.periodEnd,
        decision,
        note: note || undefined,
      });
    },
    [ownerId, reviews, onCreateReview]
  );

  /** Opens the next month on the server. The answer is saved only once the season really goes on. */
  const openNextMonth = useCallback(
    async (season: Cycle, station: MonthStation, decision: 'continue' | 'adjust', note: string) => {
      if (inFlightRef.current) return;
      if (!authToken || !ownerId) {
        onAuthRequired();
        return;
      }
      const waitForPass = () => {
        const { periodStart, periodEnd } = station;
        writeGoOnRequest(ownerId, { cycleId: season.id, periodStart, periodEnd, decision, note, askedOn: logicalToday });
        setCycleId(null);
        onOpenPayment();
      };
      if (seasonGoOnTerms(userProfile, cycles, season).needsPass) {
        waitForPass();
        return;
      }
      inFlightRef.current = true;
      setBusy(true);
      const result = await continueSeason(season, authToken);
      inFlightRef.current = false;
      setBusy(false);
      if (!verifyActiveAccount(activeAccountRef.current, ownerId)) return;
      if (result.status === 'opened') {
        setSystemState((prev) => ({
          ...prev,
          cycles: prev.cycles.map((c) => (c.id === season.id ? { ...c, ...result.cycle, isSynced: true } : c)),
        }));
        writeGoOnRequest(ownerId, null);
        saveMonthReview(season, station, decision, note);
        refreshPass();
        setCycleId(null);
        if (!isPaymentOpenRef.current) showAppToast(
          `${openedMonthsFa(season, result.cycle.endDate)} باز شد، تا ${formatPersianDate(result.cycle.endDate, { short: true })}.`,
          'success',
          undefined,
          // A calendar reminder ends with the old open days; the settings sheet of «تنظیم مسیر» comes first.
          decision === 'adjust' ? undefined : { label: 'یادآور تازه', onClick: onOpenReminder }
        );
        if (decision === 'adjust') onOpenCycleSettings();
        return;
      }
      if (result.status === 'pass_required') {
        refreshPass();
        waitForPass();
        return;
      }
      if (result.status === 'auth_required') {
        onAuthRequired();
        return;
      }
      showAppToast(result.messageFa, 'error');
      if (result.stale) requestSync('MANUAL_FORCE', ownerId, authToken, true);
    },
    [
      authToken, ownerId, userProfile, cycles, logicalToday, activeAccountRef, setCycleId, setSystemState, saveMonthReview,
      refreshPass, showAppToast, onOpenCycleSettings, onOpenPayment, onOpenReminder, onAuthRequired, requestSync,
    ]
  );

  // An «ادامهٔ فصل» that went to buy a pass, also when the bank page reloaded the app: a purchase
  // within three days of the month's end has already opened the season on the server, so only the
  // answer is left to save; later than that the server leaves the choice to the user, who made it here.
  const attemptedRef = useRef<string | null>(null);
  useEffect(() => {
    const request = ownerId ? readGoOnRequest(ownerId) : null;
    if (!request) return;
    const season = cycles.find((c) => c.id === request.cycleId);
    if (!season) return;
    if (season.endDate > request.periodEnd) {
      writeGoOnRequest(ownerId, null);
      saveMonthReview(season, request, request.decision, request.note);
      return;
    }
    const waiting = monthReviewTarget(season, cycles, logicalToday);
    if (!waiting?.atOpenEnd || daysBetween(request.askedOn, logicalToday) > GO_ON_REQUEST_DAYS) {
      writeGoOnRequest(ownerId, null);
      return;
    }
    const attempt = `${season.id}:${season.endDate}:${userProfile?.passMonthsLeft ?? 0}`;
    if (attemptedRef.current === attempt || seasonGoOnTerms(userProfile, cycles, season).needsPass) return;
    attemptedRef.current = attempt;
    void openNextMonth(season, waiting.station, request.decision, request.note);
  }, [ownerId, cycles, userProfile, logicalToday, saveMonthReview, openNextMonth]);

  const onDecide = useCallback(
    (decision: MonthReviewDecision, note: string) => {
      if (!cycle || !target) return;
      const { station, atOpenEnd } = target;
      if (decision === 'continue' || decision === 'adjust') {
        if (atOpenEnd) {
          void openNextMonth(cycle, station, decision, note);
          return;
        }
        saveMonthReview(cycle, station, decision, note);
        setCycleId(null);
        if (decision === 'adjust') onOpenCycleSettings();
        return;
      }
      const endNote = composeCycleEndNote([{ question: MONTH_REVIEW_COPY.questionFa, answer: note }]) || undefined;
      setCycleId(null);
      if (!atOpenEnd) {
        onRequestEarlyEnd({ cycleId: cycle.id, month: { endDate: monthCloseDate(station, logicalToday), note: endNote } });
        return;
      }
      writeGoOnRequest(ownerId, null);
      writeMonthNote(ownerId, cycle.id, { periodStart: station.periodStart, note: '' });
      onCycleEndDecide(cycle, decision === 'fresh' ? 'continue' : 'stop', endNote);
    },
    [cycle, target, ownerId, logicalToday, openNextMonth, saveMonthReview, setCycleId, onOpenCycleSettings, onRequestEarlyEnd, onCycleEndDecide]
  );
  const onClose = useCallback(() => setCycleId(null), [setCycleId]);

  /** One door for the review at the end of the open days: the month's while the season can go on. */
  const openSeasonReview = (id: string) => {
    const season = cycles.find((c) => c.id === id);
    const isMonth = season && nextSeasonMonth(season, cycles, logicalToday) && !findCycleEndReview(season, reviews);
    (isMonth ? setCycleId : setCycleEndReviewCycleId)(id);
  };

  const monthReview: MonthReviewProps = {
    open: cycleId !== null && content !== null,
    cycle,
    target,
    report: content?.report ?? null,
    previousReport: content?.previousReport,
    previousNote: content?.previousNote,
    story: content?.story,
    goOn: content?.goOn,
    gap: content?.gap,
    isClosed: content?.isClosed,
    busy,
    ownerId,
    onDecide,
    onClose,
  };
  return { monthReview, openSeasonReview };
}
