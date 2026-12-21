import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUTH_SESSION_EXPIRED_MESSAGE_FA,
  shouldSurfaceAuthFailure,
  isAuthRequiredMutationStatus
} from '../../src/sync/authFailureSurfacing.js';
import { createSyncOrchestrator } from '../../src/sync/syncOrchestrator.js';
import type { ReplayResult } from '../../src/sync/offlineQueueUtils.js';
import { readAppShellSource } from '../contracts/appShellSource';

function sampleReplay(overrides?: Partial<ReplayResult>): ReplayResult {
  return {
    syncedCount: 0,
    failedCount: 0,
    remainingQueueCount: 0,
    stoppedDueToAuth: false,
    stoppedDueToAccountChange: false,
    ...overrides
  } as ReplayResult;
}

describe('Auth failure surfacing', () => {
  describe('helpers', () => {
    it('surfaces only FAILED auth stops, not guest skips', () => {
      assert.equal(
        shouldSurfaceAuthFailure({ stoppedDueToAuth: true, status: 'FAILED' }),
        true
      );
      assert.equal(
        shouldSurfaceAuthFailure({ stoppedDueToAuth: true, status: 'SKIPPED_GUEST_OR_ANONYMOUS' }),
        false
      );
      assert.equal(
        shouldSurfaceAuthFailure({ stoppedDueToAuth: false, status: 'FAILED' }),
        false
      );
      assert.equal(
        shouldSurfaceAuthFailure({ stoppedDueToAuth: false, status: 'COMPLETED' }),
        false
      );
    });

    it('recognizes AUTH_REQUIRED mutation status', () => {
      assert.equal(isAuthRequiredMutationStatus('AUTH_REQUIRED'), true);
      assert.equal(isAuthRequiredMutationStatus('NETWORK_ERROR'), false);
      assert.equal(isAuthRequiredMutationStatus(null), false);
    });

    it('keeps stoic Persian session-expired copy', () => {
      assert.match(AUTH_SESSION_EXPIRED_MESSAGE_FA, /نشست منقضی/);
      assert.match(AUTH_SESSION_EXPIRED_MESSAGE_FA, /وارد/);
    });
  });

  describe('orchestrator → App bridge', () => {
    it('delivers stoppedDueToAuth FAILED outcomes to onResult for UI surfacing', async () => {
      let got: { stoppedDueToAuth: boolean; status: string } | null = null;
      const orch = createSyncOrchestrator({
        currentActiveAccountResolver: () => 'user-auth-surface',
        isOnlineResolver: () => true,
        replayExecutor: async () =>
          sampleReplay({
            remainingQueueCount: 2,
            stoppedDueToAuth: true
          })
      });

      await orch.requestSync({
        trigger: 'NETWORK_ONLINE',
        targetOwnerId: 'user-auth-surface',
        targetToken: 'expired-token',
        onResult: (outcome) => {
          got = {
            stoppedDueToAuth: outcome.stoppedDueToAuth,
            status: outcome.status
          };
        }
      });

      assert.ok(got, 'onResult must be invoked');
      assert.equal(got!.stoppedDueToAuth, true);
      assert.equal(got!.status, 'FAILED');
      assert.equal(shouldSurfaceAuthFailure(got!), true);
    });
  });

  describe('production wiring', () => {
    it('App.tsx surfaces AUTH_REQUIRED and boot 401 via session-expired helpers', () => {
      const app = readAppShellSource();
      assert.match(app, /shouldSurfaceAuthFailure/);
      assert.match(app, /surfaceSessionExpired/);
      assert.match(app, /isAuthRequiredMutationStatus/);
      assert.match(app, /AUTH_SESSION_EXPIRED_MESSAGE_FA/);
      assert.match(app, /userRes\.status === 401[\s\S]*setIsAuthModalOpen\(true\)/);
      assert.doesNotMatch(
        app,
        /if \(result\.status === 'AUTH_REQUIRED'\) \{\s*console\.warn/
      );
    });

    it('orchestrator no longer suppresses onResult solely because of auth stop', () => {
      const orch = fs.readFileSync(
        path.join(process.cwd(), 'src/sync/syncOrchestrator.ts'),
        'utf8'
      );
      // Guard: auth stop must not be AND-ed into the onResult suppression predicate.
      assert.doesNotMatch(
        orch,
        /!outcome\.stoppedDueToAccountChange\s*&&\s*!outcome\.stoppedDueToLockLoss\s*&&\s*!outcome\.stoppedDueToAuth/
      );
      assert.match(orch, /Auth stops \(401\) MUST still notify/);
    });
  });
});
