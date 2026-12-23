/**
 * Bushido Discipline OS — Client Router Utilities
 * 
 * Provides minimal, zero-dependency History API routing for primary shells:
 * - / or /battlefield → Battlefield (default)
 * - /dashboard → Command / Cycle dashboard
 * - /account → «حساب» (aliases: /more, /profile); its pages: /settings, /help, /support (ADR-048)
 * - /archives → Archives and cycle history
 * - /admin → System administration panel
 *
 * Route Scheme for Archives:
 * In Bushido Discipline OS, Archives represents the historical cycles and performance ledger.
 * It is registered as a dedicated top-level URL: `/archives`.
 * For user flexibility and semantic consistency, `/more/archives` as well as legacy aliases
 * (`/database`, `/court`) are seamlessly routed to this same Archives view.
 */

export interface ResolvedRoute {
  tab: string;
  canonicalPath: string;
  isKnown: boolean;
}

export interface RouterHistoryState {
  tab: string;
  inApp?: boolean;
}

/**
 * Normalizes a raw pathname: removes query parameters, hash fragments,
 * collapses trailing slashes, and lowercases for deterministic matching.
 */
export function normalizePathname(rawPath: string): string {
  if (!rawPath) return '/';
  const withoutQueryOrHash = rawPath.split('?')[0].split('#')[0].trim().toLowerCase();
  const withoutTrailingSlash = withoutQueryOrHash.replace(/\/+$/, '');
  return withoutTrailingSlash === '' ? '/' : withoutTrailingSlash;
}

/**
 * Resolves an active tab and canonical path from any given URL pathname.
 */
export function resolveTabFromPath(pathname: string): ResolvedRoute {
  const path = normalizePathname(pathname);

  // Battlefield (default landing)
  if (path === '/' || path === '/battlefield') {
    return {
      tab: 'battlefield',
      canonicalPath: path === '/' ? '/' : '/battlefield',
      isKnown: true
    };
  }

  // Dashboard / Cycle Command Center
  if (path === '/dashboard' || path === '/cycle') {
    return {
      tab: 'dashboard',
      canonicalPath: '/dashboard',
      isKnown: true
    };
  }

  // «حساب» (ADR-048). The tab was «بیشتر» at /more; old links keep working.
  if (path === '/account' || path === '/more' || path === '/profile') {
    return {
      tab: 'profile',
      canonicalPath: '/account',
      isKnown: true
    };
  }

  // Pages of «حساب»: each has its own address, so Back returns to the list.
  if (path === '/settings' || path === '/help' || path === '/support') {
    return {
      tab: path.slice(1),
      canonicalPath: path,
      isKnown: true
    };
  }

  // Archives / History View
  // Route Scheme: /archives is the primary canonical route, with /more/archives,
  // /database, and /court supported as seamless aliases.
  if (
    path === '/archives' || 
    path === '/more/archives' || 
    path === '/database' || 
    path === '/court'
  ) {
    return {
      tab: 'archives',
      canonicalPath: '/archives',
      isKnown: true
    };
  }

  // Admin View
  if (path === '/admin') {
    return {
      tab: 'admin',
      canonicalPath: '/admin',
      isKnown: true
    };
  }

  // Bootcamp Offer (digitized guide10 curriculum)
  if (path === '/bootcamp' || path === '/more/bootcamp') {
    return {
      tab: 'bootcamp',
      canonicalPath: '/bootcamp',
      isKnown: true
    };
  }

  // Goals (hierarchical commitments; flag-gated in UI)
  if (path === '/goals' || path === '/more/goals') {
    return {
      tab: 'goals',
      canonicalPath: '/goals',
      isKnown: true
    };
  }

  // Unknown path fallback → redirects to default battlefield
  return {
    tab: 'battlefield',
    canonicalPath: '/battlefield',
    isKnown: false
  };
}

/**
 * Returns the canonical URL path corresponding to a given tab identifier.
 */
export function getPathForTab(tab: string): string {
  switch (tab) {
    case 'battlefield':
      return '/battlefield';
    case 'dashboard':
    case 'cycle':
      return '/dashboard';
    case 'profile':
    case 'more':
      return '/account';
    case 'settings':
    case 'help':
    case 'support':
      return `/${tab}`;
    case 'archives':
    case 'database':
    case 'court':
      return '/archives';
    case 'admin':
      return '/admin';
    case 'bootcamp':
      return '/bootcamp';
    case 'goals':
      return '/goals';
    default:
      return '/battlefield';
  }
}

/**
 * Determines whether navigating to a target tab should push a new history entry.
 * Returns true if the target tab represents a navigation change from the current active tab/path,
 * and false if the user is already on that tab (preventing redundant history spam).
 */
export function shouldPushTab(currentPath: string, nextTab: string): boolean {
  const currentTab = resolveTabFromPath(currentPath).tab;
  const targetCanonicalTab = resolveTabFromPath(getPathForTab(nextTab)).tab;
  return currentTab !== targetCanonicalTab;
}
