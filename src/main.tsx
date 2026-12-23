import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import { DeleteAccountPage } from './features/profile/DeleteAccountPage';
import { ErrorBoundary } from './shared/components/feedback/ErrorBoundary';
import { applyBuildStampToDocument, APP_BUILD_ID } from './shared/pwa/appBuildInfo';
import { initServiceWorkerUpdates } from './shared/pwa/swUpdateManager';
import { installTypedTextTracking } from './shared/pwa/typedText';
import { installTriggerOriginTracking } from './shared/motion/triggerOrigin';
import { installDataWriteObserver } from './sync/liveSync';
import '@fontsource-variable/vazirmatn/wght.css';
import './styles/tokens.css';
import './index.css';

/** @deprecated Prefer APP_BUILD_ID from shared/pwa/appBuildInfo */
export const APP_SW_VERSION = APP_BUILD_ID;

if (typeof window !== 'undefined') {
  applyBuildStampToDocument();
  installTypedTextTracking();
  initServiceWorkerUpdates();
  installTriggerOriginTracking();
  installDataWriteObserver();
}

const isDeleteAccountPage =
  typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/delete-account';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {isDeleteAccountPage ? <DeleteAccountPage /> : <App />}
    </ErrorBoundary>
  </StrictMode>,
);
