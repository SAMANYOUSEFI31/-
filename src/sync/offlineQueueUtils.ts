import {
  normalizeQueueOwner,
  isGuestQueueOwner,
  getScopedOfflineQueueKey,
  getScopedStorageKey,
  GUEST_QUEUE_OWNER,
  OFFLINE_QUEUE_PREFIX,
  LEGACY_OFFLINE_QUEUE_KEY,
  shouldQueueOfflineMutation
} from './storageCore';

export {
  normalizeQueueOwner,
  isGuestQueueOwner,
  getScopedOfflineQueueKey,
  getScopedStorageKey,
  GUEST_QUEUE_OWNER,
  OFFLINE_QUEUE_PREFIX,
  LEGACY_OFFLINE_QUEUE_KEY,
  shouldQueueOfflineMutation
};

export * from './offlineQueue';
