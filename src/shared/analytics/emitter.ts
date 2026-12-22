import { ANALYTICS_CONFIG } from '../../../shared/config/analyticsConfig';
import { isFeatureEnabled, type FeatureFlags } from '../../../shared/config/featureFlags';
import {
  appendAnalyticsEvent,
  clearAnalyticsBuffer,
  clearAnalyticsIdentity,
  getOrCreateAnalyticsSessionId,
  loadAnalyticsBuffer,
  readLastOpenedAt,
  saveAnalyticsBuffer,
  takeAnalyticsBatch,
  writeLastOpenedAt,
  resetAnalyticsBufferMemoryForTests,
} from './buffer';
import { bucketDaysSinceLast } from '../../../shared/config/analyticsConfig';
import type {
  AnalyticsEventInput,
  AnalyticsRuntimeContext,
  BufferedAnalyticsEvent,
} from './types';

let runtime: AnalyticsRuntimeContext = {
  isAuthenticated: false,
  authToken: null,
  analyticsOptOut: false,
  featureFlags: null,
  sessionId: null,
  appVersion: null,
};

let flushTimer: ReturnType<typeof setInterval> | null = null;
let flushInFlight = false;
/** Bumped when an account leaves; a batch that fails afterwards is dropped, not put back. */
let accountEpoch = 0;
let visibilityBound = false;
let appOpenedEmittedForSession = false;

function canEmit(): boolean {
  if (!runtime.isAuthenticated || !runtime.authToken) return false;
  if (runtime.analyticsOptOut) return false;
  if (!isFeatureEnabled(runtime.featureFlags, 'analyticsEvents')) return false;
  return true;
}

function sanitizeProps(
  props: Record<string, unknown> | undefined
): Record<string, boolean | number | string> {
  if (!props || typeof props !== 'object' || Array.isArray(props)) return {};
  const out: Record<string, boolean | number | string> = {};
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === 'boolean' || typeof value === 'number') {
      if (typeof value === 'number' && !Number.isFinite(value)) continue;
      out[key] = value;
      continue;
    }
    if (typeof value === 'string') {
      out[key] = value.slice(0, ANALYTICS_CONFIG.maxPropStringLength);
    }
  }
  return out;
}

/**
 * Configure emitter identity / opt-out / flags. Safe to call often.
 * Never throws.
 */
export function configureAnalytics(partial: Partial<AnalyticsRuntimeContext>): void {
  try {
    runtime = {
      ...runtime,
      ...partial,
      featureFlags: (partial.featureFlags ?? runtime.featureFlags) as FeatureFlags | null,
    };
    if (runtime.isAuthenticated && !runtime.sessionId) {
      runtime.sessionId = getOrCreateAnalyticsSessionId();
    }
    if (!runtime.isAuthenticated || runtime.analyticsOptOut) {
      // Stop flushing for guests / opt-out; leave buffer for signed-in re-enable
      if (runtime.analyticsOptOut) {
        clearAnalyticsBuffer();
      }
    } else {
      ensureFlushLoop();
    }
  } catch {
    // never break UI
  }
}

export function getAnalyticsRuntime(): Readonly<AnalyticsRuntimeContext> {
  return runtime;
}

/**
 * Queue a product event. Never throws; never uses the offline mutation queue.
 */
export function trackProductEvent(input: AnalyticsEventInput): void {
  try {
    if (!canEmit()) return;
    if (!input || typeof input.name !== 'string') return;
    if (!ANALYTICS_CONFIG.nameRegex.test(input.name)) return;
    if (!ANALYTICS_CONFIG.allowedNamePrefixes.some((p) => input.name.startsWith(p))) return;

    const event: BufferedAnalyticsEvent = {
      name: input.name,
      props: sanitizeProps(input.props),
      clientTs: new Date(input.clientTs ?? Date.now()).toISOString(),
      sessionId: runtime.sessionId || getOrCreateAnalyticsSessionId(),
      appVersion: runtime.appVersion,
    };
    appendAnalyticsEvent(event);
    ensureFlushLoop();
  } catch {
    // never break UI
  }
}

async function postBatch(batch: BufferedAnalyticsEvent[]): Promise<boolean> {
  if (!runtime.authToken || !batch.length) return false;
  const res = await fetch('/api/events/batch', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${runtime.authToken}`,
    },
    body: JSON.stringify({ events: batch }),
  });
  // 204 = opted out server-side; treat as success so buffer clears
  return res.ok || res.status === 204;
}

/**
 * Flush buffered events to the server. Failure leaves buffer intact.
 * Never throws.
 */
export async function flushAnalytics(): Promise<void> {
  if (flushInFlight) return;
  if (!canEmit()) return;

  flushInFlight = true;
  const epoch = accountEpoch;
  try {
    // Drain in batches until empty or a send fails
    for (;;) {
      const { batch, remaining } = takeAnalyticsBatch();
      if (!batch.length) break;
      // Optimistically remove batch from storage so concurrent appends stay after remaining
      saveAnalyticsBuffer(remaining);
      try {
        const ok = await postBatch(batch);
        if (epoch !== accountEpoch) break;
        if (!ok) {
          // Restore failed batch at the front
          saveAnalyticsBuffer([...batch, ...loadAnalyticsBuffer()]);
          break;
        }
      } catch {
        if (epoch !== accountEpoch) break;
        saveAnalyticsBuffer([...batch, ...loadAnalyticsBuffer()]);
        break;
      }
    }
  } catch {
    // never break UI
  } finally {
    // After an account change the flag belongs to the next account's flush.
    if (epoch === accountEpoch) flushInFlight = false;
  }
}

/**
 * The signed-in account left this device (explicit logout, account deletion). Buffered events,
 * the session id and the last-opened time must never be sent or read under the next account.
 */
export function endAnalyticsAccount(): void {
  accountEpoch += 1;
  flushInFlight = false;
  appOpenedEmittedForSession = false;
  runtime = { ...runtime, isAuthenticated: false, authToken: null, sessionId: null };
  clearAnalyticsIdentity();
}

function ensureFlushLoop(): void {
  if (typeof window === 'undefined') return;
  if (!flushTimer) {
    flushTimer = setInterval(() => {
      void flushAnalytics();
    }, ANALYTICS_CONFIG.flushIntervalMs);
    if (typeof flushTimer === 'object' && flushTimer && 'unref' in flushTimer) {
      try {
        (flushTimer as NodeJS.Timeout).unref?.();
      } catch {
        // browser timers have no unref
      }
    }
  }
  if (!visibilityBound && typeof document !== 'undefined') {
    visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        void flushAnalytics();
      }
    });
    window.addEventListener('pagehide', () => {
      void flushAnalytics();
    });
  }
}

/**
 * Emit app_opened once per configured session for signed-in users.
 */
export function emitAppOpenedIfNeeded(): void {
  try {
    if (!canEmit()) return;
    if (appOpenedEmittedForSession) return;
    appOpenedEmittedForSession = true;

    const last = readLastOpenedAt();
    const now = Date.now();
    const days =
      last === null ? null : Math.floor(Math.max(0, now - last) / (24 * 60 * 60 * 1000));
    trackProductEvent({
      name: 'app_opened',
      props: { daysSinceLastBucket: bucketDaysSinceLast(days) },
    });
    writeLastOpenedAt(now);
    void flushAnalytics();
  } catch {
    // never break UI
  }
}

/** Test helper — reset module state. */
export function resetAnalyticsEmitterForTests(): void {
  runtime = {
    isAuthenticated: false,
    authToken: null,
    analyticsOptOut: false,
    featureFlags: null,
    sessionId: null,
    appVersion: null,
  };
  flushInFlight = false;
  appOpenedEmittedForSession = false;
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  clearAnalyticsBuffer();
  resetAnalyticsBufferMemoryForTests();
}
