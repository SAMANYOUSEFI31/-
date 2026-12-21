/**
 * Test helper: give a memory-store user a usable Cycle Pass (ADR-040).
 * Tests that create more than the one free season need it, the same way
 * a real user would have to buy one.
 */
import { memoryStore } from '../../server/db/base.js';

export function grantTestPass(userId: string, days = 365): void {
  const user = memoryStore.users.find((u) => u.id === userId);
  if (!user) throw new Error(`grantTestPass: unknown user ${userId}`);
  user.passPlanId = 'cycle_pass_annual';
  user.passExpiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
  user.passPausedAt = null;
}
