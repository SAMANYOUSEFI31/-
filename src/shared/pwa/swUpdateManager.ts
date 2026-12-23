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
 *    - page is older than the new worker → switch + reload at the first moment
 *      the user is not in the middle of something (UpdateMoment, ADR-050), and
 *      only if nothing would be lost (updateSafety.ts).
 * 3. Never a question to the user: no notice, no button. If no such moment comes,
 *    this page keeps working on its own saved files (ADR-045) until the next open.
 * 4. One reload per target build per session (no loops).
 */

export const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;
const RESUME_CHECK_THROTTLE_MS = 60 * 1000;
/** On screen but untouched for this long: nobody is using it right now. */
export const IDLE_AFTER_MS = 10 * 60 * 1000;
/** Back in the app this recently, and nothing touched yet: the visit has not started. */
export const RETURN_WINDOW_MS = 5 * 1000;
/** In constant use for this long: a section change is good enough. */
export const SECTION_AFTER_MS = 30 * 60 * 1000;
const PENDING_TICK_MS = 10 * 1000;
const VERSION_QUERY_TIMEOUT_MS = 3000;
const RELOADED_FOR_KEY = 'bushido_update_reloaded_for';

export type UpdateAction =
  | 'none'
  | 'activate-silently'
  | 'activate-and-reload'
  | 'reload';

/**
 * - hidden: the user left the app or the tab
 * - return: the user just came back and has not touched anything
 * - idle: on screen, untouched for IDLE_AFTER_MS
 * - section: the user just moved to another section, which redraws the page anyway
 * - active: everything else
 */
export type UpdateMoment = 'hidden' | 'return' | 'idle' | 'section' | 'active';

export interface UpdateDecisionInput {
  pageBuild: string;
  /** Build id of the installed-and-waiting worker, if any. */
  waitingBuild: string | null;
  /** Build id of the worker controlling this page, if any. */
  controllerBuild: string | null;
  moment: UpdateMoment;
  safe: boolean;
  /** How long a newer build has been known while this page stayed old. */
  pendingMs: number;
  /** This session already reloaded once for the target build. */
  alreadyReloadedForTarget: boolean;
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

  if (input.moment === 'active') return 'none';
  if (input.moment === 'section' && input.pendingMs < SECTION_AFTER_MS) return 'none';
  return input.waitingBuild ? 'activate-and-reload' : 'reload';
}

export interface MomentInput {
  visible: boolean;
  /** When the app last came back on screen; 0 when it never left. */
  returnedAt: number;
  /** Last touch, key, scroll or pointer move. */
  lastInputAt: number;
  sectionChanged: boolean;
  now: number;
}

export function resolveUpdateMoment(input: MomentInput): UpdateMoment {
  if (!input.visible) return 'hidden';
  if (
    input.returnedAt > 0 &&
    input.lastInputAt < input.returnedAt &&
    input.now - input.returnedAt < RETURN_WINDOW_MS
  ) {
    return 'return';
  }
  if (input.now - Math.max(input.lastInputAt, input.returnedAt) >= IDLE_AFTER_MS) return 'idle';
  return input.sectionChanged ? 'section' : 'active';
}

let registration: ServiceWorkerRegistration | null = null;
let applying = false;
let returnedAt = 0;
let lastInputAt = Date.now();
let sectionChanged = false;
let pendingSince = 0;
let pendingTarget: string | null = null;
let reloadRequested = false;
let lastCheckAt = 0;
let evaluating = false;
let reevaluate = false;
let pendingTimer: ReturnType<typeof setInterval> | null = null;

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
  const needs = Boolean(pendingTarget) && !applying;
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
    applying = true;
  }
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

async function evaluate(): Promise<void> {
  if (!registration || applying) return;
  if (evaluating) {
    reevaluate = true;
    return;
  }
  evaluating = true;
  // Consumed here: it describes this one moment, not a later one.
  const movedSection = sectionChanged;
  sectionChanged = false;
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
      moment: resolveUpdateMoment({
        visible: document.visibilityState !== 'hidden',
        returnedAt,
        lastInputAt,
        sectionChanged: movedSection,
        now: Date.now()
      }),
      safe: isSafeToApplyAppUpdate(),
      pendingMs: pendingSince ? Date.now() - pendingSince : 0,
      alreadyReloadedForTarget: Boolean(target) && readSession(RELOADED_FOR_KEY) === target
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
        applying = true;
        reloadFor(target as string);
        break;
      default:
        break;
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

/** The user moved to another section (AppTabShell). */
export function notifySectionChange(): void {
  if (!pendingTarget) return;
  sectionChanged = true;
  void evaluate();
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
      reloadRequested = false;
      if (isSafeToApplyAppUpdate()) {
        reloadFor(pendingTarget);
        return;
      }
      // The user started something while the workers were switching: wait for the next moment.
      applying = false;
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

        const touched = () => {
          lastInputAt = Date.now();
        };
        for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll']) {
          window.addEventListener(type, touched, { capture: true, passive: true });
        }

        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') {
            // The safe moment: user left the app. Decide now — mobile OSes may
            // freeze the page within seconds.
            void evaluate();
          } else {
            returnedAt = Date.now();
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
