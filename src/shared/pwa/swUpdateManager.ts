import { APP_BUILD_ID } from './appBuildInfo';
import { isSafeToApplyAppUpdate } from './updateSafety';

/**
 * App update model (ADR-028) — the standard "silent update at a safe moment".
 *
 * 1. `sw.js` and the HTML are served no-cache, and HTML is network-first, so a
 *    fresh launch already runs the newest code.
 * 2. A new service worker installs and WAITS. The page decides when to switch:
 *    - waiting worker == the build this page already runs → activate it now,
 *      no reload (nothing on screen changes);
 *    - page is older than the new worker → switch + reload only while the app
 *      is hidden (user left the app / tab) and nothing would be lost
 *      (no in-flight save, no focused field, no open modal);
 *    - only if that safe hidden moment has not come for a long time while the
 *      app stays open does a small notice offer a one-tap reload.
 * 3. One reload per target build per session (no loops), no dead buttons.
 */

export const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;
const RESUME_CHECK_THROTTLE_MS = 60 * 1000;
/** Visible-only sessions: offer the manual notice after this long. */
export const NOTICE_AFTER_MS = 30 * 60 * 1000;
const PENDING_TICK_MS = 10 * 1000;
const VERSION_QUERY_TIMEOUT_MS = 3000;
const RELOADED_FOR_KEY = 'bushido_update_reloaded_for';
const DISMISSED_FOR_KEY = 'bushido_update_notice_dismissed_for';

export type UpdateAction =
  | 'none'
  | 'activate-silently'
  | 'activate-and-reload'
  | 'reload'
  | 'notice';

export interface UpdateDecisionInput {
  pageBuild: string;
  /** Build id of the installed-and-waiting worker, if any. */
  waitingBuild: string | null;
  /** Build id of the worker controlling this page, if any. */
  controllerBuild: string | null;
  visibility: 'visible' | 'hidden';
  safe: boolean;
  /** How long a newer build has been known while this page stayed old. */
  pendingMs: number;
  /** This session already reloaded once for the target build. */
  alreadyReloadedForTarget: boolean;
  noticeDismissedForTarget: boolean;
}

/** The newer build this page should move to, or null when the page is current. */
export function resolveTargetBuild(
  input: Pick<UpdateDecisionInput, 'pageBuild' | 'waitingBuild' | 'controllerBuild'>
): string | null {
  if (input.waitingBuild && input.waitingBuild !== input.pageBuild) return input.waitingBuild;
  if (input.controllerBuild && input.controllerBuild !== input.pageBuild) return input.controllerBuild;
  return null;
}

/** Pure decision table — the single place the update policy lives. */
export function decideUpdateAction(input: UpdateDecisionInput): UpdateAction {
  // Page already runs the new build (fresh launch): swap the worker, no reload.
  if (input.waitingBuild && input.waitingBuild === input.pageBuild) return 'activate-silently';

  const target = resolveTargetBuild(input);
  if (!target) return 'none';
  if (input.alreadyReloadedForTarget) return 'none';
  if (!input.safe) return 'none';

  if (input.visibility === 'hidden') {
    return input.waitingBuild ? 'activate-and-reload' : 'reload';
  }
  if (input.pendingMs >= NOTICE_AFTER_MS && !input.noticeDismissedForTarget) return 'notice';
  return 'none';
}

export interface SwUpdateState {
  /** Show the small fallback notice. */
  noticeVisible: boolean;
  applying: boolean;
}

type Listener = (state: SwUpdateState) => void;

let registration: ServiceWorkerRegistration | null = null;
let state: SwUpdateState = { noticeVisible: false, applying: false };
let pendingSince = 0;
let pendingTarget: string | null = null;
let reloadRequested = false;
let lastCheckAt = 0;
let evaluating = false;
let reevaluate = false;
let pendingTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<Listener>();

function setState(next: SwUpdateState): void {
  if (next.noticeVisible === state.noticeVisible && next.applying === state.applying) return;
  state = next;
  listeners.forEach((l) => {
    try {
      l(state);
    } catch (err) {
      console.warn('[PWA] update listener failed:', err);
    }
  });
}

function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // private mode / quota — the in-memory flow still works
  }
}

function queryWorkerBuild(worker: ServiceWorker | null | undefined): Promise<string | null> {
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), VERSION_QUERY_TIMEOUT_MS);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      const v = event.data?.type === 'SW_VERSION_RESPONSE' ? event.data.version : null;
      resolve(typeof v === 'string' && v.length > 0 ? v : null);
    };
    try {
      worker.postMessage({ type: 'CHECK_VERSION' }, [channel.port2]);
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

function syncPendingTimer(): void {
  const needs = Boolean(pendingTarget) && !state.applying;
  if (needs && !pendingTimer) {
    pendingTimer = setInterval(() => void evaluate(), PENDING_TICK_MS);
  } else if (!needs && pendingTimer) {
    clearInterval(pendingTimer);
    pendingTimer = null;
  }
}

function reloadFor(target: string): void {
  writeSession(RELOADED_FOR_KEY, target);
  window.location.reload();
}

function activateWaiting(withReload: boolean, target: string | null): void {
  const waiting = registration?.waiting;
  if (!waiting) return;
  if (withReload && target) {
    reloadRequested = true;
    pendingTarget = target;
    setState({ noticeVisible: false, applying: true });
  }
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

async function evaluate(): Promise<void> {
  if (!registration || state.applying) return;
  if (evaluating) {
    reevaluate = true;
    return;
  }
  evaluating = true;
  try {
    const [waitingBuild, controllerBuild] = await Promise.all([
      queryWorkerBuild(registration.waiting),
      queryWorkerBuild(navigator.serviceWorker.controller)
    ]);
    const input = {
      pageBuild: APP_BUILD_ID,
      // A waiting worker that does not answer is still a newer worker.
      waitingBuild: registration.waiting ? waitingBuild ?? 'unknown-waiting' : null,
      controllerBuild
    };
    const target = resolveTargetBuild(input);
    if (target !== pendingTarget) {
      pendingTarget = target;
      pendingSince = target ? Date.now() : 0;
    }
    const action = decideUpdateAction({
      ...input,
      visibility: document.visibilityState === 'hidden' ? 'hidden' : 'visible',
      safe: isSafeToApplyAppUpdate(),
      pendingMs: pendingSince ? Date.now() - pendingSince : 0,
      alreadyReloadedForTarget: Boolean(target) && readSession(RELOADED_FOR_KEY) === target,
      noticeDismissedForTarget: Boolean(target) && readSession(DISMISSED_FOR_KEY) === target
    });

    if (target && readSession(RELOADED_FOR_KEY) === target) {
      console.warn('[PWA] already reloaded once for', target, '— still on', APP_BUILD_ID);
    }

    switch (action) {
      case 'activate-silently':
        activateWaiting(false, null);
        break;
      case 'activate-and-reload':
        activateWaiting(true, target);
        break;
      case 'reload':
        setState({ noticeVisible: false, applying: true });
        reloadFor(target as string);
        break;
      default:
        setState({ noticeVisible: action === 'notice', applying: false });
    }
  } finally {
    evaluating = false;
    syncPendingTimer();
    if (reevaluate) {
      reevaluate = false;
      void evaluate();
    }
  }
}

async function checkForUpdate(force: boolean): Promise<void> {
  if (!registration) return;
  const now = Date.now();
  if (!force && now - lastCheckAt < RESUME_CHECK_THROTTLE_MS) {
    void evaluate();
    return;
  }
  lastCheckAt = now;
  try {
    await registration.update();
  } catch {
    // offline — try again on the next resume / interval
  }
  void evaluate();
}

/** User tapped the fallback notice. Same gate as the automatic path. */
export function applyUpdateNow(): boolean {
  if (!registration || !pendingTarget || !isSafeToApplyAppUpdate()) return false;
  if (registration.waiting) {
    activateWaiting(true, pendingTarget);
  } else {
    setState({ noticeVisible: false, applying: true });
    reloadFor(pendingTarget);
  }
  return true;
}

/** User chose «بعداً»: hide the notice for this build; silent update still happens. */
export function dismissUpdateNotice(): void {
  if (pendingTarget) writeSession(DISMISSED_FOR_KEY, pendingTarget);
  setState({ noticeVisible: false, applying: state.applying });
}

export function subscribeSwUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function getSwUpdateState(): SwUpdateState {
  return state;
}

/**
 * Registers the production service worker and wires the update checks.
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
    if (reloadRequested && pendingTarget) {
      reloadFor(pendingTarget);
      return;
    }
    // Silent swap (page already current), first install, or another tab
    // switched the worker: re-check whether this page is now behind.
    void evaluate();
  });

  const start = () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        registration = reg;
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          installing?.addEventListener('statechange', () => {
            if (installing.state === 'installed') void evaluate();
          });
        });
        void checkForUpdate(true);
        setInterval(() => void checkForUpdate(true), UPDATE_CHECK_INTERVAL_MS);

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') {
            // The safe moment: user left the app. Decide now — mobile OSes may
            // freeze the page within seconds.
            void evaluate();
          } else {
            void checkForUpdate(false);
          }
        });
        window.addEventListener('pageshow', () => void checkForUpdate(false));
      })
      .catch((error) => {
        console.warn('[PWA] ServiceWorker registration failed:', error);
      });
  };

  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start);
}
