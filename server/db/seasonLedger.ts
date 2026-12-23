/**
 * Pass months and season ranges change together (ADR-047 §3). Every write that opens, returns or
 * credits a month runs through `withSeasonLedger`: one transaction holding the user's row, so two
 * requests (a double tap, a payment and an «ادامه», two devices) can never spend one month twice.
 * The rules themselves are pure functions in shared/offer/entitlement.ts.
 */
import type { Prisma } from '@prisma/client';
import { prisma, isPrismaAvailable, memoryStore, type DBCycle, type DBUser } from './base.js';
import { mapPrismaUser, toPrismaPassDates } from './users.js';
import { getUserCycles, growCycle } from './cycles.js';
import {
  addPassMonths,
  monthsToReturn,
  passGateToday,
  returnPassMonths,
  seasonToOpenOnPurchase,
  spendPassMonths,
  type PassFields,
  type StoredPassFields,
} from '../../shared/offer/entitlement.js';

export interface SeasonLedger {
  /** The open transaction; null in memory mode. */
  tx: Prisma.TransactionClient | null;
  /** The locked user, as of now. */
  user: DBUser;
  /** The day months are judged by: the server's clock, never the device's. */
  today: string;
  save(patch: Partial<DBUser>): Promise<DBUser>;
}

/** Lock the user's row inside `tx`. Foreign-key checks of other writes do not wait on it. */
export async function openSeasonLedger(tx: Prisma.TransactionClient, userId: string): Promise<SeasonLedger | null> {
  await tx.$queryRaw`select "id" from "User" where "id" = ${userId} for no key update`;
  const row = await tx.user.findUnique({ where: { id: userId } });
  if (!row) return null;
  const ledger: SeasonLedger = {
    tx,
    user: mapPrismaUser(row),
    today: passGateToday(),
    async save(patch) {
      ledger.user = mapPrismaUser(
        await tx.user.update({ where: { id: userId }, data: toPrismaPassDates(patch) as Prisma.UserUpdateInput })
      );
      return ledger.user;
    },
  };
  return ledger;
}

export function openMemoryLedger(userId: string): SeasonLedger | null {
  const user = memoryStore.users.find((u) => u.id === userId);
  if (!user) return null;
  const ledger: SeasonLedger = {
    tx: null,
    user,
    today: passGateToday(),
    async save(patch) {
      const index = memoryStore.users.findIndex((u) => u.id === userId);
      memoryStore.users[index] = { ...memoryStore.users[index], ...patch, updatedAt: new Date().toISOString() };
      ledger.user = memoryStore.users[index];
      return ledger.user;
    },
  };
  return ledger;
}

/** Memory mode has no row lock: one user's ledger writes run one after the other. */
const memoryQueue = new Map<string, Promise<unknown>>();

/** Null when the user does not exist. A throw inside `fn` undoes everything it wrote. */
export async function withSeasonLedger<T>(
  userId: string,
  fn: (ledger: SeasonLedger) => Promise<T>
): Promise<T | null> {
  if (isPrismaAvailable && prisma) {
    return prisma.$transaction(async (tx) => {
      const ledger = await openSeasonLedger(tx, userId);
      return ledger ? fn(ledger) : null;
    });
  }
  const run = (memoryQueue.get(userId) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const ledger = openMemoryLedger(userId);
    return ledger ? fn(ledger) : null;
  });
  memoryQueue.set(userId, run);
  try {
    return await run;
  } finally {
    if (memoryQueue.get(userId) === run) memoryQueue.delete(userId);
  }
}

/** Open what the balance allows for the season a purchase belongs to; months left over stay. */
async function openFromBalance(ledger: SeasonLedger): Promise<void> {
  const seasons = await getUserCycles(ledger.user.id, ledger.tx);
  const next = seasonToOpenOnPurchase(seasons as unknown as SeasonRow[], ledger.user, ledger.today);
  if (!next) return;
  await growCycle(ledger.user.id, next.season.id, { endDate: next.endDate, addMonths: next.passMonths }, ledger.tx);
  await ledger.save(spendPassMonths(ledger.user, next.passMonths, next.endDate));
}

type SeasonRow = Parameters<typeof seasonToOpenOnPurchase>[0][number];

/** A verified purchase or an admin grant: add the months, then open the running season with them. */
export async function creditPassMonths(
  ledger: SeasonLedger,
  planId: string,
  months: number,
  extra: Partial<DBUser> = {}
): Promise<DBUser> {
  await ledger.save({ ...addPassMonths(ledger.user, planId, months), ...extra });
  await openFromBalance(ledger);
  return ledger.user;
}

/** Pass fields after these seasons are deleted: their unused months go back. */
export function passAfterDeleting(user: PassFields, seasons: readonly DBCycle[], today: string): StoredPassFields | null {
  let next: StoredPassFields | null = null;
  for (const season of seasons) {
    const { returned, keptThrough } = monthsToReturn(season as unknown as SeasonRow, user.freeSeasonEndsOn, null, today);
    if (returned > 0) next = returnPassMonths(next ?? user, returned, keptThrough);
  }
  return next;
}
