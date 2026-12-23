import type { GoalLinksModel } from '../features/goals/goalLinksModel';
import { goalSeasonOffer, monthEndNoteFa } from './passGateClient';
import { isSampleCycle } from '../../shared/engine/sampleData';
import { isSeasonSettled } from '../../shared/engine/cycleEnd';
import { SampleModeBar } from '../features/tour/SampleModeBar';
import React, { Suspense, useEffect } from 'react';
import type { EarlyEndRequest } from '../../shared/engine/cycleEnd';
import { motion, AnimatePresence } from 'motion/react';
import {
  AdminUserItem,
  Cycle,
  CycleMetrics,
  DailyLog,
  Goal,
  GoalCheckin,
  GoalHabit,
  Review,
  SystemSettings,
  UserProfile
} from '../../shared/types';
import { BattlefieldView } from '../features/battlefield/BattlefieldView';
import { ViewLoadingSkeleton } from '../shared/components/feedback/ViewLoadingSkeleton';
import { lazyView } from '../shared/components/feedback/lazyView';
import { SectionBoundary } from '../shared/components/feedback/SectionBoundary';
import { notifySectionChange } from '../shared/pwa/swUpdateManager';
import { PageContainer } from '../shared/components/layout/PageContainer';
import type { MotionTransition } from '../shared/motion/presets';
import type { FeatureFlags } from '../../shared/config/featureFlags';
import { isFeatureEnabled } from '../../shared/config/featureFlags';
import { isAccountSection } from '../features/profile/accountSections';
import type { CreateGoalFlowResult } from '../features/goals';
import type { MissionDraft } from '../features/goals/missionGoal';

const CycleDashboardView = lazyView(() =>
  import('../features/dashboard/CycleDashboardView').then(m => ({ default: m.CycleDashboardView }))
);
const ArchivesView = lazyView(() =>
  import('../features/archives/ArchivesView').then(m => ({ default: m.ArchivesView }))
);
const ProfileSettingsView = lazyView(() =>
  import('../features/profile/ProfileSettingsView').then(m => ({ default: m.ProfileSettingsView }))
);
const AdminView = lazyView(() =>
  import('../features/admin/AdminView').then(m => ({ default: m.AdminView }))
);
const BootcampView = lazyView(() =>
  import('../features/bootcamp/BootcampView').then(m => ({ default: m.BootcampView }))
);
const GoalsView = lazyView(() =>
  import('../features/goals/GoalsView').then(m => ({ default: m.GoalsView }))
);

export interface AppTabShellPageMotion {
  initial: { opacity: number; y?: number };
  animate: { opacity: number; y?: number };
  exit: { opacity: number; y?: number };
  transition: MotionTransition;
}

export interface AppTabShellProps {
  activeTab: string;
  pageMotion: AppTabShellPageMotion;
  /** When true (compact window), keep bottom-nav clearance; else offset for side rail. */
  compactChrome: boolean;
  currentCycle: Cycle | null;
  cycleMetrics: CycleMetrics;
  logs: DailyLog[];
  cycles: Cycle[];
  reviews?: Review[];
  goals?: Goal[];
  goalHabits?: GoalHabit[];
  goalCheckins?: GoalCheckin[];
  /** M2 links (ADR-024): habit ↔ goal + read-only home pillar links. */
  goalLinks?: GoalLinksModel;
  goalsLoadState?: 'loading' | 'ready' | 'error' | 'offline';
  onRetryGoalsLoad?: () => void;
  selectedDate: string;
  logicalToday: string;
  nightOwlCutoffHour: number;
  featureFlags?: FeatureFlags | null;
  ownerId?: string | null;
  continueGoalDraft?: Partial<CreateGoalFlowResult> | null;
  onContinueGoalDraftConsumed?: () => void;
  dashboardAllTimeSettings: {
    allTimeMaxStreak: number;
    allTimeMaxMasteryDays: number;
    allTimeMaxStandardDays: number;
  };
  userProfile: UserProfile;
  settings: SystemSettings;
  authToken: string | null;
  onSelectDate: (date: string) => void;
  onUpdateLog: (log: DailyLog) => void;
  onOpenAutopsy: (log: DailyLog) => void;
  onNavigateToArchives: () => void;
  onOpenCreateCycle: () => void;
  onNavigateToHabitsGuide: () => void;
  onUpdateCycle: (cycle: Cycle) => void;
  onCreateReview?: (input: {
    scope: string;
    cycleId?: string;
    goalId?: string;
    periodStart: string;
    periodEnd: string;
    decision: string;
    note?: string;
  }) => void;
  onOpenCycleSettings?: () => void;
  /** ADR-025: opens the cycle-end review for a cycle (editable when due, read-only after). */
  onOpenCycleEndReview?: (cycleId: string) => void;
  onOpenMonthReview?: (cycleId: string) => void;
  /** ADR-023 §4: opens the early-end confirmation. */
  onRequestEarlyEnd?: (request: EarlyEndRequest) => void;
  onCreateGoal?: (result: CreateGoalFlowResult) => void;
  onUpdateGoal?: (goal: Goal, patch: Partial<Goal>) => void;
  onArchiveGoal?: (goal: Goal) => void;
  onAddGoalHabit?: (
    goal: Goal,
    input: {
      title: string;
      doneDefinition?: string;
      minimumVersion?: string;
      bankItemId?: string | null;
      bankVersion?: number | null;
      dimension?: string | null;
      daysOfWeek: number[];
    }
  ) => void;
  onUpdateGoalHabit?: (habit: GoalHabit, patch: Partial<GoalHabit>) => void;
  onToggleGoalHabitDone?: (habit: GoalHabit, date: string) => void;
  onMarkGoalHabitMissed?: (habit: GoalHabit, date: string) => void;
  onClearGoalHabitMissed?: (habit: GoalHabit, date: string) => void;
  onNavigateToGoals?: () => void;
  /** ADR-041 §4: write today's step on the Battlefield. */
  onQuickAddMission?: (input: MissionDraft) => Promise<boolean>;
  /** Last day of the running season (default end of a new goal). */
  seasonEnd?: string | null;
  onGoalEndDecide?: (
    goal: Goal,
    decision: 'complete' | 'continue' | 'adjust' | 'stop',
    note?: string
  ) => void;
  /** Ready content under «شروع فصل» between two seasons (ADR-042 §5). */
  guideLesson?: { title: string; onOpen: () => void } | null;
  /** A lesson a guide line asked for; the guide opens on it once. */
  requestedGuideDay?: number | null;
  onGuideDayShown?: () => void;
  onDashboardSelectDate: (date: string) => void;
  onDashboardNavigateTab: (tab: string) => void;
  onSelectCycle: (cycle: Cycle) => void;
  onDeleteCycle: (cycleId: string) => void;
  onUpdateUserProfile: (profile: UserProfile) => void;
  onUpdateSettings: (settings: SystemSettings) => void;
  onOpenPaymentModal: () => void;
  /** The server's user after a pass pause/resume (same merge as a purchase). */
  onOpenAuthModal: () => void;
  onSetPassword: () => void;
  onLogoutOthers: () => Promise<void>;
  /** Signed in (account before real data, owner-decisions row 17). */
  isSignedIn?: boolean;
  onLogout: () => void;
  onResetData: () => void;
  onNavigateToAdmin: () => void;
  onNavigateToBootcamp: () => void;
  onReplayTour: () => void;
  onNavigateBackFromAdmin: () => void;
  onImpersonateUser: (user: AdminUserItem) => void;
  onRefreshUserProfile: () => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

/**
 * Main tab outlet — lazy secondary views + battlefield.
 * Sync/auth/mutation orchestration stays in App.tsx; this is presentational routing UI.
 */
export function AppTabShell({
  activeTab,
  pageMotion,
  compactChrome,
  currentCycle,
  cycleMetrics,
  logs,
  cycles,
  reviews = [],
  goals = [],
  goalHabits = [],
  goalCheckins = [],
  goalLinks,
  goalsLoadState = 'ready',
  onRetryGoalsLoad,
  selectedDate,
  logicalToday,
  nightOwlCutoffHour,
  featureFlags = null,
  ownerId = null,
  continueGoalDraft = null,
  onContinueGoalDraftConsumed,
  dashboardAllTimeSettings,
  userProfile,
  settings,
  authToken,
  onSelectDate,
  onUpdateLog,
  onOpenAutopsy,
  onNavigateToArchives,
  onOpenCreateCycle,
  onNavigateToHabitsGuide,
  onUpdateCycle,
  onCreateReview,
  onOpenCycleSettings,
  onOpenCycleEndReview,
  onOpenMonthReview,
  onRequestEarlyEnd,
  onCreateGoal,
  onUpdateGoal,
  onArchiveGoal,
  onAddGoalHabit,
  onUpdateGoalHabit,
  onToggleGoalHabitDone,
  onMarkGoalHabitMissed,
  onClearGoalHabitMissed,
  onNavigateToGoals,
  onQuickAddMission,
  seasonEnd = null,
  onGoalEndDecide,
  guideLesson,
  requestedGuideDay,
  onGuideDayShown,
  onDashboardSelectDate,
  onDashboardNavigateTab,
  onSelectCycle,
  onDeleteCycle,
  onUpdateUserProfile,
  onUpdateSettings,
  onOpenPaymentModal,
  onOpenAuthModal,
  onSetPassword,
  onLogoutOthers,
  isSignedIn = true,
  onLogout,
  onResetData,
  onNavigateToAdmin,
  onNavigateToBootcamp,
  onReplayTour,
  onNavigateBackFromAdmin,
  onImpersonateUser,
  onRefreshUserProfile,
  onShowToast
}: AppTabShellProps) {
  const goalsEnabled = isFeatureEnabled(featureFlags, 'goals');
  useEffect(() => notifySectionChange(), [activeTab]);
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`flex-1 w-full min-w-0 focus-container layout-shell-main ${
        compactChrome
          ? 'layout-clear-bottom-nav'
          : `pb-6 layout-main-offset-rail ${activeTab === 'admin' ? 'layout-main-offset-rail--wide' : ''}`
      }`}
    >
      {currentCycle && isSampleCycle(currentCycle) && onOpenCreateCycle ? (
        <SampleModeBar onStartReal={onOpenCreateCycle} />
      ) : null}
      <PageContainer padding="main" wide={activeTab === 'admin'} className="layout-page-start">
      <SectionBoundary section={activeTab}>
      <AnimatePresence mode="wait">
        {activeTab === 'battlefield' && (
          <motion.div key="battlefield" {...pageMotion} className="w-full">
            <BattlefieldView
              currentCycle={currentCycle}
              metrics={cycleMetrics}
              logs={logs}
              reviews={reviews}
              goals={goalsEnabled ? goals : []}
              goalHabits={goalsEnabled ? goalHabits : []}
              goalCheckins={goalsEnabled ? goalCheckins : []}
              goalLinks={goalsEnabled ? goalLinks : undefined}
              selectedDate={selectedDate}
              nightOwlCutoffHour={nightOwlCutoffHour}
              featureFlags={featureFlags}
              ownerId={ownerId}
              onSelectDate={onSelectDate}
              onUpdateLog={onUpdateLog}
              onOpenAutopsy={onOpenAutopsy}
              onNavigateToArchives={onNavigateToArchives}
              onOpenCreateCycle={onOpenCreateCycle}
              cycles={cycles}
              onSelectCycle={onSelectCycle}
              onNavigateToHabitsGuide={onNavigateToHabitsGuide}
              onCreateReview={onCreateReview}
              onOpenCycleSettings={onOpenCycleSettings}
              onOpenCycleEndReview={
                onOpenCycleEndReview && currentCycle ? () => onOpenCycleEndReview(currentCycle.id) : undefined
              }
              onOpenMonthReview={
                onOpenMonthReview && currentCycle ? () => onOpenMonthReview(currentCycle.id) : undefined
              }
              onRequestEarlyEnd={
                onRequestEarlyEnd && currentCycle
                  ? (weekly) => onRequestEarlyEnd({ cycleId: currentCycle.id, weekly })
                  : undefined
              }
              onNavigateToGoals={onNavigateToGoals}
              // Unknown goals (loading, failed) must not invite a duplicate.
              onQuickAddMission={
                isSignedIn && (goalsLoadState === 'ready' || goalsLoadState === 'offline') ? onQuickAddMission : undefined
              }
              onToggleGoalHabitDone={onToggleGoalHabitDone}
              onMarkGoalHabitMissed={onMarkGoalHabitMissed}
              onClearGoalHabitMissed={onClearGoalHabitMissed}
              onGoalEndDecide={onGoalEndDecide}
              guideLesson={guideLesson}
            />
          </motion.div>
        )}

        {activeTab === 'goals' && goalsEnabled && (
          <motion.div key="goals" {...pageMotion} className="w-full">
            <Suspense fallback={<ViewLoadingSkeleton title="در حال بارگذاری اهداف..." />}>
              <GoalsView
                goals={goals}
                habits={goalHabits}
                checkins={goalCheckins}
                goalLinks={goalLinks}
                season={currentCycle && !isSampleCycle(currentCycle) && !isSeasonSettled(currentCycle, logicalToday) ? currentCycle : null}
                reviews={reviews}
                featureFlags={featureFlags}
                nightOwlCutoffHour={nightOwlCutoffHour}
                loadState={goalsLoadState}
                onRetryLoad={onRetryGoalsLoad}
                onCreateGoal={onCreateGoal || (() => {})}
                isSignedIn={isSignedIn}
                onRequireAccount={onOpenAuthModal}
                seasonOffer={isSignedIn ? goalSeasonOffer(userProfile, cycles, logicalToday) : null}
                onStartSeason={onOpenCreateCycle}
                onSeePasses={onOpenPaymentModal}
                onUpdateGoal={onUpdateGoal || (() => {})}
                onArchiveGoal={onArchiveGoal || (() => {})}
                onAddHabit={onAddGoalHabit || (() => {})}
                onUpdateHabit={onUpdateGoalHabit || (() => {})}
                continueDraft={continueGoalDraft}
                seasonEnd={seasonEnd}
                onContinueDraftConsumed={onContinueGoalDraftConsumed}
                onGoalEndDecide={onGoalEndDecide}
                onToggleHabitDone={onToggleGoalHabitDone}
                onMarkHabitMissed={onMarkGoalHabitMissed}
                onClearHabitMissed={onClearGoalHabitMissed}
              />
            </Suspense>
          </motion.div>
        )}

        {(activeTab === 'dashboard' || activeTab === 'cycle') && (
          <motion.div key="dashboard" {...pageMotion} className="w-full">
            <Suspense
              fallback={
                <ViewLoadingSkeleton title="در حال بارگذاری مسیر فصل…" />
              }
            >
              <CycleDashboardView
                currentCycle={currentCycle}
                metrics={cycleMetrics}
                monthEndNote={monthEndNoteFa(userProfile, cycles, currentCycle, logicalToday)}
                logs={logs}
                cycles={cycles}
                goals={goalsEnabled ? goals : []}
                goalHabits={goalsEnabled ? goalHabits : []}
                nightOwlCutoffHour={nightOwlCutoffHour}
                allTimeSettings={dashboardAllTimeSettings}
                onNavigateTab={onDashboardNavigateTab}
                onOpenCreateCycle={onOpenCreateCycle}
                onOpenCycleSettings={onOpenCycleSettings}
                reviews={reviews}
                onOpenCycleEndReview={onOpenCycleEndReview}
              />
            </Suspense>
          </motion.div>
        )}

        {(activeTab === 'archives' || activeTab === 'database' || activeTab === 'court') && (
          <motion.div key="archives" {...pageMotion} className="w-full">
            <Suspense
              fallback={<ViewLoadingSkeleton title="در حال بارگذاری سوابق..." />}
            >
              <ArchivesView
                cycles={cycles}
                currentCycle={currentCycle}
                logs={logs}
                metrics={cycleMetrics}
                nightOwlCutoffHour={nightOwlCutoffHour}
                onSelectCycle={onSelectCycle}
                onUpdateCycle={onUpdateCycle}
                onDeleteCycle={onDeleteCycle}
                onSelectDate={onDashboardSelectDate}
                onOpenAutopsy={onOpenAutopsy}
                onOpenCreateCycle={onOpenCreateCycle}
                reviews={reviews}
                onOpenCycleEndReview={onOpenCycleEndReview}
              />
            </Suspense>
          </motion.div>
        )}

        {isAccountSection(activeTab) && (
          <motion.div key="profile" {...pageMotion} className="w-full">
            <Suspense
              fallback={
                <ViewLoadingSkeleton title="در حال بارگذاری حساب…" />
              }
            >
              <ProfileSettingsView
                section={activeTab}
                onNavigateSection={onDashboardNavigateTab}
                userProfile={userProfile}
                settings={settings}
                onUpdateCycle={onUpdateCycle}
                onUpdateUserProfile={onUpdateUserProfile}
                onUpdateSettings={onUpdateSettings}
                onOpenPaymentModal={onOpenPaymentModal}
                onOpenAuthModal={onOpenAuthModal}
                onSetPassword={onSetPassword}
                onLogoutOthers={onLogoutOthers}
                onLogout={onLogout}
                onResetData={onResetData}
                onNavigateToAdmin={onNavigateToAdmin}
                onNavigateToBootcamp={onNavigateToBootcamp}
                onNavigateToArchives={onNavigateToArchives}
                onReplayTour={onReplayTour}
                onShowToast={onShowToast}
                cycles={cycles}
                logs={logs}
                reviews={reviews}
                goals={goals}
                goalHabits={goalHabits}
                goalCheckins={goalCheckins}
                goalHabitLinks={goalLinks?.links ?? []}
                goalPillarLinks={goalLinks?.pillarLinks ?? []}
                logicalToday={logicalToday}
                authToken={authToken}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'bootcamp' && (
          <motion.div key="bootcamp" {...pageMotion} className="w-full">
            <Suspense fallback={<ViewLoadingSkeleton title="در حال بارگذاری راهنمای انضباط…" />}>
              <BootcampView
                authToken={authToken}
                pass={userProfile ?? undefined}
                initialDay={requestedGuideDay}
                onInitialDayShown={onGuideDayShown}
                cycle={currentCycle && !isSampleCycle(currentCycle) ? currentCycle : null}
                logicalToday={logicalToday}
                onOpenPayment={onOpenPaymentModal}
                onLogToday={() => {
                  onSelectDate(logicalToday);
                  onDashboardNavigateTab('battlefield');
                }}
              />
            </Suspense>
          </motion.div>
        )}

        {activeTab === 'admin' && (
          <motion.div key="admin" {...pageMotion} className="w-full">
            <Suspense
              fallback={<ViewLoadingSkeleton title="در حال ورود به پنل مدیریت ارشد سامانه..." />}
            >
              <AdminView
                currentUser={userProfile}
                authToken={authToken}
                onBack={onNavigateBackFromAdmin}
                onImpersonateUser={onImpersonateUser}
                onRefreshUserProfile={onRefreshUserProfile}
              />
            </Suspense>
          </motion.div>
        )}
      </AnimatePresence>
      </SectionBoundary>
      </PageContainer>
    </main>
  );
}
