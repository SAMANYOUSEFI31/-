import { getRuntimeInFlightCount } from '../../sync/offlineQueueUtils';
import { APP_BUILD_ID } from './appBuildInfo';
import { isSafeToApplyAppUpdate } from './updateSafety';

/**
 * What happens when a section's file cannot be loaded, or a section crashes (ADR-045).
 *
 * The usual cause is a deploy: this page asks for a file of its own build that the server no
 * longer has. That is the app's job to fix, so it reloads itself once, silently, at a safe
 * moment. A dead connection is a different case: reloading would lose the working page.
 */

export type ChunkFailureAction = 'reload' | 'show-offline' | 'show-unavailable';

export interface ChunkFailureInput {
  /** The server answered just now. */
  reachable: boolean;
  /** This session already reloaded once because a file of this same build was missing. */
  alreadyReloaded: boolean;
  /** Nothing would be lost by a reload (updateSafety.ts). */
  safe: boolean;
}

/** Pure decision table — the single place this policy lives. */
export function decideChunkFailureAction(input: ChunkFailureInput): ChunkFailureAction {
  if (!input.reachable) return 'show-offline';
  if (input.alreadyReloaded || !input.safe) return 'show-unavailable';
  return 'reload';
}

const CHUNK_RELOADED_KEY = 'bushido_chunk_reloaded_from';
const CRASH_RELOADED_KEY = 'bushido_crash_reloaded_at';
const CRASH_RELOAD_COOLDOWN_MS = 10 * 60 * 1000;
const RETRY_DELAY_MS = 600;
const REACHABLE_TIMEOUT_MS = 6000;
const SAFE_WAIT_MS = 6000;

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** One more try after a short pause: most failures on a weak connection end here. */
export async function importWithRetry<T>(load: () => Promise<T>, pauseMs = RETRY_DELAY_MS): Promise<T> {
  try {
    return await load();
  } catch {
    await delay(pauseMs);
    return load();
  }
}

async function isServerReachable(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const probe = fetch('/index.html', { cache: 'no-store' }).then((r) => r.ok, () => false);
  return Promise.race([probe, delay(REACHABLE_TIMEOUT_MS).then(() => false)]);
}

async function waitUntil(done: () => boolean, maxMs: number): Promise<boolean> {
  for (let waited = 0; waited < maxMs; waited += 200) {
    if (done()) return true;
    await delay(200);
  }
  return done();
}

function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** False when the reload could not be remembered; then it must not happen (loop guard). */
function rememberSession(key: string, value: string): boolean {
  try {
    sessionStorage.setItem(key, value);
    return sessionStorage.getItem(key) === value;
  } catch {
    return false;
  }
}

export type SectionLoad<T> = { ok: true; module: T } | { ok: false; reason: 'offline' | 'unavailable' };

/**
 * Loads a section, or recovers. When the answer is a reload the promise never settles, so the
 * loading skeleton stays until the new page replaces it. `asked` = the user pressed the button,
 * which allows one more reload.
 */
export async function loadSection<T>(load: () => Promise<T>, asked = false): Promise<SectionLoad<T>> {
  try {
    return { ok: true, module: await importWithRetry(load) };
  } catch (error) {
    console.warn('[PWA] section file could not be loaded:', error);
  }
  const reachable = await isServerReachable();
  const action = decideChunkFailureAction({
    reachable,
    alreadyReloaded: !asked && readSession(CHUNK_RELOADED_KEY) === APP_BUILD_ID,
    safe: reachable && (await waitUntil(isSafeToApplyAppUpdate, SAFE_WAIT_MS))
  });
  if (action === 'reload' && rememberSession(CHUNK_RELOADED_KEY, APP_BUILD_ID)) {
    window.location.reload();
    return new Promise(() => {});
  }
  return { ok: false, reason: action === 'show-offline' ? 'offline' : 'unavailable' };
}

const REOPENED_KEY = 'bushido_reopened_for';
const NEW_BUILD_POLL_MS = 60 * 1000;

/**
 * While something is broken on screen, the fix usually arrives as the next deploy. Watches for it
 * and opens it without a tap; at most one reload per new build. Returns the stop function.
 */
export function reopenOnNewBuild(): () => void {
  let stopped = false;
  const check = async () => {
    if (stopped || document.visibilityState === 'hidden' || navigator.onLine === false) return;
    const html = await fetch('/index.html', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '');
    const build = html.match(/data-bushido-build="([^"]+)"/)?.[1];
    if (stopped || !build || build === APP_BUILD_ID || readSession(REOPENED_KEY) === build) return;
    if (isSafeToApplyAppUpdate() && rememberSession(REOPENED_KEY, build)) window.location.reload();
  };
  const run = () => void check();
  const timer = setInterval(run, NEW_BUILD_POLL_MS);
  document.addEventListener('visibilitychange', run);
  run();
  return () => {
    stopped = true;
    clearInterval(timer);
    document.removeEventListener('visibilitychange', run);
  };
}

/** A crash gets one silent reload; a second one within ten minutes gets the crash screen. */
export function canReloadAfterCrash(now = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  // Offline without a worker, a reload ends on the browser's own error page.
  if (navigator.onLine === false && !navigator.serviceWorker?.controller) return false;
  const last = Number(readSession(CRASH_RELOADED_KEY) || 0);
  return now - last > CRASH_RELOAD_COOLDOWN_MS;
}

/** Resolves to false when the reload may not happen; the caller then shows the crash screen. */
export async function reloadAfterCrash(): Promise<boolean> {
  if (!rememberSession(CRASH_RELOADED_KEY, String(Date.now()))) return false;
  // A save on its way lives only in memory until the server answers.
  await waitUntil(() => getRuntimeInFlightCount() === 0, SAFE_WAIT_MS);
  window.location.reload();
  return true;
}
