import React from 'react';
import { motion, LayoutGroup } from 'motion/react';

export interface MobileNavTab {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}

export interface NavbarMobileNavProps {
  activeTab: string;
  displayedIncompleteCount: number;
  handleTabClick: (tabId: string) => void;
  mainTabs: MobileNavTab[];
  metrics: { elapsedDays: number; pureStreak: number };
  shouldReduceMotion: boolean | null;
  userProfile: { isVip: boolean; isAdmin?: boolean };
}

function isCanonicalActive(activeTab: string, tabId: string): boolean {
  if (tabId === 'dashboard') {
    return activeTab === 'dashboard' || activeTab === 'cycle';
  }
  if (tabId === 'profile') {
    return (
      activeTab === 'profile' ||
      activeTab === 'settings' ||
      activeTab === 'habits' ||
      activeTab === 'support' ||
      activeTab === 'archives' ||
      activeTab === 'court' ||
      activeTab === 'database'
    );
  }
  if (tabId === 'goals') {
    return activeTab === 'goals';
  }
  return activeTab === tabId;
}

/** Compact-only floating bottom capsule. Hidden for medium/expanded (Navigation Rail). */
export const NavbarMobileNav: React.FC<NavbarMobileNavProps> = ({
  activeTab,
  handleTabClick,
  mainTabs,
  metrics,
  shouldReduceMotion,
  userProfile,
}) => {
  const colsClass =
    mainTabs.length >= 4
      ? 'grid-cols-4'
      : mainTabs.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-3';

  return (
    <LayoutGroup id="mobileBottomNavGroup">
      <div
        className="bushido-bottom-nav fixed bottom-0 inset-x-0 layer-sticky pointer-events-none flex justify-center px-2 sm:px-4 pb-safe mb-3 select-none"
        data-layout-region="bottom-nav"
        data-nav-count={mainTabs.length}
        dir="rtl"
      >
        <nav
          className="pointer-events-auto w-full max-w-sm sm:max-w-md surface-shell border-subtle shadow-overlay radius-pill p-2"
          aria-label="ناوبری اصلی همراه"
        >
          <div className={`grid ${colsClass} relative min-h-12 items-center gap-0.5`}>
            {mainTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = isCanonicalActive(activeTab, tab.id);
              const hasMilestoneAlert =
                tab.id === 'profile' &&
                !userProfile.isVip &&
                (metrics.elapsedDays >= 30 || metrics.pureStreak >= 7);
              const label = tab.shortLabel || tab.label;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabClick(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`h-full min-h-11 min-w-11 w-full flex flex-col items-center justify-center relative cursor-pointer z-10 transition-colors touch-manipulation radius-pill focus-ring-tactical ${
                    isActive
                      ? 'font-bold text-role-primary'
                      : 'text-role-secondary hover:text-role-primary active:scale-95'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId={shouldReduceMotion ? undefined : 'activeTabIndicator'}
                      layout={shouldReduceMotion ? false : 'position'}
                      className="absolute inset-0 radius-pill bg-selected border-none pointer-events-none"
                      transition={{
                        duration: shouldReduceMotion ? 0 : 0.2,
                        ease: shouldReduceMotion ? 'linear' : [0.2, 0, 0, 1],
                      }}
                    />
                  )}

                  <div className="relative flex items-center justify-center">
                    <Icon
                      className={`w-5 h-5 relative z-10 transition-colors motion-fast ${
                        isActive ? 'text-role-primary' : 'text-role-secondary'
                      }`}
                    />

                    {hasMilestoneAlert && !isActive && (
                      <>
                        <span
                          className="w-2 h-2 radius-pill bg-reward-bold animate-pulse motion-reduce:animate-none absolute -top-0.5 -end-1 z-20 shadow-raised"
                          aria-hidden="true"
                        />
                        <span className="sr-only">(نقطه عطف جدید در دسترس است)</span>
                      </>
                    )}
                  </div>

                  <span
                    className={`h-3.5 text-xs tracking-tight mt-0.5 leading-none whitespace-nowrap relative z-10 transition-colors motion-fast flex items-center justify-center ${
 isActive ? 'text-role-primary font-bold' : 'text-role-secondary'
 }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </LayoutGroup>
  );
};
