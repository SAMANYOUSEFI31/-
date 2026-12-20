import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  ChevronDown,
  Compass,
  Flame,
  Menu,
  Swords,
  Target,
  User,
} from 'lucide-react';
import { Button } from '../../../design-system';
import { BushidoLogo } from '../../../shared/components/brand/BushidoLogo';
import { PageContainer } from '../../../shared/components/layout/PageContainer';
import { NavbarMobileNav } from '../../../shared/components/layout/navbar/NavbarMobileNav';
import { NavbarNavRail } from '../../../shared/components/layout/navbar/NavbarNavRail';
import {
  NavbarRailAccount,
  NavbarRailStreak,
} from '../../../shared/components/layout/navbar/NavbarStatusControls';
import { useNavRailExpanded } from '../../../shared/hooks/useNavRailExpanded';
import { useWindowSizeClass } from '../../../shared/hooks/useWindowSizeClass';
import {
  prefersBottomNavigation,
  prefersNavigationRail,
} from '../../../shared/layout/windowSizeClass';
import { addDaysToDate } from '../../../../shared/utils/dateUtils';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { UndoNotice, useUndoNotice } from '../../goals/UndoNotice';
import { resolveBattlefieldArrowDayDelta } from '../dayNavKeyboard';
import { PrototypeDailyNoteRow } from './PrototypeDailyNoteRow';
import { PrototypeDayNavigator } from './PrototypeDayNavigator';
import { PrototypeDayStatusBar } from './PrototypeDayStatusBar';
import { PrototypeGoalsTodayBlock } from './PrototypeGoalsTodayBlock';
import { PrototypePillarsSection } from './PrototypePillarsSection';
import {
  createPresetState,
  deriveDaySummary,
  parsePresetFromSearch,
  type PillarKey,
  type PrototypeDayState,
} from './prototypeData';

const PROTOTYPE_TABS = [
  { id: 'battlefield', label: 'میدان', shortLabel: 'میدان', icon: Swords },
  { id: 'dashboard', label: 'مسیر', shortLabel: 'مسیر', icon: Compass },
  { id: 'goals', label: 'اهداف', shortLabel: 'اهداف', icon: Target },
  { id: 'profile', label: 'بیشتر', shortLabel: 'بیشتر', icon: Menu },
];

export const BattlefieldPrototypePage: React.FC = () => {
  const initialPreset = useMemo(() => {
    if (typeof window === 'undefined') return 'empty';
    return parsePresetFromSearch(window.location.search);
  }, []);

  const [state, setState] = useState<PrototypeDayState>(() => createPresetState(initialPreset));
  const shouldReduceMotion = useReducedMotion();
  const sizeClass = useWindowSizeClass();
  const showBottomNav = prefersBottomNavigation(sizeClass);
  const showNavRail = prefersNavigationRail(sizeClass);
  const railSizeClass = sizeClass === 'medium' || sizeClass === 'expanded' ? sizeClass : 'expanded';
  const [railExpanded, , toggleRailExpanded] = useNavRailExpanded(railSizeClass);
  const undo = useUndoNotice();
  const noteSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.sizeClass = sizeClass;
    if (showNavRail) {
      root.dataset.shellChrome = 'docked';
      root.dataset.railExpanded = railExpanded ? 'true' : 'false';
    } else {
      root.dataset.shellChrome = 'compact';
      delete root.dataset.railExpanded;
    }
    return () => {
      delete root.dataset.sizeClass;
      delete root.dataset.shellChrome;
      delete root.dataset.railExpanded;
    };
  }, [sizeClass, showNavRail, railExpanded]);

  useEffect(() => {
    return () => {
      if (noteSaveTimerRef.current) clearTimeout(noteSaveTimerRef.current);
    };
  }, []);

  const handleSelectDate = useCallback((nextDate: string) => {
    setState((prev) => ({ ...prev, selectedDate: nextDate }));
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const delta = resolveBattlefieldArrowDayDelta(event, 'rtl');
      if (delta == null) return;
      event.preventDefault();
      setState((prev) => ({
        ...prev,
        selectedDate: addDaysToDate(prev.selectedDate, delta),
      }));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const summary = useMemo(() => deriveDaySummary(state), [state]);
  const isFuture = state.selectedDate > state.logicalToday;

  const handleTogglePillar = useCallback(
    (key: PillarKey) => {
      let previousPillars: PrototypeDayState['pillars'] | null = null;
      let nextChecked = false;
      setState((prev) => {
        previousPillars = { ...prev.pillars };
        nextChecked = !prev.pillars[key];
        return {
          ...prev,
          pillars: { ...prev.pillars, [key]: nextChecked },
        };
      });
      undo.show(nextChecked ? 'پایه ثبت شد.' : 'تیک پایه برداشته شد.', () => {
        if (!previousPillars) return;
        const restore = previousPillars;
        setState((prev) => ({ ...prev, pillars: restore }));
      });
    },
    [undo]
  );

  const handleToggleStepDone = useCallback(
    (stepId: string) => {
      let previousSteps: PrototypeDayState['goalSteps'] | null = null;
      let becomingDone = false;
      let isMissionRow = false;
      setState((prev) => {
        previousSteps = prev.goalSteps.map((s) => ({ ...s }));
        const effectiveId = deriveDaySummary(prev).effectiveMissionId;
        isMissionRow = effectiveId === stepId;
        const nextSteps = prev.goalSteps.map((step) => {
          if (step.id !== stepId) return step;
          becomingDone = step.status !== 'done';
          return { ...step, status: becomingDone ? ('done' as const) : ('unlogged' as const) };
        });
        return { ...prev, goalSteps: nextSteps };
      });
      const message = becomingDone
        ? isMissionRow
          ? 'مأموریت امروز ثبت شد.'
          : 'گام هدف ثبت شد.'
        : 'تیک گام هدف برداشته شد.';
      undo.show(message, () => {
        if (!previousSteps) return;
        const restore = previousSteps;
        setState((prev) => ({ ...prev, goalSteps: restore }));
      });
    },
    [undo]
  );

  const handleMarkStepMissed = useCallback(
    (stepId: string) => {
      let previousSteps: PrototypeDayState['goalSteps'] | null = null;
      setState((prev) => {
        previousSteps = prev.goalSteps.map((s) => ({ ...s }));
        return {
          ...prev,
          goalSteps: prev.goalSteps.map((step) =>
            step.id === stepId ? { ...step, status: 'missed' as const } : step
          ),
        };
      });
      undo.show('وضعیت «نشد» ثبت شد.', () => {
        if (!previousSteps) return;
        const restore = previousSteps;
        setState((prev) => ({ ...prev, goalSteps: restore }));
      });
    },
    [undo]
  );

  const handleClearStepMissed = useCallback(
    (stepId: string) => {
      let previousSteps: PrototypeDayState['goalSteps'] | null = null;
      setState((prev) => {
        previousSteps = prev.goalSteps.map((s) => ({ ...s }));
        return {
          ...prev,
          goalSteps: prev.goalSteps.map((step) =>
            step.id === stepId ? { ...step, status: 'unlogged' as const } : step
          ),
        };
      });
      undo.show('به «ثبت‌نشده» برگشت.', () => {
        if (!previousSteps) return;
        const restore = previousSteps;
        setState((prev) => ({ ...prev, goalSteps: restore }));
      });
    },
    [undo]
  );

  const handleSetMission = useCallback(
    (stepId: string) => {
      let previousFocus: string | null = null;
      setState((prev) => {
        previousFocus = prev.focusGoalStepId;
        return { ...prev, focusGoalStepId: stepId };
      });
      undo.show('به‌عنوان «مأموریت امروز» انتخاب شد.', () => {
        setState((prev) => ({ ...prev, focusGoalStepId: previousFocus }));
      });
    },
    [undo]
  );

  const handleNoteChange = useCallback((nextText: string) => {
    setState((prev) => ({ ...prev, noteText: nextText, noteSyncState: 'saving' }));
    if (noteSaveTimerRef.current) clearTimeout(noteSaveTimerRef.current);
    noteSaveTimerRef.current = setTimeout(() => {
      setState((prev) => ({ ...prev, noteSyncState: 'synced' }));
    }, 450);
  }, []);

  const noop = useCallback(() => {}, []);

  return (
    <div
      className="min-h-dvh surface-z0 text-role-primary flex flex-col w-full max-w-full"
      data-size-class={sizeClass}
      dir="rtl"
    >
      {!showNavRail ? (
        <header
          id="top-hub-bar"
          className="sticky top-0 layer-sticky surface-shell border-b border-subtle pt-safe select-none"
          dir="rtl"
        >
          <PageContainer padding="hub" className="top-hub-titlebar-content relative">
            <div className="flex items-center justify-between h-14 gap-2">
              <div className="flex items-center gap-2 min-w-0 shrink">
                <Button
                  variant="ghost"
                  type="button"
                  onClick={noop}
                  aria-label="بوشیدو — میدان"
                  className="h-9 min-w-11 px-1 inline-flex items-center justify-center shrink-0 focus-ring-tactical"
                >
                  <BushidoLogo variant="mark-white" size={28} className="h-7" decorative />
                </Button>

                <Button
                  variant="secondary"
                  type="button"
                  onClick={noop}
                  aria-label={`انتخاب فصل، فصل فعلی: ${state.cycleLabel}`}
                  className="h-9 min-w-11 px-3 text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-ring-tactical"
                >
                  <span className="w-2 h-2 radius-pill bg-success-bold shrink-0" aria-hidden="true" />
                  <span>{state.cycleLabel}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-role-muted shrink-0" aria-hidden="true" />
                </Button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div
                  className="entity-status-badge h-9 bg-streak-subtle border border-streak-subtle text-streak px-3 inline-flex items-center gap-1"
                  aria-label={`زنجیرهٔ این فصل: ${toPersianDigits(state.streakDays)} روز`}
                >
                  <Flame className="w-3.5 h-3.5 text-streak shrink-0 fill-current" aria-hidden="true" />
                  <span className="font-mono font-bold">
                    {toPersianDigits(state.streakDays)} روز
                  </span>
                </div>

                <Button
                  variant="secondary"
                  type="button"
                  onClick={noop}
                  aria-label="حساب کاربری"
                  className="h-9 min-w-11 px-2 inline-flex items-center justify-center shrink-0 focus-ring-tactical"
                >
                  <User className="w-4 h-4 text-role-secondary" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </PageContainer>
        </header>
      ) : null}

      {showNavRail && (sizeClass === 'medium' || sizeClass === 'expanded') ? (
        <NavbarNavRail
          activeTab="battlefield"
          displayedIncompleteCount={0}
          handleTabClick={noop}
          mainTabs={PROTOTYPE_TABS}
          metrics={{ elapsedDays: 12, pureStreak: state.streakDays }}
          sizeClass={sizeClass}
          userProfile={{ isVip: true, isAdmin: false }}
          railExpanded={railExpanded}
          onToggleRailExpanded={toggleRailExpanded}
          brand={
            <Button
              variant="ghost"
              type="button"
              onClick={noop}
              aria-label="بوشیدو — میدان"
              className={`h-11 w-full inline-flex items-center gap-2 px-2 focus-ring-tactical leading-none ${
                railExpanded ? 'justify-start' : 'justify-center'
              }`}
            >
              <BushidoLogo variant="mark-white" size={28} className="h-7 shrink-0" decorative />
              {railExpanded ? (
                <span className="font-bold text-sm text-role-primary truncate">بوشیدو</span>
              ) : null}
            </Button>
          }
          hub={
            <div id="top-hub-bar" className="flex flex-col gap-2 w-full">
              <Button
                variant="secondary"
                type="button"
                onClick={noop}
                aria-label={`انتخاب فصل، فصل فعلی: ${state.cycleLabel}`}
                className={`h-9 w-full px-3 text-xs font-bold inline-flex items-center gap-2 focus-ring-tactical ${
                  railExpanded ? 'justify-between' : 'justify-center'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 radius-pill bg-success-bold shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">
                    {railExpanded ? state.cycleLabel : toPersianDigits(1)}
                  </span>
                </span>
                {railExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 text-role-muted shrink-0" aria-hidden="true" />
                ) : null}
              </Button>

              <NavbarRailStreak
                pureStreak={state.streakDays}
                expanded={railExpanded}
                onOpen={noop}
              />
            </div>
          }
          account={
            <NavbarRailAccount
              expanded={railExpanded}
              activeTab="battlefield"
              userProfile={{ isVip: true, isAdmin: false }}
              onOpenAuthModal={noop}
              onOpenPaymentModal={noop}
              onSelectTab={noop}
            />
          }
        />
      ) : null}

      <main
        id="main-content"
        tabIndex={-1}
        className={`flex-1 w-full min-w-0 focus-container layout-shell-main ${
          showBottomNav ? 'layout-clear-bottom-nav' : 'pb-8 layout-main-offset-rail'
        }`}
      >
        <PageContainer padding="main" className="pt-4">
          <div id="battlefield-prototype-root" className="space-y-4 sm:space-y-6 w-full">
            <PrototypeDayNavigator
              selectedDate={state.selectedDate}
              logicalToday={state.logicalToday}
              cutoffHour={state.cutoffHour}
              showCutoffNotice={state.showCutoffNotice}
              onPrevDay={() => handleSelectDate(addDaysToDate(state.selectedDate, -1))}
              onNextDay={() => handleSelectDate(addDaysToDate(state.selectedDate, 1))}
              onJumpToToday={
                state.selectedDate !== state.logicalToday
                  ? () => handleSelectDate(state.logicalToday)
                  : undefined
              }
            />

            <PrototypeDayStatusBar
              pillarsDoneCount={summary.pillarsDoneCount}
              pillarsTotal={summary.pillarsTotal}
              isStandard={summary.isStandard}
              isMastery={summary.isMastery}
              hasGoals={summary.hasGoals}
              isMissionDone={summary.isMissionDone}
            />

            <PrototypePillarsSection
              pillars={state.pillars}
              pillarsDoneCount={summary.pillarsDoneCount}
              isLocked={isFuture}
              onTogglePillar={handleTogglePillar}
            />

            <PrototypeGoalsTodayBlock
              steps={state.goalSteps}
              effectiveMissionId={summary.effectiveMissionId}
              isLocked={isFuture}
              onToggleStepDone={handleToggleStepDone}
              onMarkStepMissed={handleMarkStepMissed}
              onClearStepMissed={handleClearStepMissed}
              onSetMission={handleSetMission}
              onOpenGoals={noop}
            />

            <PrototypeDailyNoteRow
              value={state.noteText}
              syncState={state.noteSyncState}
              isLocked={isFuture}
              onChange={handleNoteChange}
            />
          </div>
        </PageContainer>
      </main>

      {showBottomNav ? (
        <NavbarMobileNav
          activeTab="battlefield"
          displayedIncompleteCount={0}
          handleTabClick={noop}
          mainTabs={PROTOTYPE_TABS}
          metrics={{ elapsedDays: 12, pureStreak: state.streakDays }}
          shouldReduceMotion={shouldReduceMotion}
          userProfile={{ isVip: true, isAdmin: false }}
        />
      ) : null}

      <UndoNotice notice={undo.notice} onDone={undo.clear} />
    </div>
  );
};
