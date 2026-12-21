import {
  normalizeQueueOwner,
  isGuestQueueOwner,
  getScopedOfflineQueueKey,
  getScopedStorageKey,
  GUEST_QUEUE_OWNER,
  OFFLINE_QUEUE_PREFIX,
  shouldQueueOfflineMutation
} from './storageCore';

export {
  normalizeQueueOwner,
  isGuestQueueOwner,
  getScopedOfflineQueueKey,
  getScopedStorageKey,
  GUEST_QUEUE_OWNER,
  OFFLINE_QUEUE_PREFIX,
  shouldQueueOfflineMutation
};

export * from './offlineQueue';
