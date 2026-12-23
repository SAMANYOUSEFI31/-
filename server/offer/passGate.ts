/**
 * Server gate for the Cycle Pass (ADR-047). The only three writes that may answer 402
 * PASS_REQUIRED are `POST /api/cycles` (a new season), `POST /api/cycles/:id/continue` (the next
 * month of a season) and `POST /api/goals` (a new goal). Core route files call this module and
 * nothing else from the offer layer; the decisions are shared pure functions
 * (shared/offer/entitlement.ts, One Base), applied under one lock (server/db/seasonLedger.ts).
 * tests/contracts/core-never-gated.test.ts pins both facts.
 */
import type { Response } from 'express';
import {
  decideGoalCreate,
  MONTH_REFUSAL_MESSAGES_FA,
  passGateToday,
  passRequiredMessageFa,
  resolveOfferStatus,
  PASS_REQUIRED,
  type PassGateReason,
} from '../../shared/offer/entitlement.js';
import { continueSeason, findUserById, getUserCycles, startSeason } from '../db/index.js';
import type { DBCycle } from '../db/base.js';

export interface PassRequiredBody {
  code: typeof PASS_REQUIRED;
  reason: PassGateReason;
  messageFa: string;
}

function refuse(res: Response, kind: 'cycle' | 'goal' | 'month', reason: PassGateReason): null {
  const body: PassRequiredBody = { code: PASS_REQUIRED, reason, messageFa: passRequiredMessageFa(kind, reason) };
  res.status(402).json(body);
  return null;
}

function notFound(res: Response, messageFa: string): null {
  res.status(404).json({ code: 'NOT_FOUND', messageFa });
  return null;
}

/** Start a season with the months that are open to this user. Null: the answer is already sent. */
export async function startGatedSeason(
  userId: string,
  data: Parameters<typeof startSeason>[1],
  res: Response
): Promise<DBCycle | null> {
  const result = await startSeason(userId, data);
  if (!result) return notFound(res, 'کاربر یافت نشد.');
  return 'refused' in result ? refuse(res, 'cycle', result.refused) : result.cycle;
}

/** Open the season's next month. Null: the answer is already sent. */
export async function continueGatedSeason(
  userId: string,
  cycleId: string,
  knownEndDate: string | undefined,
  res: Response
): Promise<{ cycle: DBCycle; opened: boolean } | null> {
  const result = await continueSeason(userId, cycleId, knownEndDate);
  if (!result) return notFound(res, 'فصل مورد نظر یافت نشد.');
  if (!('refused' in result)) return result;
  if (result.refused === 'months_needed') return refuse(res, 'month', result.refused);
  // A pass would not help here, so this is never a 402.
  res.status(409).json({
    code: 'SEASON_NOT_CONTINUABLE',
    reason: result.refused,
    messageFa: MONTH_REFUSAL_MESSAGES_FA[result.refused],
  });
  return null;
}

/** Decide a goal create. On refusal the 402 is already sent and false returns. */
export async function admitGoalCreate(userId: string, res: Response): Promise<boolean> {
  const [user, seasons] = await Promise.all([findUserById(userId), getUserCycles(userId)]);
  if (!user) {
    notFound(res, 'کاربر یافت نشد.');
    return false;
  }
  const decision = decideGoalCreate({
    status: resolveOfferStatus(user),
    seasons: seasons as unknown as Parameters<typeof decideGoalCreate>[0]['seasons'],
    today: passGateToday(),
  });
  if ('reason' in decision) refuse(res, 'goal', decision.reason);
  return decision.allowed;
}
