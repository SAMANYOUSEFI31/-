/**
 * Tiny pub/sub so offline-queue persistence can nudge the SW update manager
 * without importing it (avoids sync ↔ pwa cycles).
 */

type SafetySignalListener = () => void;

const listeners = new Set<SafetySignalListener>();

export function subscribeOfflineQueueSafetySignal(listener: SafetySignalListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Call after any durable offline-queue write/clear in this tab. */
export function notifyOfflineQueuePersisted(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (err) {
      console.warn('[PWA] Offline-queue safety listener failed:', err);
    }
  });
}
