import { DailyLog, OfflineQueueItem } from '../../../shared/types';
import {
  normalizeQueueOwner,
  isValidLogResponse,
  enqueueDurableDailyLogWriteAhead,
  getOfflineQueue,
  saveOfflineQueue,
  removeReplayedQueueItems,
  recordQueueItemFailure,
  markQueueItemInFlight,
  isQueueItemInFlight,
  recordClientConflict,
  parseSafeConflictDetails,
  calculateReplayBackoffMs,
  classifyReplayResponse,
  shouldQueueOfflineMutation,
  quarantineQueueItems,
} from '../offlineQueueUtils';

import {
  prepareDirectLogPayload,
  verifyActiveAccount,
  safeMergeReconciledLogs,
} from './helpers';
import { applyStaleDatasetGeneration, datasetGenerationHeaders } from '../datasetGeneration';
export interface ExecuteDirectDailyLogMutationParams {
  updatedLog: DailyLog;
  existingLog: DailyLog | null | undefined;
  ownerId: string | null | undefined;
  authToken: string | null | undefined;
  activeCycleId?: string;
  /** The device's logical today at tap time; the server judges the late-log window by it (ADR-038). */
  clientLogicalToday?: string;
  fetchFn?: typeof fetch;
  activeAccountRef?: { current: string | null };
}

export type DirectDailyLogMutationResult =
  | { status: 'IGNORED_NO_AUTH_NO_QUEUE' }
  | { status: 'INVALID_PRECONDITION'; messageFa: string; clientPayload: any }
  | { status: 'QUEUED_OFFLINE'; queueItem: OfflineQueueItem }
  | { status: 'ACCOUNT_SWITCHED'; queueItemId: string }
  | { status: 'SUCCESS'; serverLog: any; queueItemId: string; hasNewerIntent: boolean }
  | { status: 'INVALID_SUCCESS_RESPONSE'; queueItemId: string; errorMsg: string }
  | { status: 'AUTH_REQUIRED'; statusCode: 401; queueItemId: string }
  | { status: 'FORBIDDEN'; statusCode: 403; queueItemId: string }
  | { status: 'VALIDATION_ERROR'; statusCode: number; queueItemId: string }
  | { status: 'ENTITY_MISSING'; statusCode: 404; queueItemId: string }
  | { status: 'CONFLICT'; statusCode: 409 | 428; conflictDetails: any; queueItemId: string }
  | { status: 'RATE_LIMITED'; statusCode: 429; queueItemId: string; retryCount: number; nextRetryAt?: number }
  | { status: 'SERVER_RETRYABLE'; statusCode: number; queueItemId: string; retryCount: number; nextRetryAt?: number }
  | { status: 'NETWORK_ERROR'; error: any; queueItemId: string }
  | { status: 'STORAGE_WRITE_FAILED'; reason: string; errorMsg: string; messageFa: string; queueItemId?: string };

/**
 * Phase 6.1A: Durable DailyLog Write-Ahead Mutation Executor
 *
 * Enforces the Write-Ahead Durability contract:
 * 1. Validates preconditions and expectedRevision.
 * 2. Durably persists and verifies the mutation in the owner's Offline Queue BEFORE any network attempt.
 * 3. Shares identical operation identity (queueItem.id / clientOperationId) between direct execution and replay.
 * 4. Marks the queue item in-flight during dispatch to protect it from compaction/overwrites.
 * 5. On verified 2xx response (checked with isValidLogResponse), removes ONLY the exact confirmed queue item.
 * 6. On conflict (409/428), removes the rejected queue item to avoid replay loops and records safe conflict metadata.
 * 7. On network error or retryable server error (5xx/429), leaves the item safely in the queue with exponential backoff.
 */
export async function executeDirectDailyLogMutation(
  params: ExecuteDirectDailyLogMutationParams
): Promise<DirectDailyLogMutationResult> {
  const { updatedLog, existingLog, activeCycleId, authToken, fetchFn, activeAccountRef } = params;
  const ownerId = normalizeQueueOwner(params.ownerId);

  const guard = shouldQueueOfflineMutation({ ownerId, authToken });
  if (!guard.canSendToServer && !guard.shouldQueue) {
    return { status: 'IGNORED_NO_AUTH_NO_QUEUE' };
  }

  const { payload: logPayload, expectedRevision, isExisting, isValid } = prepareDirectLogPayload(
    updatedLog,
    existingLog,
    activeCycleId
  );
  if (params.clientLogicalToday) logPayload.clientLogicalToday = params.clientLogicalToday;

  if (isExisting && !isValid) {
    recordClientConflict(ownerId, {
      mutationType: 'UPDATE_LOG',
      entityType: 'DAILY_LOG',
      entityId: updatedLog.date,
      conflictType: 'PRECONDITION_REQUIRED',
      statusCode: 428,
      expectedRevision: undefined,
      currentRevision: undefined,
      messageFa: 'نسخه تأیید شده این گزارش در حافظه محلی معتبر نیست. در حال همگام‌سازی مجدد با سرور...',
      clientPayload: logPayload
    });
    return {
      status: 'INVALID_PRECONDITION',
      messageFa: 'نسخه تأیید شده این گزارش در حافظه محلی معتبر نیست. در حال همگام‌سازی مجدد با سرور...',
      clientPayload: logPayload
    };
  }

  // 1. Durable Write-Ahead Enqueue with Authoritative Storage Read-back Verification
  const durableResult = enqueueDurableDailyLogWriteAhead(ownerId, {
    type: 'UPDATE_LOG',
    payload: logPayload,
    expectedRevision
  });

  if (durableResult.success === false) {
    return {
      status: 'STORAGE_WRITE_FAILED',
      reason: durableResult.reason,
      errorMsg: durableResult.errorMsg,
      messageFa: 'خطا در ذخیره‌سازی محلی. تغییرات در صف آفلاین ثبت نشد و به سرور ارسال نمی‌شود.',
      queueItemId: durableResult.candidateItem?.id
    };
  }

  const queueItem = durableResult.queueItem;

  // 2. Offline Guard or In-Flight Concurrency Guard
  const currentQueue = getOfflineQueue(ownerId);
  const isEarlierMutationInFlight = currentQueue.some(
    item => item.type === 'UPDATE_LOG' &&
      item.dedupKey === queueItem.dedupKey &&
      item.id !== queueItem.id &&
      (isQueueItemInFlight(ownerId, item.id) || item.inFlight)
  );

  if (guard.shouldQueue || isEarlierMutationInFlight) {
    return { status: 'QUEUED_OFFLINE', queueItem };
  }

  // 3. Mark the queue item in-flight during direct online execution
  markQueueItemInFlight(ownerId, queueItem.id, true);

  // 4. Construct request with stable clientOperationId matching queueItem.id
  const requestBody = {
    ...logPayload,
    clientOperationId: queueItem.id,
    ...(typeof expectedRevision === 'number' && Number.isInteger(expectedRevision) && expectedRevision > 0
      ? { expectedRevision }
      : {})
  };

  const activeFetch = fetchFn || (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!activeFetch) {
    markQueueItemInFlight(ownerId, queueItem.id, false);
    return { status: 'QUEUED_OFFLINE', queueItem };
  }

  try {
    const res = await activeFetch('/api/logs', {
      method: 'POST',
      headers: datasetGenerationHeaders(ownerId, {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      }),
      body: JSON.stringify(requestBody)
    });

    // Post-fetch Account Switch Verification
    if (activeAccountRef && !verifyActiveAccount(activeAccountRef.current, ownerId)) {
      markQueueItemInFlight(ownerId, queueItem.id, false);
      return { status: 'ACCOUNT_SWITCHED', queueItemId: queueItem.id };
    }

    if (res.ok) {
      const data = await res.json().catch(() => null);
      const serverLog = data?.log;

      if (isValidLogResponse(serverLog, updatedLog.date)) {
        // Check if a newer local edit was enqueued while this request was in flight
        const currentQueue = getOfflineQueue(ownerId);
        const hasNewerIntent = currentQueue.some(
          item => item.type === 'UPDATE_LOG' && item.dedupKey === queueItem.dedupKey && item.id !== queueItem.id
        );

        if (hasNewerIntent) {
          // Update newer queue item's expectedRevision to serverLog.revision
          const updatedQueue = currentQueue.map(item => {
            if (item.type === 'UPDATE_LOG' && item.dedupKey === queueItem.dedupKey && item.id !== queueItem.id) {
              return {
                ...item,
                expectedRevision: serverLog.revision,
                payload: {
                  ...item.payload,
                  expectedRevision: serverLog.revision,
                  revision: undefined
                }
              };
            }
            return item;
          });
          saveOfflineQueue(ownerId, updatedQueue);
        }

        // Exact confirmed operation identity removal: remove ONLY queueItem.id
        removeReplayedQueueItems(ownerId, [queueItem.id]);

        return {
          status: 'SUCCESS',
          serverLog,
          queueItemId: queueItem.id,
          hasNewerIntent
        };
      } else {
        // Malformed or mismatched success response: do NOT mark synced, do NOT remove from queue
        markQueueItemInFlight(ownerId, queueItem.id, false);
        const nextRetryCount = (queueItem.retryCount || 0) + 1;
        const backoffMs = calculateReplayBackoffMs(nextRetryCount);
        const errorMsg = 'Malformed or mismatched success response from server';
        recordQueueItemFailure(
          ownerId,
          queueItem.id,
          errorMsg,
          backoffMs,
          'INVALID_SUCCESS_RESPONSE'
        );
        return {
          status: 'INVALID_SUCCESS_RESPONSE',
          queueItemId: queueItem.id,
          errorMsg
        };
      }
    } else {
      markQueueItemInFlight(ownerId, queueItem.id, false);
      const classification = classifyReplayResponse(res.status, 'UPDATE_LOG');

      if (classification === 'AUTH_REQUIRED') {
        recordQueueItemFailure(ownerId, queueItem.id, 'HTTP 401 Unauthorized', 0, 'AUTH_REQUIRED');
        return {
          status: 'AUTH_REQUIRED',
          statusCode: 401,
          queueItemId: queueItem.id
        };
      }

      if (classification === 'FORBIDDEN') {
        quarantineQueueItems(
          [{ ...queueItem, inFlight: false, classification: 'FORBIDDEN' }],
          'HTTP 403 Forbidden - permission denied',
          ownerId
        );
        removeReplayedQueueItems(ownerId, [queueItem.id]);
        return {
          status: 'FORBIDDEN',
          statusCode: 403,
          queueItemId: queueItem.id
        };
      }

      if (classification === 'ENTITY_MISSING') {
        quarantineQueueItems(
          [{ ...queueItem, inFlight: false, classification: 'ENTITY_MISSING' }],
          'HTTP 404 Entity Missing for UPDATE_LOG',
          ownerId
        );
        removeReplayedQueueItems(ownerId, [queueItem.id]);
        return {
          status: 'ENTITY_MISSING',
          statusCode: 404,
          queueItemId: queueItem.id
        };
      }

      if (classification === 'VALIDATION_ERROR') {
        quarantineQueueItems(
          [{ ...queueItem, inFlight: false, classification: 'VALIDATION_ERROR' }],
          `HTTP ${res.status} Validation Error`,
          ownerId
        );
        removeReplayedQueueItems(ownerId, [queueItem.id]);
        return {
          status: 'VALIDATION_ERROR',
          statusCode: res.status,
          queueItemId: queueItem.id
        };
      }

      if (classification === 'CONFLICT_DEFERRED' || classification === 'PRECONDITION_REQUIRED') {
        removeReplayedQueueItems(ownerId, [queueItem.id]);

        const conflictJson = await res.json().catch(() => null);
        applyStaleDatasetGeneration(ownerId, conflictJson);
        const parsedConflict = parseSafeConflictDetails(res.status, conflictJson, 'DAILY_LOG', updatedLog.date);
        recordClientConflict(ownerId, {
          mutationType: 'UPDATE_LOG',
          entityType: parsedConflict.entityType,
          entityId: parsedConflict.entityId,
          conflictType: parsedConflict.conflictType,
          statusCode: parsedConflict.statusCode,
          expectedRevision: parsedConflict.expectedRevision ?? expectedRevision,
          currentRevision: parsedConflict.currentRevision,
          messageFa: parsedConflict.messageFa,
          clientPayload: logPayload,
          operationId: queueItem.id
        });

        return {
          status: 'CONFLICT',
          statusCode: res.status as 409 | 428,
          conflictDetails: parsedConflict,
          queueItemId: queueItem.id
        };
      }

      if (classification === 'RATE_LIMITED') {
        const nextRetryCount = (queueItem.retryCount || 0) + 1;
        const backoffMs = calculateReplayBackoffMs(nextRetryCount);
        const nextRetryAt = Date.now() + backoffMs;
        recordQueueItemFailure(ownerId, queueItem.id, 'HTTP 429 Rate Limited', backoffMs, 'RATE_LIMITED');
        return {
          status: 'RATE_LIMITED',
          statusCode: 429,
          queueItemId: queueItem.id,
          retryCount: nextRetryCount,
          nextRetryAt
        };
      }

      if (classification === 'SERVER_RETRYABLE') {
        const nextRetryCount = (queueItem.retryCount || 0) + 1;
        const backoffMs = calculateReplayBackoffMs(nextRetryCount);
        const nextRetryAt = Date.now() + backoffMs;
        recordQueueItemFailure(
          ownerId,
          queueItem.id,
          `Server returned HTTP ${res.status} (SERVER_RETRYABLE)`,
          backoffMs,
          'SERVER_RETRYABLE'
        );
        return {
          status: 'SERVER_RETRYABLE',
          statusCode: res.status,
          queueItemId: queueItem.id,
          retryCount: nextRetryCount,
          nextRetryAt
        };
      }

      quarantineQueueItems(
        [{ ...queueItem, inFlight: false, classification: 'VALIDATION_ERROR' }],
        `Server returned unhandled HTTP ${res.status}`,
        ownerId
      );
      removeReplayedQueueItems(ownerId, [queueItem.id]);
      return {
        status: 'VALIDATION_ERROR',
        statusCode: res.status,
        queueItemId: queueItem.id
      };
    }
  } catch (err: any) {
    // Network interruption or timeout: preserve queue item, do NOT enqueue a duplicate
    markQueueItemInFlight(ownerId, queueItem.id, false);
    const nextRetryCount = (queueItem.retryCount || 0) + 1;
    const backoffMs = calculateReplayBackoffMs(nextRetryCount);
    recordQueueItemFailure(
      ownerId,
      queueItem.id,
      err?.message || 'Network request failed',
      backoffMs,
      'NETWORK_ERROR'
    );
    return {
      status: 'NETWORK_ERROR',
      error: err,
      queueItemId: queueItem.id
    };
  }
}
