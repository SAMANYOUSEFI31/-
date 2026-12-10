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
  handleBottomNavTouchEnd: (e: React.TouchEvent) => void;
  handleBottomNavTouchStart: (e: React.TouchEvent) => void;
  handleTabClick: (tabId: string) => void;
  mainTabs: MobileNavTab[];
  metrics: { elapsedDays: number; pureStreak: number };
  shouldReduceMotion: boolean | null;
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

/** Compact-only floating bottom capsule. Hidden for medium/expanded (Navigation Rail). */
export const NavbarMobileNav: React.FC<NavbarMobileNavProps> = ({
  activeTab,
  handleBottomNavTouchEnd,
  handleBottomNavTouchStart,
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
        className="bushido-bottom-nav fixed bottom-0 inset-inline-0 z-[var(--z-mobile-nav)] pointer-events-none flex justify-center px-2 sm:px-4 pb-safe mb-2.5 sm:mb-3 select-none"
        data-layout-region="bottom-nav"
        data-nav-count={mainTabs.length}
        dir="rtl"
      >
        <nav
          className="pointer-events-auto w-full max-w-sm sm:max-w-md surface-shell border-subtle shadow-dropdown radius-capsule p-1.5 touch-pan-x"
          aria-label="ناوبری اصلی همراه"
          onTouchStart={handleBottomNavTouchStart}
          onTouchEnd={handleBottomNavTouchEnd}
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
                  className={`h-full min-h-[44px] min-w-[44px] w-full flex flex-col items-center justify-center relative cursor-pointer z-[var(--z-card)] transition-colors touch-manipulation radius-capsule focus-ring-tactical ${
                    isActive
                      ? 'font-bold text-crimson'
                      : 'text-role-secondary hover:text-role-primary active:scale-95'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId={shouldReduceMotion ? undefined : 'activeTabIndicator'}
                      layout={shouldReduceMotion ? false : 'position'}
                      className="absolute inset-0 radius-capsule surface-z2 border-none pointer-events-none shadow-xs"
                      transition={{
                        duration: shouldReduceMotion ? 0 : 0.2,
                        ease: shouldReduceMotion ? 'linear' : [0.2, 0, 0, 1],
                      }}
                    />
                  )}

                  <div className="relative flex items-center justify-center">
                    <Icon
                      className={`w-5 h-5 relative z-[var(--z-card)] transition-colors motion-fast ${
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
                  </div>

                  <span
                    className={`h-3.5 text-[10px] sm:text-[10.5px] tracking-tight mt-0.5 leading-none whitespace-nowrap relative z-[var(--z-card)] transition-colors motion-fast flex items-center justify-center ${
                      isActive ? 'text-crimson font-black' : 'text-role-secondary'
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
