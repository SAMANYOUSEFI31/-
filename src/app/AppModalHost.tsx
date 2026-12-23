import React from 'react';
import { AnimatePresence } from 'motion/react';
import { CreateCycleInput, Cycle, DailyLog, Review, UserProfile } from '../../shared/types';
import type { CreateCyclePrefill, CycleEndDecision } from '../../shared/engine/cycleEnd';
import { EarlyEndConfirmDialog } from '../features/reviews/EarlyEndConfirmDialog';
import { CycleEndReview } from '../features/reviews/CycleEndReview';
import { MonthReview, type MonthReviewProps } from '../features/reviews/MonthReview';
import { previousMonthNote } from '../../shared/engine/reviewEngine';
import type { MissionDraft } from '../features/goals/missionGoal';
import type { FeatureFlags } from '../../shared/config/featureFlags';
import { AutopsyModal } from '../features/autopsy/AutopsyModal';
import { PaymentModal } from '../features/payment/PaymentModal';
import { PassRequiredDialog, type PassRequiredNotice } from '../features/payment/PassRequiredDialog';
import { LogoutUnsentDialog } from '../features/auth/LogoutUnsentDialog';
import type { UnsentWrites } from '../sync/unsentWrites';
import { AuthModal, type AuthEntry } from '../features/auth/AuthModal';
import { CreateCycleModal } from '../features/cycles/CreateCycleModal';
import { DisciplineRulesModal } from '../features/court/DisciplineRulesModal';
import { ResetConfirmationModal } from '../features/cycles/ResetConfirmationModal';
import { CycleSettingsSheet, type CycleSettingsSheetProps } from '../features/dashboard/CycleSettingsSheet';
import { FirstRunTour } from '../features/tour/FirstRunTour';
import { OnboardingWelcomeView } from '../features/tour/OnboardingWelcomeView';
import { PwaInstallBanner } from '../shared/components/pwa/PwaInstallBanner';
import { IosInstallTip } from '../shared/components/pwa/IosInstallTip';
import { readGoOnRequest } from '../features/reviews/monthReviewDraft';
import { monthsBackFa, purchaseOutcome, seasonOpening } from './passGateClient';

export interface AppModalHostProps {
  autopsyTargetLog: DailyLog | null;
  incompleteUnresolvedLogs: DailyLog[];
  currentCycle: Cycle | null;
  cycles: Cycle[];
  isPaymentModalOpen: boolean;
  returnedPaymentAuthority?: string | null;
  isAuthModalOpen: boolean;
  authEntry?: AuthEntry;
  authForSeason?: boolean;
  isCreateCycleModalOpen: boolean;
  isDisciplineRulesOpen: boolean;
  isResetConfirmOpen: boolean;
  isCycleSettingsOpen: boolean;
  onCloseCycleSettings: () => void;
  onUpdateCycle: (updated: Cycle) => void | Promise<void>;
  showToast: CycleSettingsSheetProps['showToast'];
  isTourOpen: boolean;
  activeTab: string;
  isAnyModalOpen: boolean;
  userProfile: UserProfile;
  nightOwlCutoffHour?: number;
  featureFlags?: FeatureFlags | null;
  previousMeaning?: string | null;
  currentOwnerId: string | null;
  hasSessionFirstValue: boolean;
  onSelectAutopsyLog: (log: DailyLog) => void;
  onSaveAutopsyLog: (log: DailyLog) => void;
  onCloseAutopsy: () => void;
  onClosePayment: () => void;
  /** «یادآور شبانه» in settings: a calendar reminder ends with the part that was open when it was made. */
  onOpenReminder: () => void;
  /** ADR-040: the pass gate's answer (null = closed). */
  passRequired?: PassRequiredNotice | null;
  onClosePassRequired?: () => void;
  onSeePassesFromPassRequired?: () => void;
  onStartSeasonFromPassRequired?: () => void;
  onUpgradeSuccess: (profile: UserProfile) => void;
  onCloseAuth: () => void;
  onAuthSuccess: (token: string, user: UserProfile, messageFa?: string) => void;
  /** Writes the last send before logout could not deliver (null = no question open). */
  unsentAtLogout?: UnsentWrites | null;
  onCancelLogout?: () => void;
  onConfirmLogout?: () => void;
  onCloseCreateCycle: () => void;
  onCreateCycle: (input: CreateCycleInput) => void | Promise<void>;
  onOpenDisciplineRules: () => void;
  onCloseDisciplineRules: () => void;
  onCloseResetConfirm: () => void;
  onConfirmReset: () => void;
  isResetting?: boolean;
  isSignedIn?: boolean;
  onTourComplete: () => void;
  onTourSkip: () => void;
  /** ADR-027 §1 promise screen. */
  promise?: { visible: boolean; canViewSample: boolean; onStart: () => void; onViewSample: () => void };
  /** M3 cycle end (ADR-025, ADR-023 §4). */
  createCyclePrefill?: CreateCyclePrefill | null;
  /** «ادامه»: the previous season's one mission (ADR-041 §3). */
  missionPrefill?: MissionDraft | null;
  /** ADR-052 §۷ (sharedStart.ts). */
  sharedStartDate?: string | null;
  canEndCurrentCycleEarly?: boolean;
  onRequestEarlyEnd?: (cycleId: string) => void;
  earlyEndCycle?: Cycle | null;
  onCancelEarlyEnd?: () => void;
  onConfirmEarlyEnd?: () => void;
  cycleEndReviewCycle?: Cycle | null;
  cycleEndSavedReview?: Review | null;
  /** Season goals for the review's one-line goal summary (PRD 3.2). */
  goals?: ReadonlyArray<{ startDate: string; endDate: string; status: string }>;
  logs?: DailyLog[];
  logicalToday?: string;
  onCloseCycleEndReview?: () => void;
  /** From the season-end review to a day of that season that can still be logged. */
  onCycleEndDecide?: (cycle: Cycle, decision: CycleEndDecision, note?: string) => void;
  reviews?: Review[];
  /** «بستن فصل» of a month review: the last day it closes on. */
  earlyEndMonthEnd?: string | null;
  /** ADR-046 §3: built whole by useAppMonthReview. */
  monthReview?: MonthReviewProps;
}

/**
 * Overlay / modal host for App shell.
 * Keeps modal mounting decisions presentational; handlers stay in App orchestration.
 */
export function AppModalHost({
  autopsyTargetLog,
  incompleteUnresolvedLogs,
  currentCycle,
  cycles,
  isPaymentModalOpen,
  returnedPaymentAuthority = null,
  isAuthModalOpen,
  authEntry = 'phone',
  authForSeason,
  isCreateCycleModalOpen,
  isDisciplineRulesOpen,
  isResetConfirmOpen,
  isTourOpen,
  activeTab,
  isAnyModalOpen,
  userProfile,
  nightOwlCutoffHour = 4,
  featureFlags = null,
  previousMeaning = null,
  currentOwnerId,
  hasSessionFirstValue,
  onSelectAutopsyLog,
  onSaveAutopsyLog,
  onCloseAutopsy,
  onClosePayment,
  onOpenReminder,
  passRequired = null,
  onClosePassRequired,
  onSeePassesFromPassRequired,
  onStartSeasonFromPassRequired,
  onUpgradeSuccess,
  onCloseAuth,
  onAuthSuccess,
  unsentAtLogout = null,
  onCancelLogout,
  onConfirmLogout,
  onCloseCreateCycle,
  onCreateCycle,
  onOpenDisciplineRules,
  onCloseDisciplineRules,
  onCloseResetConfirm,
  isCycleSettingsOpen,
  onCloseCycleSettings,
  onUpdateCycle,
  showToast,
  onConfirmReset,
  isResetting = false,
  isSignedIn = false,
  onTourComplete,
  onTourSkip,
  promise,
  createCyclePrefill = null,
  missionPrefill = null,
  sharedStartDate = null,
  canEndCurrentCycleEarly = false,
  onRequestEarlyEnd,
  earlyEndCycle = null,
  onCancelEarlyEnd,
  onConfirmEarlyEnd,
  cycleEndReviewCycle = null,
  cycleEndSavedReview = null,
  goals = [],
  logs = [],
  logicalToday = '',
  onCloseCycleEndReview,
  onCycleEndDecide,
  reviews = [],
  earlyEndMonthEnd = null,
  monthReview,
}: AppModalHostProps) {
  const tourVisible =
    isTourOpen && activeTab === 'battlefield' && !isAnyModalOpen && cycles.length > 0;

  return (
    <>
      {promise?.visible ? (
        <OnboardingWelcomeView
          canViewSample={promise.canViewSample}
          onStart={promise.onStart}
          onViewSample={promise.onViewSample}
        />
      ) : null}
      {/* ADR-030 §5: conditional modals keep their exit motion */}
      <AnimatePresence>
      {autopsyTargetLog && (
        <AutopsyModal
          key="autopsy"
          log={autopsyTargetLog}
          cycleTheme={currentCycle?.targetTheme ?? 'amber'}
          allUnresolvedLogs={incompleteUnresolvedLogs}
          onSelectLog={onSelectAutopsyLog}
          onSave={onSaveAutopsyLog}
          onClose={onCloseAutopsy}
        />
      )}

      </AnimatePresence>

      {/* Always mounted so the exit motion can finish; it starts clean each time it opens. */}
      <PaymentModal
        userProfile={userProfile}
        isOpen={isPaymentModalOpen}
        onClose={onClosePayment}
        onUpgradeSuccess={onUpgradeSuccess}
        returnedAuthority={returnedPaymentAuthority}
        outcomeOf={(plan) =>
          purchaseOutcome(userProfile, cycles, plan, new Date(), {
            logicalToday: logicalToday || undefined,
            goingOnId: readGoOnRequest(currentOwnerId)?.cycleId,
          })
        }
        onOpenReminder={onOpenReminder}
      />

      <PassRequiredDialog
        notice={passRequired ?? null}
        onClose={() => onClosePassRequired?.()}
        onSeePasses={() => onSeePassesFromPassRequired?.()}
        onStartSeason={() => onStartSeasonFromPassRequired?.()}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        entry={authEntry}
        forSeason={authForSeason}
        initialPhone={userProfile.phoneNumber}
        onClose={onCloseAuth}
        onAuthSuccess={onAuthSuccess}
      />

      <LogoutUnsentDialog
        unsent={unsentAtLogout}
        onCancel={() => onCancelLogout?.()}
        onConfirm={() => onConfirmLogout?.()}
      />

      {/* Create Cycle + Rules: always mounted so Dialog exit motion can finish */}
      <CreateCycleModal
        isOpen={isCreateCycleModalOpen}
        existingCycles={cycles}
        nightOwlCutoffHour={nightOwlCutoffHour}
        featureFlags={featureFlags}
        describeOpening={(startDate) => seasonOpening(userProfile, cycles, startDate)}
        previousMeaning={previousMeaning}
        prefill={createCyclePrefill}
        missionPrefill={missionPrefill}
        sharedStartDate={sharedStartDate}
        onRequestEarlyEnd={onRequestEarlyEnd}
        onClose={onCloseCreateCycle}
        onCreateCycle={onCreateCycle}
        onOpenDisciplineRules={onOpenDisciplineRules}
        draftOwnerId={currentOwnerId}
      />

      <DisciplineRulesModal isOpen={isDisciplineRulesOpen} onClose={onCloseDisciplineRules} />

      <CycleSettingsSheet
        open={isCycleSettingsOpen}
        cycle={currentCycle}
        onClose={onCloseCycleSettings}
        onUpdateCycle={onUpdateCycle}
        onRequestEarlyEnd={onRequestEarlyEnd}
        canEndEarly={canEndCurrentCycleEarly}
        showToast={showToast}
      />

      <EarlyEndConfirmDialog
        open={earlyEndCycle !== null}
        cycle={earlyEndCycle}
        monthEnd={earlyEndMonthEnd}
        monthsBackFa={earlyEndCycle ? monthsBackFa(userProfile, cycles, earlyEndCycle, earlyEndMonthEnd ?? logicalToday) : null}
        onCancel={onCancelEarlyEnd || (() => {})}
        onConfirm={onConfirmEarlyEnd || (() => {})}
      />

      <CycleEndReview
        open={cycleEndReviewCycle !== null}
        cycle={cycleEndReviewCycle}
        logs={logs}
        cycles={cycles}
        logicalToday={logicalToday}
        savedReview={cycleEndSavedReview}
        goals={goals}
        ownerId={currentOwnerId}
        onClose={onCloseCycleEndReview || (() => {})}
        onDecide={onCycleEndDecide || (() => {})}
        previousNote={cycleEndReviewCycle ? previousMonthNote(cycleEndReviewCycle, cycleEndReviewCycle.endDate, reviews) : null}
      />

      {monthReview ? <MonthReview {...monthReview} /> : null}

      <ResetConfirmationModal
        isOpen={isResetConfirmOpen}
        onClose={onCloseResetConfirm}
        onConfirm={onConfirmReset}
        isBusy={isResetting}
        isSignedIn={isSignedIn}
      />

      <FirstRunTour isOpen={tourVisible} onComplete={onTourComplete} onSkip={onTourSkip} />


      <PwaInstallBanner
        ownerId={currentOwnerId}
        hasSessionFirstValue={hasSessionFirstValue}
        isTourOpen={tourVisible}
      />

      <IosInstallTip
        ownerId={currentOwnerId}
        hasSessionFirstValue={hasSessionFirstValue}
        isTourOpen={tourVisible}
      />
    </>
  );
}
