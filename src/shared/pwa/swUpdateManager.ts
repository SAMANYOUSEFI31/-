import { APP_BUILD_ID } from './appBuildInfo';
import { getUpdateSafetySnapshot, isSafeToApplyAppUpdate } from './updateSafety';

export type SwUpdateListener = (state: SwUpdateState) => void;

export interface SwUpdateState {
  updateReady: boolean;
  applying: boolean;
  buildId: string;
  blockedReason: 'pending-queue' | 'in-flight' | 'form-input' | null;
}

const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const FOCUS_THROTTLE_MS = 20 * 1000;
const HIDDEN_AUTO_APPLY_MS = 8 * 1000;

let registration: ServiceWorkerRegistration | null = null;
let waitingWorker: ServiceWorker | null = null;
let applyRequested = false;
let applying = false;
let lastCheckTime = 0;
let hiddenTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<SwUpdateListener>();

function emit(): void {
  const safety = getUpdateSafetySnapshot();
  let blockedReason: SwUpdateState['blockedReason'] = null;
  if (!safety.safe) {
    if (safety.pendingQueue) blockedReason = 'pending-queue';
    else if (safety.inFlightMutations) blockedReason = 'in-flight';
    else if (safety.activeFormInput) blockedReason = 'form-input';
  }
  const state: SwUpdateState = {
    updateReady: Boolean(waitingWorker),
    applying,
    buildId: APP_BUILD_ID,
    blockedReason: waitingWorker && !safety.safe ? blockedReason : null
  };
  listeners.forEach((listener) => {
    try {
      listener(state);
    } catch (err) {
      console.warn('[PWA] Update listener failed:', err);
    }
  });
}

function trackWaiting(worker: ServiceWorker | null | undefined): void {
  if (!worker) return;
  waitingWorker = worker;
  emit();
  scheduleHiddenAutoApply();
}

function clearHiddenTimer(): void {
  if (hiddenTimer) {
    clearTimeout(hiddenTimer);
    hiddenTimer = null;
  }
}

function scheduleHiddenAutoApply(): void {
  clearHiddenTimer();
  if (typeof document === 'undefined') return;
  if (document.visibilityState !== 'hidden') return;
  if (!waitingWorker) return;
  hiddenTimer = setTimeout(() => {
    if (document.visibilityState !== 'hidden') return;
    if (!waitingWorker) return;
    if (!isSafeToApplyAppUpdate()) {
      emit();
      return;
    }
    void applyWaitingUpdate({ silent: true });
  }, HIDDEN_AUTO_APPLY_MS);
}

function postSkipWaiting(worker: ServiceWorker): void {
  worker.postMessage({ type: 'SKIP_WAITING' });
}

function onInstalledWorker(worker: ServiceWorker): void {
  if (!navigator.serviceWorker.controller) {
    // First install: activate immediately — no previous shell to preserve.
    applyRequested = true;
    postSkipWaiting(worker);
    return;
  }
  trackWaiting(worker);
}

function bindRegistration(reg: ServiceWorkerRegistration): void {
  registration = reg;

  if (reg.waiting) {
    onInstalledWorker(reg.waiting);
  }

  reg.addEventListener('updatefound', () => {
    const installing = reg.installing;
    if (!installing) return;
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed') {
        onInstalledWorker(installing);
      }
    });
  });
}

async function checkForUpdates(force = false): Promise<void> {
  if (!registration) return;
  const now = Date.now();
  if (!force && now - lastCheckTime < FOCUS_THROTTLE_MS) return;
  lastCheckTime = now;
  try {
    await registration.update();
  } catch (err) {
    console.warn('[PWA] registration.update failed:', err);
  }
  if (registration.waiting) {
    onInstalledWorker(registration.waiting);
  }
  handshakeControllerVersion();
  emit();
}

function handshakeControllerVersion(): void {
  const controller = navigator.serviceWorker.controller;
  if (!controller || !registration) return;
  const channel = new MessageChannel();
  channel.port1.onmessage = (event) => {
    const swVer = event.data?.version;
    if (event.data?.type === 'SW_VERSION_RESPONSE' && swVer && swVer !== APP_BUILD_ID) {
      console.warn(`[PWA] Controller build mismatch: ${swVer} vs ${APP_BUILD_ID}`);
      controller.postMessage({ type: 'CLEAR_CACHE' });
      registration?.update().catch(() => {});
    }
  };
  controller.postMessage({ type: 'CHECK_VERSION' }, [channel.port2]);
}

export async function applyWaitingUpdate(options?: { silent?: boolean; force?: boolean }): Promise<boolean> {
  if (!waitingWorker) return false;
  if (!options?.force && !isSafeToApplyAppUpdate()) {
    emit();
    return false;
  }
  applying = true;
  applyRequested = true;
  emit();
  postSkipWaiting(waitingWorker);
  return true;
}

export function subscribeSwUpdate(listener: SwUpdateListener): () => void {
  listeners.add(listener);
  listener({
    updateReady: Boolean(waitingWorker),
    applying,
    buildId: APP_BUILD_ID,
    blockedReason: null
  });
  return () => {
    listeners.delete(listener);
  };
}

export function getSwUpdateState(): SwUpdateState {
  const safety = getUpdateSafetySnapshot();
  let blockedReason: SwUpdateState['blockedReason'] = null;
  if (waitingWorker && !safety.safe) {
    if (safety.pendingQueue) blockedReason = 'pending-queue';
    else if (safety.inFlightMutations) blockedReason = 'in-flight';
    else if (safety.activeFormInput) blockedReason = 'form-input';
  }
  return {
    updateReady: Boolean(waitingWorker),
    applying,
    buildId: APP_BUILD_ID,
    blockedReason
  };
}

/**
 * Registers the production service worker and wires focus / interval / navigation checks.
 * Dev mode unregisters workers to keep Vite HMR clean.
 */
export function initServiceWorkerUpdates(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  if (!import.meta.env.PROD) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      for (const reg of regs) reg.unregister();
    });
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const key of keys) {
          if (key.startsWith('bushido-')) caches.delete(key);
        }
      });
    }
    return;
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!applyRequested) return;
    const reloadKey = `bushido_sw_reloaded_${APP_BUILD_ID}`;
    if (sessionStorage.getItem(reloadKey) === 'true') {
      sessionStorage.removeItem(reloadKey);
      applyRequested = false;
      waitingWorker = null;
      applying = false;
      emit();
      return;
    }
    sessionStorage.setItem(reloadKey, 'true');
    window.location.reload();
  });

  const start = () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        bindRegistration(reg);
        void checkForUpdates(true);

        setInterval(() => {
          void checkForUpdates(true);
        }, UPDATE_CHECK_INTERVAL_MS);

        const onResume = () => {
          void checkForUpdates(false);
          scheduleHiddenAutoApply();
        };

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            clearHiddenTimer();
            onResume();
          } else {
            scheduleHiddenAutoApply();
          }
        });
        window.addEventListener('focus', onResume);
        window.addEventListener('pageshow', onResume);
        window.addEventListener('popstate', () => {
          void checkForUpdates(false);
        });

        // Soft navigation signal for SPA route changes
        const originalPush = history.pushState.bind(history);
        history.pushState = function pushStatePatched(...args: Parameters<History['pushState']>) {
          originalPush(...args);
          void checkForUpdates(false);
        };
      })
      .catch((error) => {
        console.warn('[PWA] ServiceWorker registration failed:', error);
      });
  };

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
}
