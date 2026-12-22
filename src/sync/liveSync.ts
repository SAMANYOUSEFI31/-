/**
 * ADR-031 — live sync across tabs and devices.
 *
 * Field: "local-first / offline-first sync" (optimistic UI + write-ahead queue + server
 * revisions) plus "realtime invalidation". Bushido keeps the server authoritative and only
 * needs to know *that* something changed, then refetches through the existing reconcile path.
 *
 * Three signals, cheapest first:
 * 1. Same browser, other tab: BroadcastChannel ping after every confirmed data write (instant).
 * 2. Other device, this tab visible: poll GET /api/sync/cursor (one indexed query) and
 *    refetch only when it moved. Serverless-safe: no held connection, no pub/sub service.
 * 3. Returning to the app: the existing visibility/focus refetch (visibilitySyncUtils).
 *
 * Rejected: WebSocket/SSE (needs a long-lived server + pub/sub; Vercel functions are stateless),
 * a third-party realtime service (new vendor + privacy surface before launch), CRDTs (one owner
 * per record and server revisions already resolve conflicts).
 */

export const LIVE_SYNC_CHANNEL = 'bushido-live-sync';
export const DEFAULT_CURSOR_POLL_MS = 10000;

/** Paths whose successful writes change what another tab or device shows. */
const DATA_WRITE_PATH = /^\/api\/(cycles|logs|daily-logs|reviews|goals|goal-habits|goal-checkins|goal-habit-links|goal-pillar-links|me\/reset-data|pass|payment\/verify|bootcamp\/progress|auth\/profile|user\/profile)(\/|\?|$)/;

export function isDataWriteRequest(method: string | undefined, url: string): boolean {
  const m = (method || 'GET').toUpperCase();
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return false;
  let path = url;
  try {
    path = new URL(url, 'http://local').pathname;
  } catch {
    /* keep raw */
  }
  return DATA_WRITE_PATH.test(path);
}

type WriteListener = () => void;

const remoteChangeListeners = new Set<() => void>();

/** A view that loads its own data (the guide) refetches when another tab or device changed it. */
export function onRemoteDataChange(listener: () => void): () => void {
  remoteChangeListeners.add(listener);
  return () => remoteChangeListeners.delete(listener);
}

let inFlightDataWrites = 0;
const writeListeners = new Set<WriteListener>();
let installed = false;

export function getDataWritesInFlight(): number {
  return inFlightDataWrites;
}

/** Called after every successful data write in this tab. */
export function onLocalDataWrite(listener: WriteListener): () => void {
  writeListeners.add(listener);
  return () => writeListeners.delete(listener);
}

function requestMethod(input: RequestInfo | URL, init?: RequestInit): string {
  if (init?.method) return init.method;
  if (typeof Request !== 'undefined' && input instanceof Request) return input.method;
  return 'GET';
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return (input as Request).url;
}

/**
 * One structural hook instead of a call at every mutation site: wraps fetch once, counts data
 * writes in flight (so a refetch never lands on top of an unconfirmed tap) and announces each
 * confirmed write. Future write paths are covered without edits.
 */
export function installDataWriteObserver(target: { fetch: typeof fetch } = globalThis as any): void {
  if (installed || typeof target.fetch !== 'function') return;
  installed = true;
  const original = target.fetch.bind(target);
  target.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!isDataWriteRequest(requestMethod(input, init), requestUrl(input))) {
      return original(input, init);
    }
    inFlightDataWrites += 1;
    try {
      const res = await original(input, init);
      if (res.ok) writeListeners.forEach((l) => l());
      return res;
    } finally {
      inFlightDataWrites = Math.max(0, inFlightDataWrites - 1);
    }
  }) as typeof fetch;
}

/** Test hook. */
export function resetDataWriteObserverForTests(): void {
  installed = false;
  inFlightDataWrites = 0;
  writeListeners.clear();
}

export interface LiveSyncOptions {
  getOwnerId: () => string | null;
  getToken: () => string | null;
  /** Refetch from the server; resolve true once applied, false if it must be retried. */
  onRemoteChange: (source: 'tab' | 'device') => Promise<boolean>;
  intervalMs?: number;
  fetchImpl?: typeof fetch;
  isVisible?: () => boolean;
  isOnline?: () => boolean;
  createChannel?: (name: string) => Pick<BroadcastChannel, 'postMessage' | 'close'> & {
    onmessage: ((ev: MessageEvent) => void) | null;
  } | null;
  setIntervalImpl?: (fn: () => void, ms: number) => unknown;
  clearIntervalImpl?: (handle: unknown) => void;
}

export interface LiveSyncHandle {
  /** Poll the cursor now (e.g. on becoming visible). */
  pollNow: () => Promise<void>;
  stop: () => void;
}

export function startLiveSync(options: LiveSyncOptions): LiveSyncHandle {
  const intervalMs = options.intervalMs ?? DEFAULT_CURSOR_POLL_MS;
  const doFetch = options.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const isVisible = options.isVisible ?? (() => typeof document === 'undefined' || document.visibilityState === 'visible');
  const isOnline = options.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false);
  const makeChannel = options.createChannel ?? ((name: string) =>
    typeof BroadcastChannel === 'function' ? (new BroadcastChannel(name) as any) : null);

  let lastCursor: string | null = null;
  let cursorOwner: string | null = null;
  let polling = false;
  let stopped = false;
  let refreshing: Promise<boolean> | null = null;
  let warmupTries = 0;
  let warmupTimer: ReturnType<typeof setTimeout> | null = null;

  const refresh = (source: 'tab' | 'device'): Promise<boolean> => {
    if (!refreshing) {
      refreshing = options
        .onRemoteChange(source)
        .then((applied) => {
          if (applied) remoteChangeListeners.forEach((l) => l());
          return applied;
        })
        .finally(() => {
          refreshing = null;
        });
    }
    return refreshing;
  };

  const channel = makeChannel(LIVE_SYNC_CHANNEL);
  if (channel) {
    channel.onmessage = (ev: MessageEvent) => {
      const owner = options.getOwnerId();
      if (stopped || !owner || ev?.data?.ownerId !== owner) return;
      void refresh('tab');
    };
  }

  const unsubscribeWrites = onLocalDataWrite(() => {
    const owner = options.getOwnerId();
    if (channel && owner) {
      try {
        channel.postMessage({ ownerId: owner, at: Date.now() });
      } catch {
        /* closed channel */
      }
    }
  });

  const pollNow = async () => {
    if (stopped || polling || !isVisible() || !isOnline()) return;
    const owner = options.getOwnerId();
    const token = options.getToken();
    if (!owner || !token) {
      // Boot has not resolved the account yet: take the baseline as soon as it does.
      if (lastCursor === null && warmupTries < 30) {
        warmupTries += 1;
        warmupTimer = setTimeout(() => void pollNow(), 1000);
      }
      return;
    }
    if (owner !== cursorOwner) {
      cursorOwner = owner;
      lastCursor = null;
    }
    polling = true;
    try {
      const res = await doFetch('/api/sync/cursor', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const body = await res.json().catch(() => null);
      const cursor = typeof body?.cursor === 'string' ? body.cursor : null;
      if (!cursor || options.getOwnerId() !== owner) return;
      if (lastCursor === null) {
        lastCursor = cursor;
        return;
      }
      if (cursor === lastCursor) return;
      // Adopt the new cursor only once the refetch landed, so a skipped refetch retries next tick.
      if (await refresh('device')) lastCursor = cursor;
    } catch {
      /* offline or server down: the next tick or the visibility refetch catches up */
    } finally {
      polling = false;
    }
  };

  const setI = options.setIntervalImpl ?? ((fn, ms) => setInterval(fn, ms));
  const clearI = options.clearIntervalImpl ?? ((h) => clearInterval(h as any));
  const timer = setI(() => void pollNow(), intervalMs);
  // Baseline now, alongside the boot fetch: a change after this read is caught by the next tick;
  // one before it is already in the boot data. A later first read could swallow a change.
  void pollNow();

  return {
    pollNow,
    stop: () => {
      stopped = true;
      clearI(timer);
      if (warmupTimer) clearTimeout(warmupTimer);
      unsubscribeWrites();
      try {
        channel?.close();
      } catch {
        /* ignore */
      }
    },
  };
}
