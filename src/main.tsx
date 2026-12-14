import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './shared/components/feedback/ErrorBoundary';
import { applyBuildStampToDocument, APP_BUILD_ID } from './shared/pwa/appBuildInfo';
import { initServiceWorkerUpdates } from './shared/pwa/swUpdateManager';
import { installTriggerOriginTracking } from './shared/motion/triggerOrigin';
import { installDataWriteObserver } from './sync/liveSync';
import '@fontsource-variable/vazirmatn/wght.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './styles/tokens.css';
import './index.css';

/** @deprecated Prefer APP_BUILD_ID from shared/pwa/appBuildInfo */
export const APP_SW_VERSION = APP_BUILD_ID;

if (typeof window !== 'undefined') {
  applyBuildStampToDocument();
  initServiceWorkerUpdates();
  installTriggerOriginTracking();
  installDataWriteObserver();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
