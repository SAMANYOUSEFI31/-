import { useEffect } from 'react';
import { applyDocumentTitle } from '../pwa/documentTitle';

/** Sync `document.title` with the active main tab (PWA / desktop chrome). */
export function useDocumentTitle(activeTab: string): void {
  useEffect(() => {
    applyDocumentTitle(activeTab);
  }, [activeTab]);
}
