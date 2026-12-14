import React from 'react';
import { motion, LayoutGroup, useReducedMotion } from 'motion/react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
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
  displayedIncompleteCount: number;
  handleTabClick: (tabId: string) => void;
  mainTabs: NavRailTab[];
  metrics: { elapsedDays: number; pureStreak: number };
  sizeClass: Extract<WindowSizeClass, 'medium' | 'expanded'>;
  userProfile: { isVip: boolean; isAdmin?: boolean };
  /** ADR-018: user-controlled label visibility */
  railExpanded: boolean;
  onToggleRailExpanded: () => void;
  /** ADR-030 §3: brand, cycle switcher and streak at the top of the rail. */
  hub?: React.ReactNode;
  /** ADR-030 §3: account / VIP / admin at the foot of the rail. */
  account?: React.ReactNode;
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
 * Medium/Expanded Navigation Rail — floating inset panel that also carries the hub
 * (brand, cycle, streak, account); there is no top bar on medium+ (ADR-030 §3).
 * Collapsed = icon-only; expanded = labels. Active: soft fill + logical start edge.
 */
export const NavbarNavRail: React.FC<NavbarNavRailProps> = ({
  activeTab,
  handleTabClick,
  mainTabs,
  metrics,
  sizeClass,
  userProfile,
  railExpanded,
  onToggleRailExpanded,
  hub,
  account,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const showFullLabel = railExpanded;

  return (
    <LayoutGroup id="navRailGroup">
      <aside
        id="bushido-nav-rail"
        className="bushido-nav-rail bushido-nav-rail--floating layout-rail fixed surface-shell border-subtle radius-modal shadow-dropdown p-2 flex flex-col gap-1 select-none"
        style={{ zIndex: 'var(--z-sticky-header)' }}
        data-size-class={sizeClass}
        data-rail-expanded={railExpanded ? 'true' : 'false'}
        dir="rtl"
      >
        {hub ? <div className="pb-2 mb-1 w-full">{hub}</div> : null}
        <nav className="flex flex-col gap-1 w-full flex-1 min-h-0" aria-label="ناوبری اصلی">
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
                aria-label={tab.label}
                className={`relative w-full min-h-[44px] px-2 py-2 radius-component ${NAV_ITEM_ROW_CLASS} gap-1 cursor-pointer z-[var(--z-card)] transition-colors touch-manipulation focus-ring-tactical ${
                  isActive
                    ? 'text-crimson font-bold'
                    : 'text-role-secondary hover:text-role-primary'
                }`}
              >
                {isActive && (
                  <>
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
                    <span className="bushido-nav-rail__active-edge" aria-hidden="true" />
                  </>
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
                        className="w-2 h-2 radius-capsule bg-amber animate-pulse motion-reduce:animate-none absolute -top-0.5 -end-1 z-[var(--z-card-inner)] shadow-subtle"
                        aria-hidden="true"
                      />
                      <span className="sr-only">(نقطه عطف جدید در دسترس است)</span>
                    </>
                  )}
                </span>

                {showFullLabel ? (
                  <span
                    className={`${NAV_ITEM_LABEL_CLASS} text-xs whitespace-nowrap transition-colors motion-fast ${
                      isActive ? 'text-crimson font-black' : 'text-role-secondary font-semibold'
                    }`}
                  >
                    {label}
                  </span>
                ) : (
                  <span className="sr-only">{tab.label}</span>
                )}
              </button>
            );
          })}
        </nav>

        {account ? <div className="mt-auto w-full">{account}</div> : null}
        <button
          type="button"
          className={`${account ? '' : 'mt-auto '}w-full min-h-[44px] px-2 radius-component inline-flex items-center gap-2 text-role-muted hover:text-role-primary hover:surface-z2 cursor-pointer touch-manipulation focus-ring-tactical transition-colors ${railExpanded ? 'justify-start' : 'justify-center'}`}
          aria-expanded={railExpanded}
          aria-controls="bushido-nav-rail"
          aria-label={railExpanded ? 'جمع کردن نوار ناوبری' : 'باز کردن نوار ناوبری'}
          title={railExpanded ? 'جمع کردن' : 'باز کردن'}
          onClick={onToggleRailExpanded}
        >
          {railExpanded ? (
            <PanelLeftClose className="w-5 h-5 shrink-0" aria-hidden="true" />
          ) : (
            <PanelLeftOpen className="w-5 h-5 shrink-0" aria-hidden="true" />
          )}
          {showFullLabel ? (
            <span className="text-xs font-semibold whitespace-nowrap">
              {railExpanded ? 'جمع کردن' : 'باز کردن'}
            </span>
          ) : null}
        </button>
      </aside>
    </LayoutGroup>
  );
};
