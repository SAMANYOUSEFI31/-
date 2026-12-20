import { Badge } from '../../../design-system';
import React from 'react';
import { motion, LayoutGroup, useReducedMotion } from 'motion/react';

export interface SubTabItem<T extends string = string> {
  id: T;
  label: string;
  shortLabel?: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: string;
  hasAlert?: boolean;
  activeColor?: string;
}

interface ResponsiveSubTabBarProps<T extends string = string> {
  tabs: SubTabItem<T>[];
  activeTab: T;
  onSelectTab: (id: T) => void;
  layoutId?: string;
  className?: string;
  isSticky?: boolean;
}

/**
 * ResponsiveSubTabBar
 * Universal ergonomic sub-tab bar conforming to mobile UX standards:
 * - The label and icon respond to the actual width of each column, not the window.
 * - Fully fluid & responsive on tablet/desktop with full labels and badges
 * - Sticky positioning below the main app header (clearing pt-safe + header height) so users never have to scroll back up to switch tabs
 * - Uses ease-move layout indicator for restrained tactile feedback
 * - Synchronized color transitions: Icon and Label share identical direct color classes and transition timings (motion-fast)
 * - Touch-manipulation eliminates 300ms tap delay and sticky hover artifacts on mobile devices
 */
export function ResponsiveSubTabBar<T extends string = string>({
  tabs,
  activeTab,
  onSelectTab,
  layoutId = 'activeSubTabIndicator',
  className = '',
  isSticky = true
}: ResponsiveSubTabBarProps<T>) {
  const shouldReduceMotion = useReducedMotion();
  const stickyClass = isSticky ? 'sticky-subtab-bar' : '';

  return (
    <div
      role="tablist"
      aria-orientation="horizontal"
      className={`${stickyClass} w-full max-w-full surface-z1 border-subtle p-1 radius-container flex items-center select-none relative ${className}`}
    >
      <LayoutGroup id={layoutId}>
        <div 
          className="w-full grid gap-1 min-w-0"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        >
          {tabs.map((tab, index) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const activeColorClass = tab.activeColor || 'text-role-primary';

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onSelectTab(tab.id)}
                onKeyDown={(event) => {
                  const next = {
                    ArrowLeft: (index + 1) % tabs.length,
                    ArrowRight: (index + tabs.length - 1) % tabs.length,
                    Home: 0,
                    End: tabs.length - 1,
                  }[event.key];
                  if (next === undefined) return;
                  event.preventDefault();
                  event.stopPropagation();
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
                  onSelectTab(tabs[next].id);
                }}
                className="@container layout-nav-row w-full radius-control cursor-pointer flex items-center justify-center gap-1 whitespace-nowrap leading-none relative z-10 select-none active:scale-95 motion-reduce:transform-none focus-ring-tactical touch-manipulation group"
              >
                {isActive && (
                  <motion.div
                    layoutId={shouldReduceMotion ? undefined : layoutId}
                    layout={shouldReduceMotion ? false : "position"}
                    className="absolute inset-0 radius-control bg-selected border-none -z-10 pointer-events-none"
                    transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: shouldReduceMotion ? 'linear' : [0.2, 0, 0, 1] }}
                  />
                )}

                {Icon && (
                  <Icon
                    className={`layout-tab-icon w-4 h-4 shrink-0 relative z-10 transition-colors motion-fast ${
                      isActive ? activeColorClass : 'text-role-secondary group-hover:text-role-primary'
                    }`}
                  />
                )}

                {/* Mobile uses shortLabel when provided to avoid ellipsis on 3-up admin tabs */}
                <span
                  className={`relative z-10 transition-colors motion-fast whitespace-nowrap text-sm ${
 isActive
 ? `${activeColorClass} font-bold`
                      : 'text-role-secondary font-bold group-hover:text-role-primary'
                  }`}
                >
                  <span className="layout-tab-short">{tab.shortLabel || tab.label}</span>
                  <span className="layout-tab-long">{tab.label}</span>
                </span>

                {/* Optional badge */}
                {tab.badge && (
                  <Badge className="hidden md:inline-flex relative z-10 shrink-0">
                    {tab.badge}
                  </Badge>
                )}

                {/* Optional alert ping */}
                {tab.hasAlert && (
                  <span className="w-2 h-2 radius-pill bg-danger-bold animate-pulse shrink-0 relative z-10" />
                )}
              </button>
            );
          })}
        </div>
      </LayoutGroup>
    </div>
  );
}
