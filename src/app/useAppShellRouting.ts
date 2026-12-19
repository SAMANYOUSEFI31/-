import { useEffect } from 'react';
import { resolveTabFromPath } from './routing/routerUtils';
import { isFeatureEnabled, type FeatureFlags } from '../../shared/config/featureFlags';
import { useDocumentTitle } from '../shared/hooks/useDocumentTitle';

/**
 * Shell routing effects: popstate sync, initial replace, scroll reset, goals flag-off.
 */
export function useAppShellRouting(options: {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  featureFlags: FeatureFlags;
  navigateTab: (tab: string, opts?: { replace?: boolean }) => void;
  onBrowserBackDismissLayers: () => void;
}) {
  const {
    activeTab,
    setActiveTab,
    featureFlags,
    navigateTab,
    onBrowserBackDismissLayers,
  } = options;

  // Phase R1B: Router popstate synchronization for browser back/forward and edge-swipe back
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      const resolved = resolveTabFromPath(window.location.pathname);
      if (!resolved.isKnown) {
        window.history.replaceState({ tab: resolved.tab, inApp: true }, '', resolved.canonicalPath);
      }
      onBrowserBackDismissLayers();
      setActiveTab(resolved.tab);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [onBrowserBackDismissLayers, setActiveTab]);

  // Phase R1B: Initial load uses replace so the first history entry is clean
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const resolved = resolveTabFromPath(window.location.pathname);
    setActiveTab(resolved.tab);
    const cleanPath = resolved.isKnown
      ? window.location.pathname === '/'
        ? '/'
        : resolved.canonicalPath
      : '/battlefield';
    window.history.replaceState({ tab: resolved.tab, inApp: true }, '', cleanPath);
  }, [setActiveTab]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [activeTab]);

  useDocumentTitle(activeTab);

  useEffect(() => {
    if (activeTab === 'goals' && !isFeatureEnabled(featureFlags, 'goals')) {
      navigateTab('battlefield', { replace: true });
    }
  }, [activeTab, featureFlags, navigateTab]);
}
