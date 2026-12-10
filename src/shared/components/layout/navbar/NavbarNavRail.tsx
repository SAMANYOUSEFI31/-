import React from 'react';
import { motion, LayoutGroup, useReducedMotion } from 'motion/react';
import type { WindowSizeClass } from '../../../layout/windowSizeClass';
import {
  NAV_ITEM_ICON_BOX_CLASS,
  NAV_ITEM_LABEL_CLASS,
  NAV_ITEM_ROW_CLASS,
} from '../navAlignmentContract';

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
  if (tabId === 'goals') {
    return activeTab === 'goals';
  }
  return activeTab === tabId;
}

/**
 * Medium/Expanded Navigation Rail — calm vertical destinations (RTL inline-start).
 * Compact keeps the floating bottom capsule; this rail replaces header tab strips.
 * Icons start-align on one vertical line (R-NAV-ALIGN / principle 2).
 */
export const NavbarNavRail: React.FC<NavbarNavRailProps> = ({
  activeTab,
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
        className="bushido-nav-rail layout-rail fixed z-[var(--z-sticky-subtab)] top-[var(--header-offset-mobile)] sm:top-[var(--header-offset-desktop)] bottom-0 inset-inline-start-0 surface-shell border-e border-subtle pt-3 pb-safe px-1.5 flex flex-col gap-1 select-none"
        data-size-class={sizeClass}
        dir="rtl"
      >
        <nav className="flex flex-col gap-1 w-full" aria-label="ناوبری اصلی">
          {mainTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = isCanonicalActive(activeTab, tab.id);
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
                className={`relative w-full min-h-[44px] px-1.5 py-2 radius-component ${NAV_ITEM_ROW_CLASS} gap-1 xl:gap-2 cursor-pointer z-[var(--z-card)] transition-colors touch-manipulation focus-ring-tactical ${
                  isActive
                    ? 'text-crimson font-bold'
                    : 'text-role-secondary hover:text-role-primary'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId={shouldReduceMotion ? undefined : 'railActiveTabIndicator'}
                    layout={shouldReduceMotion ? false : 'position'}
                    className="absolute inset-0 radius-component surface-z2 border-none shadow-xs z-[-1] pointer-events-none"
                    transition={
                      shouldReduceMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: [0.2, 0, 0, 1] }
                    }
                  />
                )}

                <span className={`relative ${NAV_ITEM_ICON_BOX_CLASS}`}>
                  <Icon
                    className={`w-5 h-5 shrink-0 transition-colors motion-fast ${
                      isActive ? 'text-crimson' : 'text-role-secondary'
                    }`}
                  />
                  {hasMilestoneAlert && !isActive && (
                    <>
                      <span
                        className="w-2 h-2 radius-capsule bg-amber animate-pulse motion-reduce:animate-none absolute -top-0.5 -inset-inline-end-1 z-[var(--z-card-inner)] shadow-subtle"
                        aria-hidden="true"
                      />
                      <span className="sr-only">(نقطه عطف جدید در دسترس است)</span>
                    </>
                  )}
                </span>

                <span
                  className={`${NAV_ITEM_LABEL_CLASS} text-[10px] xl:text-xs whitespace-nowrap transition-colors motion-fast ${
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
