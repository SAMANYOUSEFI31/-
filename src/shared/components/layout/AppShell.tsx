import React from 'react';
import type { WindowSizeClass } from '../../layout/windowSizeClass';
import {
  prefersBottomNavigation,
  prefersNavigationRail,
} from '../../layout/windowSizeClass';

export interface AppShellProps {
  sizeClass: WindowSizeClass;
  children: React.ReactNode;
  className?: string;
  /** Optional top hub / header slot */
  header?: React.ReactNode;
  /** Compact bottom nav or medium+ rail — caller supplies the actual nav UI */
  navigation?: React.ReactNode;
  /** Main landmark content */
  mainProps?: React.HTMLAttributes<HTMLElement>;
}

/**
 * Structural Adaptive Shell primitive.
 * Applies `data-size-class` and layout region classes; does not own tab routing.
 * PR2 wires Navbar rail/bottom variants into the navigation slot.
 */
export function AppShell({
  sizeClass,
  children,
  className = '',
  header,
  navigation,
  mainProps,
}: AppShellProps) {
  const showBottomNav = prefersBottomNavigation(sizeClass);
  const showRail = prefersNavigationRail(sizeClass);
  const { className: mainClassName = '', ...restMain } = mainProps ?? {};

  return (
    <div
      className={`bushido-app-shell bushido-app-shell--${sizeClass} ${className}`.trim()}
      data-size-class={sizeClass}
      data-nav-bottom={showBottomNav ? 'true' : 'false'}
      data-nav-rail={showRail ? 'true' : 'false'}
    >
      {header ? (
        <div className="bushido-app-shell__header layout-shell-header">{header}</div>
      ) : null}

      <div className="bushido-app-shell__body layout-shell-body">
        {showRail && navigation ? (
          <aside
            className="bushido-app-shell__rail layout-rail"
            data-layout-region="rail"
            aria-label="ناوبری اصلی"
          >
            {navigation}
          </aside>
        ) : null}

        <main
          {...restMain}
          className={`bushido-app-shell__main layout-shell-main ${mainClassName}`.trim()}
          data-layout-region="main"
        >
          {children}
        </main>
      </div>

      {showBottomNav && navigation ? (
        <div
          className="bushido-app-shell__bottom-nav layout-bottom-nav"
          data-layout-region="bottom-nav"
        >
          {navigation}
        </div>
      ) : null}
    </div>
  );
}
