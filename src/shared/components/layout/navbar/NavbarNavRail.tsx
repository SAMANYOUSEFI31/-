import React from 'react';
import { motion, LayoutGroup, useReducedMotion } from 'motion/react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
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
  userProfile: { hasPass: boolean; isAdmin?: boolean };
  /** ADR-018: user-controlled label visibility */
  railExpanded: boolean;
  onToggleRailExpanded: () => void;
  /** ADR-032: logo; shares the header row with the collapse toggle. */
  brand?: React.ReactNode;
  /** ADR-030 §3: cycle switcher and streak under the header. */
  hub?: React.ReactNode;
  /** ADR-030 §3: account / pass / admin at the foot of the rail. */
  account?: React.ReactNode;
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

/**
 * Medium/Expanded Navigation Rail — floating inset panel that also carries the hub
 * (brand, cycle, streak, account); there is no top bar on medium+ (ADR-030 §3).
 * Collapsed = centred icons; expanded = icon at the start + label. Active: soft fill + accent
 * icon/label (one signal; the start-edge bar was dropped, ADR-032).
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
  brand,
  hub,
  account,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const showFullLabel = railExpanded;

  return (
    <LayoutGroup id="navRailGroup">
      <aside
        id="bushido-nav-rail"
        className="bushido-nav-rail bushido-nav-rail--floating layout-rail fixed surface-shell border-subtle radius-overlay shadow-overlay p-2 flex flex-col gap-1 select-none"
        style={{ zIndex: 'var(--layer-sticky)' }}
        data-size-class={sizeClass}
        data-rail-expanded={railExpanded ? 'true' : 'false'}
        dir="rtl"
      >
        {/*
          Header: brand + collapse toggle together (sidebar convention). Expanded: one row,
          toggle at the inline end of the logo. Collapsed: toggle directly under the logo.
        */}
        <div className={`w-full flex gap-1 shrink-0 ${railExpanded ? 'flex-row items-center' : 'flex-col items-center'}`}>
          {brand ? <div className={railExpanded ? 'flex-1 min-w-0' : 'w-full'}>{brand}</div> : null}
          <button
            type="button"
            className="layout-nav-row shrink-0 w-12 radius-control inline-flex items-center justify-center text-role-muted hover:text-role-primary hover:surface-z2 cursor-pointer active:scale-95 touch-manipulation focus-ring-tactical transition-colors"
            aria-expanded={railExpanded}
            aria-controls="bushido-nav-rail"
            aria-label={railExpanded ? 'جمع کردن نوار ناوبری' : 'باز کردن نوار ناوبری'}
            title={railExpanded ? 'جمع کردن' : 'باز کردن'}
            onClick={onToggleRailExpanded}
          >
            {railExpanded ? (
              <PanelRightClose className="w-5 h-5 shrink-0" aria-hidden="true" />
            ) : (
              <PanelRightOpen className="w-5 h-5 shrink-0" aria-hidden="true" />
            )}
          </button>
        </div>
        {hub ? <div className="pb-2 mb-1 w-full shrink-0">{hub}</div> : null}
        <nav className="flex flex-col gap-1 w-full shrink-0" aria-label="ناوبری اصلی">
          {mainTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = isCanonicalActive(activeTab, tab.id);
            const hasMilestoneAlert =
              tab.id === 'profile' &&
              !userProfile.hasPass &&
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
                className={`relative w-full layout-nav-row px-3 py-2 radius-control ${showFullLabel ? NAV_ITEM_ROW_CLASS : NAV_ITEM_ROW_CLASS.replace('justify-start', 'justify-center')} gap-3 cursor-pointer active:scale-95 z-10 transition-colors touch-manipulation focus-ring-tactical ${
                  isActive
                    ? 'text-role-primary font-bold'
                    : 'text-role-secondary hover:text-role-primary'
                }`}
              >
                {isActive && (
                    <motion.div
                      layoutId={shouldReduceMotion ? undefined : 'railActiveTabIndicator'}
                      layout={shouldReduceMotion ? false : 'position'}
                      className="absolute inset-0 radius-control bg-selected border-none -z-10 pointer-events-none"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { duration: 0.2, ease: [0.2, 0, 0, 1] }
                      }
                    />
                )}

                <span className={`relative ${NAV_ITEM_ICON_BOX_CLASS}`}>
                  <Icon
                    className={`layout-nav-icon shrink-0 transition-colors motion-fast ${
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
                </span>

                {showFullLabel ? (
                  <span
                    className={`${NAV_ITEM_LABEL_CLASS} text-sm whitespace-nowrap transition-colors motion-fast ${
                      isActive ? 'text-role-primary font-bold' : 'text-role-secondary font-semibold'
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

        {account ? <div className="mt-auto pt-3 w-full shrink-0">{account}</div> : null}
      </aside>
    </LayoutGroup>
  );
};
