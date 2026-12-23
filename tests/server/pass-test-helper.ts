/**
 * Test helper: give a memory-store user season months (ADR-047). Tests that open more than the
 * one free month need them, the same way a real user would have to buy a pass.
 */
import { memoryStore } from '../../server/db/base.js';

export function grantTestPass(userId: string, months = 24): void {
  const user = memoryStore.users.find((u) => u.id === userId);
  if (!user) throw new Error(`grantTestPass: unknown user ${userId}`);
  user.passPlanId = 'cycle_pass_annual';
  user.passMonthsLeft = months;
}
