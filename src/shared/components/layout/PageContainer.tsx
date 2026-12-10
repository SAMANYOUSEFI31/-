import React from 'react';

export type PageContainerPadding = 'main' | 'hub' | 'none';

export interface PageContainerProps {
  children: React.ReactNode;
  className?: string;
  /** Horizontal padding preset; hub matches Top Hub, main matches tab content. */
  padding?: PageContainerPadding;
  /** Extra classes for the titlebar / sticky regions that need a relative ancestor. */
  id?: string;
  role?: React.AriaRole;
}

const PADDING: Record<PageContainerPadding, string> = {
  main: 'px-3 sm:px-6 lg:px-8',
  hub: 'px-2.5 sm:px-6 lg:px-8',
  none: '',
};

/**
 * Shared page column after the nav rail (or full-bleed on compact).
 * Hub bar and main tab content must use the same max-width + centering so
 * header strips and body align. Later shell redesigns can restyle this one
 * component without rewiring every view.
 */
export function PageContainer({
  children,
  className = '',
  padding = 'main',
  id,
  role,
}: PageContainerProps) {
  return (
    <div
      id={id}
      role={role}
      className={`layout-app-frame w-full ${PADDING[padding]} ${className}`.trim()}
      data-layout="page-container"
    >
      {children}
    </div>
  );
}
