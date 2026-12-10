import { APP_BUILD_ID } from './appBuildInfo';
import {
  getUpdateSafetySnapshot,
  hasPendingOfflineQueueItems,
  isSafeToApplyAppUpdate
} from './updateSafety';
import { subscribeOfflineQueueSafetySignal } from './updateSafetySignals';

export type SwUpdateListener = (state: SwUpdateState) => void;

/** Hard blockers only — pending localStorage queue is advisory, never disables Apply. */
export type SwUpdateBlockedReason = 'in-flight' | 'form-input' | null;

export interface SwUpdateState {
  updateReady: boolean;
  applying: boolean;
  buildId: string;
  blockedReason: SwUpdateBlockedReason;
  /** Durable queue still has rows; reload is still allowed (data survives). */
  pendingQueue: boolean;
  /** Machine-readable blocking / advisory reason for banner + console. */
  diagnosticLine: string;
  /** Remote stamp declared a mandatory upgrade (forceUpdate / minClientBuild). */
  forced: boolean;
}

export interface RemoteBuildStamp {
  buildId?: string;
  stampedAt?: string;
  forceUpdate?: boolean;
  minClientBuild?: string | null;
}

const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const FOCUS_THROTTLE_MS = 20 * 1000;
const HIDDEN_AUTO_APPLY_MS = 8 * 1000;
/** Visible-tab idle before silent apply when hard-safe. */
const VISIBLE_IDLE_AUTO_APPLY_MS = 12 * 1000;
/**
 * Prefer draining the durable offline queue before silent auto-apply.
 * After this bound, silent apply proceeds anyway (queue survives reload).
 * Manual Apply is never held for this window.
 */
const QUEUE_SOFT_WAIT_MS = 20 * 1000;
const SAFETY_POLL_MS = 2 * 1000;
const BUILD_STAMP_POLL_MS = 60 * 1000;
const MAX_RELOAD_ATTEMPTS_PER_BUILD = 2;

let registration: ServiceWorkerRegistration | null = null;
let waitingWorker: ServiceWorker | null = null;
/** New SW already claimed this client; reload is deferred until safe. */
let pendingControllerReload = false;
let applyRequested = false;
let applying = false;
let forceUpdateRequired = false;
let lastCheckTime = 0;
let lastInteractionAt = Date.now();
/** When a pending update was first observed — starts the queue soft-wait clock. */
let updateReadySince = 0;
let hiddenTimer: ReturnType<typeof setTimeout> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
let safetyPollTimer: ReturnType<typeof setInterval> | null = null;
let lastLoggedDiagnostic: string | null = null;
const listeners = new Set<SwUpdateListener>();

function reloadAttemptKey(): string {
  return `bushido_sw_reload_attempts_${APP_BUILD_ID}`;
}

function reloadGuardKey(): string {
  return `bushido_sw_reloaded_${APP_BUILD_ID}`;
}

function readReloadAttempts(): number {
  try {
    const raw = sessionStorage.getItem(reloadAttemptKey());
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function bumpReloadAttempts(): number {
  const next = readReloadAttempts() + 1;
  try {
    sessionStorage.setItem(reloadAttemptKey(), String(next));
  } catch {
    // ignore quota / private mode
  }
  return next;
}

function resolveBlockedReason(
  safety: ReturnType<typeof getUpdateSafetySnapshot>
): SwUpdateState['blockedReason'] {
  if (safety.safe) return null;
  if (safety.inFlightMutations) return 'in-flight';
  if (safety.activeFormInput) return 'form-input';
  return null;
}

function hasPendingUpdate(): boolean {
  return Boolean(waitingWorker) || pendingControllerReload;
}

function markUpdateReadyClock(): void {
  if (hasPendingUpdate()) {
    if (!updateReadySince) updateReadySince = Date.now();
  } else {
    updateReadySince = 0;
  }
}

function queueSoftWaitActive(): boolean {
  if (!hasPendingOfflineQueueItems()) return false;
  if (!updateReadySince) return true;
  return Date.now() - updateReadySince < QUEUE_SOFT_WAIT_MS;
}

function emit(): void {
  markUpdateReadyClock();
  const safety = getUpdateSafetySnapshot();
  const updateReady = hasPendingUpdate();
  const blockedReason =
    updateReady && !safety.safe ? resolveBlockedReason(safety) : null;
  const state: SwUpdateState = {
    updateReady,
    applying,
    buildId: APP_BUILD_ID,
    blockedReason,
    pendingQueue: safety.pendingQueue,
    diagnosticLine: safety.diagnosticLine,
    forced: updateReady && forceUpdateRequired
  };

  if (
    updateReady &&
    safety.diagnosticLine &&
    safety.diagnosticLine !== lastLoggedDiagnostic
  ) {
    lastLoggedDiagnostic = safety.diagnosticLine;
    console.info('[PWA] update-safety', safety.diagnosticLine, {
      blockedReason,
      pendingQueue: safety.pendingQueue,
      foreignPending: safety.foreignPending,
      safe: safety.safe
    });
  }

  listeners.forEach((listener) => {
    try {
      listener(state);
    } catch (err) {
      console.warn('[PWA] Update listener failed:', err);
    }
  });
  syncSafetyPolling();
}

/** Re-read offline-queue / form safety and notify subscribers (no SW fetch). */
export function refreshUpdateSafety(): void {
  emit();
  if (hasPendingUpdate() && isSafeToApplyAppUpdate()) {
    scheduleSafeAutoApply();
  }
}

function syncSafetyPolling(): void {
  const needsPoll = hasPendingUpdate() && !applying;
  if (needsPoll && !safetyPollTimer) {
    safetyPollTimer = setInterval(() => {
      refreshUpdateSafety();
    }, SAFETY_POLL_MS);
  } else if (!needsPoll && safetyPollTimer) {
    clearInterval(safetyPollTimer);
    safetyPollTimer = null;
  }
}

function trackWaiting(worker: ServiceWorker | null | undefined): void {
  if (!worker) return;
  waitingWorker = worker;
  emit();
  scheduleSafeAutoApply();
}

function markPendingControllerReload(): void {
  pendingControllerReload = true;
  emit();
  scheduleSafeAutoApply();
}

function clearHiddenTimer(): void {
  if (hiddenTimer) {
    clearTimeout(hiddenTimer);
    hiddenTimer = null;
  }
}

function clearIdleTimer(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function noteUserInteraction(): void {
  lastInteractionAt = Date.now();
  if (hasPendingUpdate() && !applying) {
    scheduleSafeAutoApply();
  }
}

/**
 * Silent apply only at hard-safe moments (no form / no in-flight).
 * Prefers an empty durable queue for a bounded window, then proceeds anyway —
 * localStorage queue rows survive reload, so emptiness must never block forever.
 */
function trySafeAutoApply(reason: 'hidden' | 'idle' | 'navigation' | 'queue-drain' | 'force'): void {
  if (!hasPendingUpdate() || applying) return;
  if (!isSafeToApplyAppUpdate()) {
    emit();
    return;
  }
  // Soft preference: wait briefly for drain (force upgrades skip the wait).
  // When the queue empties, queueSoftWaitActive() is false and we proceed immediately.
  if (reason !== 'force' && queueSoftWaitActive()) {
    emit();
    return;
  }
  if (readReloadAttempts() >= MAX_RELOAD_ATTEMPTS_PER_BUILD) {
    emit();
    return;
  }
  void applyWaitingUpdate({ silent: true });
}

function scheduleSafeAutoApply(): void {
  clearHiddenTimer();
  clearIdleTimer();
  if (typeof document === 'undefined') return;
  if (!hasPendingUpdate() || applying) return;
  if (readReloadAttempts() >= MAX_RELOAD_ATTEMPTS_PER_BUILD) return;

  if (document.visibilityState === 'hidden') {
    hiddenTimer = setTimeout(() => {
      if (document.visibilityState !== 'hidden') return;
      trySafeAutoApply('hidden');
    }, HIDDEN_AUTO_APPLY_MS);
    return;
  }

  // Visible tab: only after a quiet idle window (or sooner when forced — still gated on safety).
  const idleMs = forceUpdateRequired
    ? Math.min(VISIBLE_IDLE_AUTO_APPLY_MS, 5 * 1000)
    : VISIBLE_IDLE_AUTO_APPLY_MS;
  const elapsed = Date.now() - lastInteractionAt;
  const wait = Math.max(0, idleMs - elapsed);
  idleTimer = setTimeout(() => {
    if (document.visibilityState !== 'visible') return;
    if (Date.now() - lastInteractionAt < idleMs) {
      scheduleSafeAutoApply();
      return;
    }
    trySafeAutoApply(forceUpdateRequired ? 'force' : 'idle');
  }, wait);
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
  if (!force && now - lastCheckTime < FOCUS_THROTTLE_MS) {
    // Still re-evaluate gating — queue may have drained while throttled.
    refreshUpdateSafety();
    return;
  }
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
  void pollRemoteBuildStamp();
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
      markPendingControllerReload();
    }
  };
  controller.postMessage({ type: 'CHECK_VERSION' }, [channel.port2]);
}

function interpretRemoteStamp(body: RemoteBuildStamp): void {
  if (!body.buildId || body.buildId === APP_BUILD_ID) return;

  markPendingControllerReload();

  const min = typeof body.minClientBuild === 'string' ? body.minClientBuild.trim() : '';
  const forced =
    body.forceUpdate === true ||
    (min.length > 0 && APP_BUILD_ID !== min);

  if (forced) {
    forceUpdateRequired = true;
  }
  emit();
  scheduleSafeAutoApply();
  void registration?.update().catch(() => {});
}

async function pollRemoteBuildStamp(): Promise<void> {
  try {
    const res = await fetch(`/bushido-build.json?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'same-origin'
    });
    if (!res.ok) return;
    const body = (await res.json()) as RemoteBuildStamp;
    interpretRemoteStamp(body);
  } catch {
    // Offline or stamp missing — ignore.
  }
}

function reloadForUpdate(): void {
  if (readReloadAttempts() >= MAX_RELOAD_ATTEMPTS_PER_BUILD) {
    applyRequested = false;
    applying = false;
    emit();
    console.warn('[PWA] Reload attempt cap reached for build', APP_BUILD_ID);
    return;
  }

  const guard = reloadGuardKey();
  if (sessionStorage.getItem(guard) === 'true') {
    sessionStorage.removeItem(guard);
    applyRequested = false;
    waitingWorker = null;
    pendingControllerReload = false;
    applying = false;
    emit();
    return;
  }

  bumpReloadAttempts();
  sessionStorage.setItem(guard, 'true');
  window.location.reload();
}

export async function applyWaitingUpdate(options?: { silent?: boolean; force?: boolean }): Promise<boolean> {
  if (!hasPendingUpdate()) return false;
  if (!options?.force && !isSafeToApplyAppUpdate()) {
    emit();
    return false;
  }
  if (readReloadAttempts() >= MAX_RELOAD_ATTEMPTS_PER_BUILD) {
    emit();
    return false;
  }
  applying = true;
  applyRequested = true;
  emit();

  if (waitingWorker) {
    postSkipWaiting(waitingWorker);
    // If the worker was already past waiting (self-healed activate), still reload.
    if (pendingControllerReload) {
      reloadForUpdate();
    }
    return true;
  }

  if (pendingControllerReload) {
    reloadForUpdate();
    return true;
  }

  return false;
}

export function subscribeSwUpdate(listener: SwUpdateListener): () => void {
  listeners.add(listener);
  listener({
    updateReady: hasPendingUpdate(),
    applying,
    buildId: APP_BUILD_ID,
    blockedReason: null,
    pendingQueue: false,
    diagnosticLine: 'queue:none|hard:none|safe:true',
    forced: forceUpdateRequired
  });
  // Immediate safety pass so a waiting update shows the correct disabled reason.
  queueMicrotask(() => emit());
  return () => {
    listeners.delete(listener);
  };
}

export function getSwUpdateState(): SwUpdateState {
  markUpdateReadyClock();
  const safety = getUpdateSafetySnapshot();
  const updateReady = hasPendingUpdate();
  return {
    updateReady,
    applying,
    buildId: APP_BUILD_ID,
    blockedReason: updateReady && !safety.safe ? resolveBlockedReason(safety) : null,
    pendingQueue: safety.pendingQueue,
    diagnosticLine: safety.diagnosticLine,
    forced: updateReady && forceUpdateRequired
  };
}

/** Test helper — reset module singletons between cases. */
export function __resetSwUpdateManagerForTests(): void {
  registration = null;
  waitingWorker = null;
  pendingControllerReload = false;
  applyRequested = false;
  applying = false;
  forceUpdateRequired = false;
  lastCheckTime = 0;
  lastInteractionAt = Date.now();
  updateReadySince = 0;
  lastLoggedDiagnostic = null;
  clearHiddenTimer();
  clearIdleTimer();
  if (safetyPollTimer) {
    clearInterval(safetyPollTimer);
    safetyPollTimer = null;
  }
  listeners.clear();
}

/** Test helper — set when the pending-update soft-wait clock started. */
export function __setUpdateReadySinceForTests(ts: number): void {
  updateReadySince = ts;
}

/** Test helper — expose soft-wait constant for assertions. */
export function __getQueueSoftWaitMsForTests(): number {
  return QUEUE_SOFT_WAIT_MS;
}

/** Test helper — simulate a waiting worker without a real Service Worker API. */
export function __setWaitingWorkerForTests(worker: ServiceWorker | null): void {
  waitingWorker = worker;
  emit();
}

/** Test helper — simulate deferred reload after a self-healed controller claim. */
export function __setPendingControllerReloadForTests(value: boolean): void {
  pendingControllerReload = value;
  emit();
}

/** Test helper — mark forced upgrade path. */
export function __setForceUpdateRequiredForTests(value: boolean): void {
  forceUpdateRequired = value;
  emit();
}

/** Test helper — drive remote stamp interpretation without fetch. */
export function __interpretRemoteStampForTests(body: RemoteBuildStamp): void {
  interpretRemoteStamp(body);
}

/** Test helper — invoke silent safe apply (idle/navigation path). */
export function __trySafeAutoApplyForTests(
  reason: 'hidden' | 'idle' | 'navigation' | 'queue-drain' | 'force' = 'idle'
): void {
  trySafeAutoApply(reason);
}

/** Test helper — set last interaction timestamp. */
export function __setLastInteractionAtForTests(ts: number): void {
  lastInteractionAt = ts;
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
    // Self-healed SW may activate without an explicit SKIP_WAITING click.
    // Reload only when safe (or when the user already requested apply).
    if (applyRequested) {
      reloadForUpdate();
      return;
    }
    if (isSafeToApplyAppUpdate()) {
      applyRequested = true;
      reloadForUpdate();
      return;
    }
    markPendingControllerReload();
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

        setInterval(() => {
          void pollRemoteBuildStamp();
        }, BUILD_STAMP_POLL_MS);

        const onResume = () => {
          void checkForUpdates(false);
          scheduleSafeAutoApply();
        };

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            clearHiddenTimer();
            onResume();
          } else {
            scheduleSafeAutoApply();
          }
        });
        window.addEventListener('focus', onResume);
        window.addEventListener('pageshow', onResume);
        window.addEventListener('popstate', () => {
          void checkForUpdates(false);
          trySafeAutoApply('navigation');
        });

        // localStorage queue drains in another tab — re-evaluate gating.
        window.addEventListener('storage', (event) => {
          if (!event.key || event.key.includes('offline_queue')) {
            refreshUpdateSafety();
          }
        });

        // Same-tab queue persist/clear from sync layer.
        subscribeOfflineQueueSafetySignal(() => {
          refreshUpdateSafety();
          trySafeAutoApply('queue-drain');
        });

        // Visible-idle tracking
        const interactionEvents: Array<keyof WindowEventMap> = [
          'pointerdown',
          'keydown',
          'touchstart',
          'scroll'
        ];
        for (const evt of interactionEvents) {
          window.addEventListener(evt, noteUserInteraction, { passive: true });
        }

        // Soft navigation signal for SPA route changes
        const originalPush = history.pushState.bind(history);
        history.pushState = function pushStatePatched(...args: Parameters<History['pushState']>) {
          originalPush(...args);
          void checkForUpdates(false);
          trySafeAutoApply('navigation');
        };
      })
      .catch((error) => {
        console.warn('[PWA] ServiceWorker registration failed:', error);
      });
  };

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
}
