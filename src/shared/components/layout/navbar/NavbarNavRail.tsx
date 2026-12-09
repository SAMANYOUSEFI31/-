import React from 'react';
import { motion, LayoutGroup, useReducedMotion } from 'motion/react';
import { toPersianDigits } from '../../../utils/numberUtils';
import type { WindowSizeClass } from '../../../layout/windowSizeClass';
export interface NavRailTab {
  id: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface NavbarNavRailProps {
  activeTab: string;
  displayedDebtCount: number;
  handleTabClick: (tabId: string) => void;
  mainTabs: NavRailTab[];
  metrics: { elapsedDays: number; pureStreak: number };
  sizeClass: Extract<WindowSizeClass, 'medium' | 'expanded'>;
  userProfile: { isVip: boolean; isAdmin?: boolean };
}

function isCanonicalActive(activeTab: string, tabId: string): boolean {
  if (tabId === 'dashboard') {
    return activeTab === 'dashboard' || activeTab === 'cycle' || activeTab === 'court' || activeTab === 'database';
  }
  if (tabId === 'profile') {
    return (
      activeTab === 'profile' ||
      activeTab === 'settings' ||
      activeTab === 'habits' ||
      activeTab === 'support'
    );
  }
  return activeTab === tabId;
}

/**
 * Medium/Expanded Navigation Rail — calm vertical destinations (RTL inline-start).
 * Compact keeps the floating bottom capsule; this rail replaces header tab strips.
 */
export const NavbarNavRail: React.FC<NavbarNavRailProps> = ({
  activeTab,
  displayedDebtCount,
  handleTabClick,
  mainTabs,
  metrics,
  sizeClass,
  userProfile,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const showFullLabel = sizeClass === 'expanded';

  return (
    <LayoutGroup id="navRailGroup">
      <aside
        className="bushido-nav-rail layout-rail fixed z-30 top-[var(--header-offset-mobile)] sm:top-[var(--header-offset-desktop)] bottom-0 inset-inline-start-0 surface-shell border-e border-subtle pt-3 pb-safe px-1.5 flex flex-col gap-1 select-none"
        data-size-class={sizeClass}
        dir="rtl"
      >
        <nav className="flex flex-col gap-1 w-full" aria-label="ناوبری اصلی">
          {mainTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = isCanonicalActive(activeTab, tab.id);
            const hasDebtAlert = tab.id === 'battlefield' && displayedDebtCount > 0;
            const hasMilestoneAlert =
              tab.id === 'profile' &&
              !userProfile.isVip &&
              (metrics.elapsedDays >= 30 || metrics.pureStreak >= 7);
            const label = showFullLabel ? tab.label : tab.shortLabel;

            return (
              <button
                key={tab.id}
                type="button"
                data-rail-item=""
                onClick={() => handleTabClick(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                title={tab.label}
                className={`relative w-full min-h-[44px] px-1.5 py-2 radius-component flex flex-col xl:flex-row items-center justify-center gap-1 xl:gap-2 cursor-pointer z-10 transition-colors touch-manipulation focus-ring-tactical ${
                  isActive
                    ? 'text-crimson font-bold'
                    : 'text-role-secondary hover:text-role-primary'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId={shouldReduceMotion ? undefined : 'railActiveTabIndicator'}
                    layout={shouldReduceMotion ? false : 'position'}
                    className="absolute inset-0 radius-component surface-z2 border-none shadow-xs -z-10 pointer-events-none"
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: [0.2, 0, 0, 1] }
                    }
                  />
                )}

                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className={`w-5 h-5 shrink-0 transition-colors motion-fast ${
                      isActive ? 'text-crimson' : 'text-role-secondary'
                    }`}
                  />
                  {hasDebtAlert && !isActive && (
                    <>
                      <span
                        className="w-2 h-2 radius-capsule bg-debt animate-ping motion-reduce:animate-none absolute -top-0.5 -right-1 z-20"
                        aria-hidden="true"
                      />
                      <span className="sr-only">
                        ({toPersianDigits(displayedDebtCount)} بدهی باز)
                      </span>
                    </>
                  )}
                  {hasMilestoneAlert && !isActive && (
                    <>
                      <span
                        className="w-2 h-2 radius-capsule bg-amber animate-pulse motion-reduce:animate-none absolute -top-0.5 -right-1 z-20 shadow-subtle"
                        aria-hidden="true"
                      />
                      <span className="sr-only">(نقطه عطف جدید در دسترس است)</span>
                    </>
                  )}
                </span>

                <span
                  className={`text-[10px] xl:text-xs leading-none whitespace-nowrap transition-colors motion-fast ${
                    isActive ? 'text-crimson font-black' : 'text-role-secondary font-semibold'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      </aside>
    </LayoutGroup>
  );
};
