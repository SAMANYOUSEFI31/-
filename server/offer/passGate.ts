/**
 * Server gate for the Cycle Pass (ADR-040). The only two writes that may answer 402
 * PASS_REQUIRED are `POST /api/cycles` (a new season) and `POST /api/goals` (a new goal).
 * Core route files call this module and nothing else from the offer layer; the decision
 * itself is the shared pure function (shared/offer/entitlement.ts, One Base).
 * tests/contracts/core-never-gated.test.ts pins both facts.
 */
import type { Response } from 'express';
import {
  applyResume,
  decideCycleCreate,
  decideGoalCreate,
  passGateToday,
  passRequiredMessageFa,
  resolveOfferStatus,
  PASS_REQUIRED,
  type PassGateReason,
} from '../../shared/offer/entitlement.js';
import { claimFreeSeason, findUserById, releaseFreeSeason, updateUser } from '../db/index.js';

export interface PassRequiredBody {
  code: typeof PASS_REQUIRED;
  reason: PassGateReason;
  messageFa: string;
}

function refuse(res: Response, kind: 'cycle' | 'goal', reason: PassGateReason): void {
  const body: PassRequiredBody = { code: PASS_REQUIRED, reason, messageFa: passRequiredMessageFa(kind, reason) };
  res.status(402).json(body);
}

export interface CycleCreateTicket {
  /** The season was not created: give the free season back (only the same claim). */
  release(): Promise<void>;
  /** The season exists: an open pause ends (the pass runs again for the new season). */
  confirm(): Promise<void>;
}

/**
 * Decide a season create. On refusal the 402 is already sent and null returns. A free season
 * is claimed atomically before the create; the caller must `release()` if the create fails.
 */
export async function admitCycleCreate(
  userId: string,
  range: { startDate: string; endDate: string },
  res: Response
): Promise<CycleCreateTicket | null> {
  const user = await findUserById(userId);
  if (!user) {
    res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
    return null;
  }
  const now = new Date();
  const status = resolveOfferStatus(user, now);
  const decision = decideCycleCreate({
    status,
    freeSeasonEndsOn: user.freeSeasonEndsOn,
    startDate: range.startDate,
    endDate: range.endDate,
  });
  if (!decision.allowed) {
    refuse(res, 'cycle', decision.reason);
    return null;
  }
  let claimed = false;
  if (decision.consumesFreeSeason) {
    claimed = await claimFreeSeason(userId, range.endDate);
    if (!claimed) {
      refuse(res, 'cycle', 'free_season_used');
      return null;
    }
  }
  return {
    async release() {
      if (claimed) await releaseFreeSeason(userId, range.endDate);
    },
    async confirm() {
      if (status.pass !== 'paused') return;
      const fresh = await findUserById(userId);
      if (fresh && resolveOfferStatus(fresh).pass === 'paused') {
        await updateUser(userId, applyResume(fresh));
      }
    },
  };
}

/** Decide a goal create. On refusal the 402 is already sent and false returns. */
export async function admitGoalCreate(userId: string, res: Response): Promise<boolean> {
  const user = await findUserById(userId);
  if (!user) {
    res.status(404).json({ code: 'NOT_FOUND', messageFa: 'کاربر یافت نشد.' });
    return false;
  }
  const decision = decideGoalCreate({
    status: resolveOfferStatus(user),
    freeSeasonEndsOn: user.freeSeasonEndsOn,
    today: passGateToday(),
  });
  if ('reason' in decision) refuse(res, 'goal', decision.reason);
  return decision.allowed;
}
