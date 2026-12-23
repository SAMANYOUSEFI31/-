/**
 * Admin lists and growth numbers. The browser gets one page at a time and finished aggregates;
 * it never downloads every account to count them (10k accounts were a 5.7 MB response, over the
 * 4.5 MB limit of a Vercel function).
 */
import { prisma, isPrismaAvailable, memoryStore, type DBSubscription, type DBUser } from './base.js';
import { mapPrismaUser } from './users.js';
import { mapPrismaSubscription } from './subscriptions.js';
import { logicalDateOfWrite, rangeToDays, type DisciplineKpiRange } from './analyticsKpis.js';
import { factless, holdsPass, realCycle, tehranDay, utcParam } from './sqlFragments.js';
import { hasUsablePass, resolveOfferStatus } from '../../shared/offer/entitlement.js';
import { isFactlessLog } from '../../shared/engine/bushidoCalculations.js';
import { isReservedSampleCycleId } from '../../shared/engine/sampleData.js';
import { addDaysToDate, daysBetween } from '../../shared/utils/dateUtils.js';
import { toEnglishDigits } from '../../shared/utils/numberUtils.js';
import type { AdminCohort, AdminGrowth, AdminPage } from '../../shared/types.js';

export const ADMIN_PAGE_DEFAULT = 50;
export const ADMIN_PAGE_MAX = 500;

export interface AdminPageQuery {
  limit?: number;
  offset?: number;
}
export interface AdminUserQuery extends AdminPageQuery {
  search?: string;
  pass?: 'all' | 'pass' | 'none';
}

export type AdminUserRow = DBUser & { cyclesCount: number; logsCount: number; subscriptionsCount: number };
export type AdminSubscriptionRow = DBSubscription & { userName: string; userEmail?: string; userPhone?: string };

function pageBounds({ limit, offset }: AdminPageQuery): { limit: number; offset: number } {
  const whole = (v: number | undefined, fallback: number) => (Number.isFinite(v) ? Math.floor(v as number) : fallback);
  return {
    limit: Math.min(ADMIN_PAGE_MAX, Math.max(1, whole(limit, ADMIN_PAGE_DEFAULT))),
    offset: Math.max(0, whole(offset, 0)),
  };
}

const newestFirst = (a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

function countBy<T>(rows: T[], key: (row: T) => string | null | undefined): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    const k = key(row);
    if (k) map.set(k, (map.get(k) ?? 0) + 1);
  }
  return map;
}

/** Explicit columns: the password hash never leaves the database for a list. */
const USER_COLUMNS = [
  'id', 'email', 'phoneNumber', 'name', 'isAdmin', 'tokenVersion', 'nightOwlCutoffHour', 'accentTheme',
  'analyticsOptOut', 'datasetGeneration', 'passPlanId', 'passMonthsLeft', 'passExpiresAt',
  'freeSeasonEndsOn', 'paymentRefId', 'createdAt', 'updatedAt',
].map((c) => `u."${c}"`).join(', ');

export async function adminListUsers(query: AdminUserQuery = {}): Promise<AdminPage<AdminUserRow>> {
  const { limit, offset } = pageBounds(query);
  const search = toEnglishDigits(query.search ?? '').trim().toLowerCase();
  const pass = query.pass ?? 'all';

  if (isPrismaAvailable && prisma) {
    const nowIso = new Date().toISOString();
    const holds = holdsPass('u', utcParam(3));
    const where = `
      ($1::text = '' or strpos(lower(concat_ws(' ', u."name", u."email", u."phoneNumber", u."id")), $1::text) > 0)
      and ($2::text = 'all' or ($2::text = 'pass') = ${holds})`;
    const [rows, [{ total }]] = await Promise.all([
      prisma.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `select ${USER_COLUMNS},
           (select count(*)::int from "Cycle" c where c."userId" = u."id" and ${realCycle('c')}) as "cyclesCount",
           (select count(*)::int from "DailyLog" l where l."userId" = u."id" and not ${factless('l')}) as "logsCount",
           (select count(*)::int from "Subscription" s where s."userId" = u."id" and s."status" = 'SUCCESS') as "subscriptionsCount"
         from (select * from "User" u where ${where} order by u."createdAt" desc, u."id" desc limit $4::int offset $5::int) u
         order by u."createdAt" desc, u."id" desc`,
        search, pass, nowIso, limit, offset
      ),
      prisma.$queryRawUnsafe<[{ total: number }]>(
        `select count(*)::int as total from "User" u where ${where}`, search, pass, nowIso
      ),
    ]);
    return { items: rows.map((r) => mapPrismaUser(r) as AdminUserRow), total };
  }

  const now = Date.now();
  const matches = memoryStore.users
    .filter((u) => [u.name, u.email, u.phoneNumber, u.id].filter(Boolean).join(' ').toLowerCase().includes(search))
    .filter((u) => pass === 'all' || (pass === 'pass') === hasUsablePass(resolveOfferStatus(u, new Date(now))))
    .sort(newestFirst);
  const cycles = countBy(memoryStore.cycles.filter((c) => !isReservedSampleCycleId(c.id)), (c) => c.userId);
  const logs = countBy(memoryStore.dailyLogs.filter((l) => !isFactlessLog(l)), (l) => l.userId);
  const paid = countBy(memoryStore.subscriptions.filter((s) => s.status === 'SUCCESS'), (s) => s.userId);
  return {
    items: matches.slice(offset, offset + limit).map((u) => ({
      ...u,
      cyclesCount: cycles.get(u.id) ?? 0,
      logsCount: logs.get(u.id) ?? 0,
      subscriptionsCount: paid.get(u.id) ?? 0,
    })),
    total: matches.length,
  };
}

/** Transactions, newest first. A row whose account was deleted keeps its money, without a name. */
export async function adminListSubscriptions(query: AdminPageQuery = {}): Promise<AdminPage<AdminSubscriptionRow>> {
  const { limit, offset } = pageBounds(query);
  const withOwner = (
    sub: DBSubscription,
    user?: { name?: string | null; email?: string | null; phoneNumber?: string | null } | null
  ): AdminSubscriptionRow => ({
    ...sub,
    userName: user?.name || 'ناشناس',
    userEmail: user?.email || undefined,
    userPhone: user?.phoneNumber || undefined,
  });

  if (isPrismaAvailable && prisma) {
    const [rows, total] = await Promise.all([
      prisma.subscription.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
        skip: offset,
        include: { user: { select: { name: true, email: true, phoneNumber: true } } },
      }),
      prisma.subscription.count(),
    ]);
    return { items: rows.map((r) => withOwner(mapPrismaSubscription(r), r.user)), total };
  }

  const all = [...memoryStore.subscriptions].sort(newestFirst);
  return {
    items: all.slice(offset, offset + limit).map((s) => withOwner(s, memoryStore.users.find((u) => u.id === s.userId))),
    total: all.length,
  };
}

/** Days per bucket and how many buckets the growth chart shows. */
function bucketPlan(range: DisciplineKpiRange): { size: number; count: number } {
  if (range === '7d') return { size: 1, count: 7 };
  if (range === '30d') return { size: 3, count: 10 };
  if (range === '90d') return { size: 7, count: 13 };
  return { size: 30, count: 12 };
}

interface DayRow {
  day: string;
  cohort: keyof AdminGrowth['cohorts'];
  inWindow: boolean;
  users: number;
  active: number;
  steady: number;
  holders: number;
}
interface MoneyRow {
  day: string;
  inWindow: boolean;
  paid: boolean;
  n: number;
  revenue: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const NEW_DAYS = 7;
const SETTLED_DAYS = 30;

/** Both backends reduce to per-day rows; the totals are added up here, once. */
function assembleGrowth(range: DisciplineKpiRange, today: string, days: DayRow[], money: MoneyRow[]): AdminGrowth {
  const cohort = (rows: DayRow[]): AdminCohort => ({
    count: rows.reduce((a, r) => a + r.users, 0),
    active: rows.reduce((a, r) => a + r.active, 0),
    passHolders: rows.reduce((a, r) => a + r.holders, 0),
  });
  const paid = money.filter((m) => m.paid);
  const sum = (rows: MoneyRow[], key: 'n' | 'revenue') => rows.reduce((a, r) => a + r[key], 0);
  const { size, count } = bucketPlan(range);
  const buckets = Array.from({ length: count }, (_, i) => {
    const ago = count - 1 - i;
    const within = (day: string) => Math.floor(Math.max(0, daysBetween(day, today)) / size) === ago;
    const joined = cohort(days.filter((d) => within(d.day)));
    return {
      ago,
      fromDay: addDaysToDate(today, -((ago + 1) * size - 1)),
      signups: joined.count,
      passHolders: joined.passHolders,
      revenueToman: sum(paid.filter((m) => within(m.day)), 'revenue'),
    };
  });
  const paidInWindow = paid.filter((m) => m.inWindow);
  return {
    range,
    totals: {
      ...cohort(days),
      steady: days.reduce((a, r) => a + r.steady, 0),
      transactions: sum(money, 'n'),
      paidTransactions: sum(paid, 'n'),
    },
    window: {
      ...cohort(days.filter((d) => d.inWindow)),
      revenueToman: sum(paidInWindow, 'revenue'),
      paidTransactions: sum(paidInWindow, 'n'),
    },
    cohorts: {
      newbies: cohort(days.filter((d) => d.cohort === 'newbies')),
      settled: cohort(days.filter((d) => d.cohort === 'settled')),
      veterans: cohort(days.filter((d) => d.cohort === 'veterans')),
    },
    buckets,
  };
}

export async function adminGetGrowth(range: DisciplineKpiRange = '30d', nowMs: number = Date.now()): Promise<AdminGrowth> {
  const rangeDays = rangeToDays(range);
  const cutoffMs = rangeDays === null ? null : nowMs - rangeDays * DAY_MS;
  const nowIso = new Date(nowMs).toISOString();
  const tehran = (iso: string) => logicalDateOfWrite(iso, 0) ?? '';
  const today = tehran(nowIso);

  if (isPrismaAvailable && prisma) {
    const cutoffIso = cutoffMs === null ? null : new Date(cutoffMs).toISOString();
    const inWindow = (col: string) => `($1::text is null or ${col} >= ${utcParam(1)})`;
    const [days, money] = await Promise.all([
      prisma.$queryRawUnsafe<DayRow[]>(
        `with logs as (select l."userId", count(*) as n from "DailyLog" l where not ${factless('l')} group by 1)
         select ${tehranDay('u."createdAt"')} as day,
           case when u."createdAt" >= ${utcParam(2)} - interval '${NEW_DAYS} days' then 'newbies'
                when u."createdAt" >= ${utcParam(2)} - interval '${SETTLED_DAYS} days' then 'settled' else 'veterans' end as cohort,
           ${inWindow('u."createdAt"')} as "inWindow",
           count(*)::int as users,
           count(*) filter (where logs.n > 0)::int as active,
           count(*) filter (where logs.n >= 3)::int as steady,
           count(*) filter (where ${holdsPass('u', utcParam(2))})::int as holders
         from "User" u left join logs on logs."userId" = u."id" group by 1, 2, 3`,
        cutoffIso, nowIso
      ),
      prisma.$queryRawUnsafe<MoneyRow[]>(
        `select ${tehranDay('"createdAt"')} as day, ${inWindow('"createdAt"')} as "inWindow",
           "status" = 'SUCCESS' as paid, count(*)::int as n, sum("amount")::float8 as revenue
         from "Subscription" group by 1, 2, 3`,
        cutoffIso
      ),
    ]);
    return assembleGrowth(range, today, days, money);
  }

  const inWindow = (iso: string) => cutoffMs === null || new Date(iso).getTime() >= cutoffMs;
  const logs = countBy(memoryStore.dailyLogs.filter((l) => !isFactlessLog(l)), (l) => l.userId);
  const days = memoryStore.users.map((u): DayRow => {
    const age = nowMs - new Date(u.createdAt).getTime();
    const n = logs.get(u.id) ?? 0;
    return {
      day: tehran(u.createdAt),
      cohort: age <= NEW_DAYS * DAY_MS ? 'newbies' : age <= SETTLED_DAYS * DAY_MS ? 'settled' : 'veterans',
      inWindow: inWindow(u.createdAt),
      users: 1,
      active: n > 0 ? 1 : 0,
      steady: n >= 3 ? 1 : 0,
      holders: hasUsablePass(resolveOfferStatus(u, new Date(nowMs))) ? 1 : 0,
    };
  });
  const money = memoryStore.subscriptions.map((s): MoneyRow => ({
    day: tehran(s.createdAt),
    inWindow: inWindow(s.createdAt),
    paid: s.status === 'SUCCESS',
    n: 1,
    revenue: s.amount || 0,
  }));
  return assembleGrowth(range, today, days, money);
}
