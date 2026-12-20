import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import { BattlefieldPrototypePage } from './features/battlefield/prototype/BattlefieldPrototypePage';
import { DeleteAccountPage } from './features/profile/DeleteAccountPage';
import { ErrorBoundary } from './shared/components/feedback/ErrorBoundary';
import { applyBuildStampToDocument, APP_BUILD_ID } from './shared/pwa/appBuildInfo';
import { initServiceWorkerUpdates } from './shared/pwa/swUpdateManager';
import { installTriggerOriginTracking } from './shared/motion/triggerOrigin';
import { installDataWriteObserver } from './sync/liveSync';
import '@fontsource-variable/vazirmatn/wght.css';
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

const normalizedPath =
  typeof window !== 'undefined' ? window.location.pathname.replace(/\/+$/, '') : '';
const isDeleteAccountPage = normalizedPath === '/delete-account';
const isBattlefieldPrototypePage =
  normalizedPath === '/prototype/battlefield' || normalizedPath === '/battlefield-prototype';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {isDeleteAccountPage ? (
        <DeleteAccountPage />
      ) : isBattlefieldPrototypePage ? (
        <BattlefieldPrototypePage />
      ) : (
        <App />
      )}
    </ErrorBoundary>
  </StrictMode>,
);
